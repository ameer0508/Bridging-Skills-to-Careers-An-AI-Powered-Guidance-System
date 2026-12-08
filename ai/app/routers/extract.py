import os
import shutil
import tempfile
import time
import zipfile
from fastapi import APIRouter, UploadFile, File, HTTPException
from fastapi.responses import JSONResponse
from app.core.config import settings
from app.services.extractor import extract_text_from_file
from app.multilingual.document import read_document
from app.resume_intelligence.parser_pipeline import ResumeIntelligencePipeline
from app.utils.response_normalizer import ResponseNormalizer
from app.core.logging import logger

router = APIRouter(prefix="/api/v1/extract", tags=["Extraction"])

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt"}
_CHUNK_SIZE = 64 * 1024


def _safe_extension(client_filename: str) -> str:
    """
    Returns the validated extension of the uploaded file.
    Only the extension of the client-supplied name is ever used; the name itself never
    becomes part of a filesystem path, so "../" sequences or absolute paths are harmless.
    """
    base_name = os.path.basename((client_filename or "").replace("\\", "/"))
    ext = os.path.splitext(base_name)[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Unsupported file format. Must be PDF, DOCX, or TXT.")
    return ext


def _validate_content(path: str, ext: str) -> None:
    """Checks that the bytes on disk really are the declared document type."""
    with open(path, "rb") as fh:
        head = fh.read(8192)

    if ext == ".pdf":
        # The PDF header may be preceded by a few junk bytes, but must appear early
        if b"%PDF-" not in head[:1024]:
            raise HTTPException(status_code=415, detail="File content is not a valid PDF document.")
    elif ext == ".docx":
        if not head.startswith(b"PK") or not zipfile.is_zipfile(path):
            raise HTTPException(status_code=415, detail="File content is not a valid DOCX document.")
        with zipfile.ZipFile(path) as archive:
            if "word/document.xml" not in archive.namelist():
                raise HTTPException(status_code=415, detail="File content is not a valid DOCX document.")
    else:  # .txt
        if b"\x00" in head:
            raise HTTPException(status_code=415, detail="File content is not plain text.")


@router.post("")
async def extract_resume(file: UploadFile = File(...)):
    """
    Accepts a resume file (PDF/DOCX/TXT), extracts its text and returns structured data
    in the standard UnifiedAIResponse envelope.
    """
    ext = _safe_extension(file.filename or "")
    max_bytes = settings.MAX_UPLOAD_BYTES

    temp_dir = tempfile.mkdtemp(prefix="skillbridge-resume-")
    # Server-generated name inside a private temp directory
    temp_path = os.path.join(temp_dir, f"upload{ext}")
    start_time = time.time()

    try:
        total = 0
        with open(temp_path, "wb") as buffer:
            while True:
                chunk = await file.read(_CHUNK_SIZE)
                if not chunk:
                    break
                total += len(chunk)
                if total > max_bytes:
                    raise HTTPException(
                        status_code=413,
                        detail=f"File exceeds the {max_bytes // (1024 * 1024)} MB upload limit.",
                    )
                buffer.write(chunk)

        if total == 0:
            raise HTTPException(status_code=400, detail="Uploaded file is empty.")

        _validate_content(temp_path, ext)

        logger.info(f"[Resume Intelligence] Extracting text from uploaded {ext} document ({total} bytes)")
        parsing_engine = "rule_based"
        text_source = "text_layer"
        warnings: list[str] = []
        doc_parse_start = time.time()
        text = ""

        if ext == ".pdf":
            try:
                doc_text = read_document(temp_path, ext)
                warnings.extend(doc_text.warnings or [])
                text = "\n".join(doc_text.lines) if doc_text.lines else ""
                text_source = doc_text.text_source or "text_layer"
                if text_source in ("ocr", "mixed"):
                    parsing_engine = "rule_based_ocr"
            except Exception as pdf_exc:
                logger.warning(f"[Resume Intelligence] PyMuPDF read_document failed, falling back to pdfplumber: {pdf_exc}")
                try:
                    text = extract_text_from_file(temp_path)
                except ValueError as ve:
                    raise HTTPException(status_code=422, detail=str(ve))
        else:
            try:
                text = extract_text_from_file(temp_path)
            except ValueError as ve:
                raise HTTPException(status_code=422, detail=str(ve))

        doc_parse_ms = round((time.time() - doc_parse_start) * 1000, 2)

        if not text.strip():
            detail = (
                warnings[0]
                if warnings
                else "No readable text found in the document (even after OCR). Please upload a clearer scan, a text-based PDF/DOCX, or enter your details manually."
            )
            raise HTTPException(status_code=422, detail=detail)

        parsed_data, diagnostics = ResumeIntelligencePipeline.execute_with_diagnostics(temp_path, text)
        latency = (time.time() - start_time) * 1000
        all_warnings = list(dict.fromkeys([*warnings, *(diagnostics.get("warnings") or [])]))
        ai_status = diagnostics["stages"]["aiEnhancement"]
        extraction_quality = "partial" if ai_status in ("timed_out", "unavailable") else "complete"

        unified_resp = ResponseNormalizer.normalize_success(
            raw_data=parsed_data.model_dump(),
            provider="rule_based_plus_local_ai" if ai_status == "completed" else "rule_based_parser",
            model="resume-rules-v1",
            latency_ms=latency,
            model_invoked=(ai_status == "completed"),
            metadata={
                "file_type": ext,
                "parsing_engine": parsing_engine,
                "text_source": text_source,
                "extractionQuality": extraction_quality,
                "stages": {
                    "documentParsing": "completed",
                    **diagnostics["stages"],
                },
                "timingsMs": {
                    "documentParsing": doc_parse_ms,
                    **diagnostics["timingsMs"],
                    "total": round(latency, 2),
                },
                "aiReason": diagnostics.get("aiReason"),
                "warnings": all_warnings,
            }
        )

        return JSONResponse(status_code=200, content=unified_resp.model_dump())

    except HTTPException:
        raise
    except Exception as e:
        # Log the detail server-side; do not echo internal errors or paths to the caller
        logger.error(f"Error in Resume Intelligence Extraction: {e}")
        raise HTTPException(status_code=500, detail="Resume extraction failed.")
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)
