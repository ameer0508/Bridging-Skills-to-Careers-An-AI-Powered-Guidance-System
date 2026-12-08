import os
import re
import time
import logging
from typing import Dict, Any, Optional, List, Tuple
from pydantic import BaseModel, Field
from app.resume_intelligence.layout_detector import LayoutDetector
from app.resume_intelligence.section_classifier import SectionClassifier
from app.resume_intelligence.skill_mapper import SkillMapper
from app.resume_intelligence.experience_parser import ExperienceParser
from app.resume_intelligence.education_parser import EducationParser
from app.resume_intelligence.project_parser import ProjectParser
from app.resume_intelligence.certification_parser import CertificationParser
from app.resume_intelligence.language_detector import LanguageDetector
from app.resume_intelligence.semantic_entities import (
    ResumeProfile, SemanticPersonalInfo, SemanticExtractedEntity
)
from app.schemas.resume import ParsedResumeResponse, Skill, ExtractedEntity
from app.gateway.ai_gateway import ai_gateway
from app.services.extractor import extract_text_from_file

logger = logging.getLogger("skillbridge-ai")


class SelectiveResumeEnhancement(BaseModel):
    additionalSkills: List[Skill] = Field(default_factory=list)
    achievements: List[str] = Field(default_factory=list)


class ResumeIntelligencePipeline:
    """
    Deterministic-first resume parser with selective, bounded, non-blocking local AI enhancement.
    """

    @classmethod
    def execute(cls, file_path: str, raw_text: Optional[str] = None) -> ParsedResumeResponse:
        parsed, _ = cls.execute_with_diagnostics(file_path, raw_text=raw_text)
        return parsed

    @classmethod
    def execute_with_diagnostics(
        cls,
        file_path: str,
        raw_text: Optional[str] = None,
        enable_ai_enhancement: bool = True,
    ) -> Tuple[ParsedResumeResponse, Dict[str, Any]]:
        logger.info(f"[ResumeIntelligencePipeline] Starting processing for {file_path}")
        det_start = time.time()
        warnings: List[str] = []

        # 1. Document Text Check
        text = raw_text if (raw_text is not None and raw_text.strip()) else extract_text_from_file(file_path)
        if not text or not text.strip():
            raise ValueError("Extracted text is empty")

        # 2. Layout Detection (non-fatal)
        try:
            layout_metadata = LayoutDetector.detect_layout(file_path)
        except Exception as exc:
            logger.warning(f"[ResumeIntelligencePipeline] Layout detection failed: {exc}")
            layout_metadata = {"layout_type": "single_column"}

        # 3. Section Classification (non-fatal fallback to header)
        try:
            sections = SectionClassifier.classify_sections(text)
        except Exception as exc:
            logger.warning(f"[ResumeIntelligencePipeline] Section classification failed: {exc}")
            warnings.append("Section classifier encountered an unexpected format; used full-text extraction.")
            sections = {"header": text}

        logger.info(f"[ResumeIntelligencePipeline] Classified Sections: {list(sections.keys())}")
        active_model = "rule-based"

        # 4. Per-section deterministic extraction (isolated so one section never crashes the pipeline)
        try:
            personal_info = cls._extract_personal_info(
                sections.get("header", "") + "\n" + sections.get("summary", ""),
                active_model,
            )
        except Exception as exc:
            logger.warning(f"[ResumeIntelligencePipeline] Personal info extraction failed: {exc}")
            personal_info = SemanticPersonalInfo()

        try:
            skills = SkillMapper.extract_from_sections(sections, text)
        except Exception as exc:
            logger.warning(f"[ResumeIntelligencePipeline] Skill mapping failed: {exc}")
            warnings.append("Skill mapper encountered an error; some skills may be missing.")
            skills = []

        try:
            experiences = ExperienceParser.parse_experience_section(sections.get("experience", ""))
        except Exception as exc:
            logger.warning(f"[ResumeIntelligencePipeline] Experience parser failed: {exc}")
            experiences = []

        try:
            educations = EducationParser.parse_education_section(sections.get("education", ""))
        except Exception as exc:
            logger.warning(f"[ResumeIntelligencePipeline] Education parser failed: {exc}")
            educations = []

        try:
            projects = ProjectParser.parse_projects_section(sections.get("projects", ""))
        except Exception as exc:
            logger.warning(f"[ResumeIntelligencePipeline] Project parser failed: {exc}")
            projects = []

        try:
            certifications = CertificationParser.parse_certifications_section(sections.get("certifications", ""))
        except Exception as exc:
            logger.warning(f"[ResumeIntelligencePipeline] Certification parser failed: {exc}")
            certifications = []

        try:
            languages = LanguageDetector.parse_languages_section(sections.get("languages", ""))
        except Exception as exc:
            logger.warning(f"[ResumeIntelligencePipeline] Language detector failed: {exc}")
            languages = []

        profile = ResumeProfile(
            personalInfo=personal_info,
            education=educations,
            experience=experiences,
            projects=projects,
            skills=skills,
            certifications=certifications,
            languages=languages,
            detected_layout=layout_metadata,
            detected_sections=list(sections.keys()),
        )
        parsed_response = cls._convert_to_parsed_response(profile)
        det_ms = round((time.time() - det_start) * 1000, 2)

        # 5. Selective, bounded, non-blocking local AI enhancement
        ai_start = time.time()
        ai_status, ai_reason = cls._run_selective_ai_enhancement(
            text=text,
            parsed_response=parsed_response,
            enable_ai_enhancement=enable_ai_enhancement,
            warnings=warnings,
        )
        ai_ms = round((time.time() - ai_start) * 1000, 2)

        diagnostics: Dict[str, Any] = {
            "stages": {
                "deterministicExtraction": "completed",
                "aiEnhancement": ai_status,
            },
            "timingsMs": {
                "deterministicExtraction": det_ms,
                "aiEnhancement": ai_ms,
            },
            "aiReason": ai_reason,
            "detectedSections": list(sections.keys()),
            "layout": layout_metadata.get("layout_type", "single_column"),
            "warnings": warnings,
        }
        logger.info(
            f"[ResumeIntelligencePipeline] Deterministic={det_ms}ms ({len(parsed_response.skills)} skills), "
            f"AI={ai_status} ({ai_ms}ms, reason={ai_reason})"
        )
        return parsed_response, diagnostics

    @classmethod
    def _run_selective_ai_enhancement(
        cls,
        text: str,
        parsed_response: ParsedResumeResponse,
        enable_ai_enhancement: bool,
        warnings: List[str],
    ) -> Tuple[str, str]:
        mode = os.getenv("RESUME_AI_ENHANCEMENT_MODE", "selective").strip().lower()
        if not enable_ai_enhancement or mode == "off":
            return "skipped", "disabled"

        if os.getenv("ENABLE_LOCAL_MODEL", "false").lower() != "true":
            return "unavailable", "local_model_disabled"

        has_rich_structure = bool(parsed_response.experience or parsed_response.projects or parsed_response.education)
        needs_enhancement = len(parsed_response.skills) < 3 or not has_rich_structure
        if mode != "always" and not needs_enhancement:
            return "skipped", "deterministic_sufficient"

        try:
            local_provider = next(
                (p for p in ai_gateway.get_provider_chain() if getattr(p, "provider_name", None) == "local"),
                None,
            )
        except Exception:
            local_provider = None

        if local_provider is None or not hasattr(local_provider, "generate_compact_json") or not local_provider.is_available():
            return "unavailable", "provider_unavailable"

        try:
            timeout_sec = max(5.0, float(os.getenv("RESUME_AI_TIMEOUT_SECONDS", "15")))
        except ValueError:
            timeout_sec = 15.0

        compact_text = text.strip()[:2200]
        existing_names = {s.name.strip().lower() for s in parsed_response.skills if s.name}
        prompt = (
            "Extract ONLY additional technical or domain skills and key achievements from this resume excerpt "
            "that are not already listed. Keep output concise and strictly factual.\n"
            f"Already found skills: {', '.join(sorted(existing_names)[:25]) or 'none'}\n\n"
            f"Resume excerpt:\n{compact_text}"
        )

        enhanced, err_code = local_provider.generate_compact_json(
            prompt=prompt,
            schema_class=SelectiveResumeEnhancement,
            num_predict=256,
            timeout_seconds=timeout_sec,
        )
        if err_code:
            if err_code == "timed_out":
                warnings.append("Local AI enhancement timed out; showing deterministic resume extraction.")
                return "timed_out", "timeout"
            warnings.append("Local AI enhancement was unavailable; showing deterministic resume extraction.")
            return "unavailable", err_code

        if enhanced is None:
            return "unavailable", "empty_output"

        added_skills = 0
        for sk in enhanced.additionalSkills or []:
            name = (sk.name or "").strip()
            if not name or name.lower() in existing_names:
                continue
            existing_names.add(name.lower())
            parsed_response.skills.append(
                Skill(
                    name=name,
                    category=(sk.category or "Technical").strip(),
                    confidence=sk.confidence,
                )
            )
            added_skills += 1

        existing_ach = {a.value.strip().lower() for a in parsed_response.achievements if a.value}
        for ach in (enhanced.achievements or [])[:5]:
            clean = (ach or "").strip()
            if clean and clean.lower() not in existing_ach:
                existing_ach.add(clean.lower())
                parsed_response.achievements.append(
                    ExtractedEntity(
                        value=clean,
                        source="local_ai_enhancement",
                        transformer_model=local_provider.default_model,
                        extraction_method="selective-ai",
                    )
                )

        return "completed", f"added_{added_skills}_skills"

    @classmethod
    def _extract_personal_info(cls, header_text: str, model_name: str) -> SemanticPersonalInfo:
        email_match = re.search(r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b', header_text)
        phone_match = re.search(r'\b(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b', header_text)
        linkedin_match = re.search(r'(https?://(?:www\.)?linkedin\.com/in/[\w-]+)', header_text, re.IGNORECASE)
        github_match = re.search(r'(https?://(?:www\.)?github\.com/[\w-]+)', header_text, re.IGNORECASE)
        all_urls = re.findall(r'https?://[^\s,|)>]+', header_text, re.IGNORECASE)
        portfolio_url = next(
            (u for u in all_urls if 'linkedin.com' not in u.lower() and 'github.com' not in u.lower()),
            None
        )
        location_val = None
        loc_label = re.search(r'(?:Location|Address|City)\s*[:\-]\s*([A-Za-z .,-]{3,60})', header_text, re.IGNORECASE)
        if loc_label:
            location_val = loc_label.group(1).strip(' |,')
        else:
            for line in header_text.splitlines()[:5]:
                if '@' in line or 'http' in line.lower():
                    # Check pipe-separated segments on contact line, e.g. "Email: a@b.com | Bengaluru, India"
                    for seg in re.split(r'[|•]', line):
                        s = seg.strip()
                        if '@' in s or 'http' in s.lower() or re.search(r'\d{5,}', s):
                            continue
                        if re.fullmatch(r'[A-Z][A-Za-z .]+,\s*[A-Z][A-Za-z .]+', s):
                            location_val = s
                            break
                    if location_val:
                        break
                else:
                    s = line.strip()
                    if re.fullmatch(r'[A-Z][A-Za-z .]+,\s*[A-Z][A-Za-z .]+', s):
                        location_val = s
                        break

        # Name extraction heuristic (first line of header)
        lines = [l.strip() for l in header_text.splitlines() if l.strip()]
        # The name is the first header line that looks like one: 2-4 alphabetic words and no
        # digits, "@" or links. Contact details on the following lines do not affect it.
        full_name = None
        for candidate in lines[:3]:
            words = candidate.split()
            if 2 <= len(words) <= 4 and all(re.fullmatch(r"[A-Za-z][A-Za-z.'-]*", w) for w in words):
                full_name = candidate
                break

        return SemanticPersonalInfo(
            fullName=SemanticExtractedEntity(
                value=full_name,
                source="resume_header",
                transformer_model=model_name,
                extraction_method="header-heuristic"
            ) if full_name else None,
            email=SemanticExtractedEntity(
                value=email_match.group(0),
                source="resume_header",
                transformer_model=model_name,
                extraction_method="regex-email"
            ) if email_match else None,
            phone=SemanticExtractedEntity(
                value=phone_match.group(0),
                source="resume_header",
                transformer_model=model_name,
                extraction_method="regex-phone"
            ) if phone_match else None,
            linkedin=SemanticExtractedEntity(
                value=linkedin_match.group(0),
                source="resume_header",
                transformer_model=model_name,
                extraction_method="regex-social"
            ) if linkedin_match else None,
            github=SemanticExtractedEntity(
                value=github_match.group(0),
                source="resume_header",
                transformer_model=model_name,
                extraction_method="regex-social"
            ) if github_match else None,
            portfolio=SemanticExtractedEntity(
                value=portfolio_url,
                source="resume_header",
                transformer_model=model_name,
                extraction_method="regex-url"
            ) if portfolio_url else None,
            location=SemanticExtractedEntity(
                value=location_val,
                source="resume_header",
                transformer_model=model_name,
                extraction_method="regex-location"
            ) if location_val else None
        )

    @classmethod
    def _convert_to_parsed_response(cls, profile: ResumeProfile) -> ParsedResumeResponse:
        # Convert internal Semantic entities to ParsedResumeResponse model
        return ParsedResumeResponse(
            personalInfo={
                "fullName": profile.personalInfo.fullName.model_dump() if profile.personalInfo.fullName else None,
                "email": profile.personalInfo.email.model_dump() if profile.personalInfo.email else None,
                "phone": profile.personalInfo.phone.model_dump() if profile.personalInfo.phone else None,
                "linkedin": profile.personalInfo.linkedin.model_dump() if profile.personalInfo.linkedin else None,
                "github": profile.personalInfo.github.model_dump() if profile.personalInfo.github else None,
                "portfolio": profile.personalInfo.portfolio.model_dump() if profile.personalInfo.portfolio else None,
                "location": profile.personalInfo.location.model_dump() if profile.personalInfo.location else None,
            },
            education=[
                {
                    "institution": e.institution.model_dump() if e.institution else None,
                    "degree": e.degree.model_dump() if e.degree else None,
                    "branch": e.branch.model_dump() if e.branch else None,
                    "startYear": e.startYear.model_dump() if e.startYear else None,
                    "endYear": e.endYear.model_dump() if e.endYear else None,
                    "gpa": e.gpa.model_dump() if e.gpa else None,
                    "gradeValue": e.gradeValue.model_dump() if e.gradeValue else None,
                    "gradeType": e.gradeType,
                    "gradeScale": e.gradeScale,
                    "originalGradeText": e.originalGradeText,
                } for e in profile.education
            ],
            experience=[
                {
                    "company": exp.company.model_dump() if exp.company else None,
                    "role": exp.role.model_dump() if exp.role else None,
                    "duration": exp.duration.model_dump() if exp.duration else None,
                    "responsibilities": [r.model_dump() for r in exp.responsibilities]
                } for exp in profile.experience
            ],
            projects=[
                {
                    "name": p.name.model_dump() if p.name else None,
                    "description": p.description.model_dump() if p.description else None,
                    "technologies": [t.model_dump() for t in p.technologies],
                    "contributions": [c.model_dump() for c in p.contributions],
                    "outcomes": [o.model_dump() for o in p.outcomes],
                    "projectUrl": p.projectUrl.model_dump() if p.projectUrl else None,
                    "duration": p.duration.model_dump() if p.duration else None,
                } for p in profile.projects
            ],
            skills=[
                {
                    "name": s.name,
                    "category": s.category,
                    "confidence": s.confidence
                } for s in profile.skills
            ],
            certifications=[
                {
                    **c.name.model_dump(),
                    "issuer": c.issuer.value if c.issuer else None,
                    "issueDate": c.year.value if c.year else None,
                } for c in profile.certifications
            ],
            languages=[l.language.model_dump() for l in profile.languages],
            achievements=[],
            interests=[]
        )

    @classmethod
    def _execute_fallback(cls, file_path: str, raw_text: Optional[str]) -> ParsedResumeResponse:
        logger.info("[ResumeIntelligencePipeline] Executing Fallback Strategy via AI Gateway")
        # Only a real provider may read a resume. The development mock returns a fixed, fictional
        # resume, which must never be stored as if it were the user's own.
        try:
            real_providers = [p for p in ai_gateway.get_provider_chain() if p.provider_name != "mock"]
        except Exception:
            real_providers = []
        if not real_providers:
            raise RuntimeError("The resume could not be parsed, and no AI provider is available to try instead.")

        text = raw_text or extract_text_from_file(file_path)
        ai_resp = ai_gateway.route_request(
            service_name="resume_parsing",
            method_name="parse_resume_text",
            payload=text,
            schema_class=ParsedResumeResponse
        )
        if ai_resp.success and ai_resp.response and ai_resp.provider != "mock":
            return ParsedResumeResponse.model_validate(ai_resp.response)
        raise RuntimeError(f"Resume processing fallback failed: {'; '.join(ai_resp.errors)}")
