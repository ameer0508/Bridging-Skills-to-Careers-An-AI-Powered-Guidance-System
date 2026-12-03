import os
import re
import logging
from typing import Dict, Any, Optional
from app.resume_intelligence.layout_detector import LayoutDetector
from app.resume_intelligence.section_classifier import SectionClassifier
from app.resume_intelligence.skill_mapper import SkillMapper
from app.resume_intelligence.experience_parser import ExperienceParser
from app.resume_intelligence.education_parser import EducationParser
from app.resume_intelligence.project_parser import ProjectParser
from app.resume_intelligence.certification_parser import CertificationParser
from app.resume_intelligence.language_detector import LanguageDetector
from app.resume_intelligence.achievement_parser import AchievementParser
from app.resume_intelligence.semantic_entities import (
    ResumeProfile, SemanticPersonalInfo, SemanticExtractedEntity
)
from app.schemas.resume import ParsedResumeResponse
from app.gateway.ai_gateway import ai_gateway
from app.services.extractor import extract_text_from_file

logger = logging.getLogger("skillbridge-ai")

# Indian mobile numbers as students write them: "+91 98765 43210", "+91-9876543210",
# "(+91) 98765-43210", "09876543210", "9876543210"
_INDIAN_PHONE = re.compile(r"(?<![\w+])(?:\(?\+91\)?[\s.-]?|0)?[6-9]\d{4}[\s.-]?\d{5}(?!\d)")
# Other formats: "+1 (555) 123-4567", "555-123-4567"
_GENERIC_PHONE = re.compile(r"(?<![\w+])(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)")

class ResumeIntelligencePipeline:
    """
    Rule-based resume parser: section detection, regular expressions and the shared skill
    lexicon. If it fails, the configured AI provider is used as a fallback.
    """

    @classmethod
    def execute(cls, file_path: str, raw_text: Optional[str] = None) -> ParsedResumeResponse:
        logger.info(f"[ResumeIntelligencePipeline] Starting processing for {file_path}")
        try:
            # 1. Document Validation & Text Extraction
            text = raw_text or extract_text_from_file(file_path)
            if not text or not text.strip():
                raise ValueError("Extracted text is empty")

            # 2. Layout Detection
            layout_metadata = LayoutDetector.detect_layout(file_path)
            logger.info(f"[ResumeIntelligencePipeline] Detected Layout: {layout_metadata['layout_type']}")

            # 3. Section Classification
            sections = SectionClassifier.classify_sections(text)
            logger.info(f"[ResumeIntelligencePipeline] Classifed Sections: {list(sections.keys())}")

            # 4. All extraction below is deterministic and rule-based
            active_model = "rule-based:header-parser-v1"

            # 5. Personal details (rule-based: header heuristics and regular expressions)
            personal_info = cls._extract_personal_info(sections.get("header", "") + "\n" + sections.get("summary", ""), active_model)

            # 6. Domain Intelligence Sub-Engines
            skills = SkillMapper.extract_from_sections(sections, text)
            experiences = ExperienceParser.parse_experience_section(sections.get("experience", ""))
            educations = EducationParser.parse_education_section(sections.get("education", ""))
            projects = ProjectParser.parse_projects_section(sections.get("projects", ""))
            certifications = CertificationParser.parse_certifications_section(sections.get("certifications", ""))
            languages = LanguageDetector.parse_languages_section(sections.get("languages", ""))
            achievements = AchievementParser.parse_achievements_section(sections.get("achievements", ""))

            # 7. Construct Profile & Map to Backward Compatible ParsedResumeResponse
            profile = ResumeProfile(
                personalInfo=personal_info,
                education=educations,
                experience=experiences,
                projects=projects,
                skills=skills,
                certifications=certifications,
                languages=languages,
                achievements=achievements,
                detected_layout=layout_metadata,
                detected_sections=list(sections.keys())
            )

            parsed_response = cls._convert_to_parsed_response(profile)
            logger.info(f"[ResumeIntelligencePipeline] Successfully constructed profile with {len(parsed_response.skills)} skills.")
            return parsed_response

        except Exception as e:
            logger.error(f"[ResumeIntelligencePipeline] Rule-based parsing failed: {e}. Executing Fallback Strategy...")
            return cls._execute_fallback(file_path, raw_text)

    @classmethod
    def _extract_personal_info(cls, header_text: str, model_name: str) -> SemanticPersonalInfo:
        email_match = re.search(r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b', header_text)
        phone_match = _INDIAN_PHONE.search(header_text) or _GENERIC_PHONE.search(header_text)
        linkedin_match = re.search(r'(https?://(?:www\.)?linkedin\.com/in/[\w-]+)', header_text, re.IGNORECASE)
        github_match = re.search(r'(https?://(?:www\.)?github\.com/[\w-]+)', header_text, re.IGNORECASE)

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
                extractor=model_name,
                extraction_method="header-heuristic"
            ) if full_name else None,
            email=SemanticExtractedEntity(
                value=email_match.group(0),
                source="resume_header",
                extractor=model_name,
                extraction_method="regex-email"
            ) if email_match else None,
            phone=SemanticExtractedEntity(
                value=phone_match.group(0).strip(),
                source="resume_header",
                extractor=model_name,
                extraction_method="regex-phone"
            ) if phone_match else None,
            linkedin=SemanticExtractedEntity(
                value=linkedin_match.group(0),
                source="resume_header",
                extractor=model_name,
                extraction_method="regex-social"
            ) if linkedin_match else None,
            github=SemanticExtractedEntity(
                value=github_match.group(0),
                source="resume_header",
                extractor=model_name,
                extraction_method="regex-social"
            ) if github_match else None
        )

    @classmethod
    def _convert_to_parsed_response(cls, profile: ResumeProfile) -> ParsedResumeResponse:
        # Convert the internal entity models to the ParsedResumeResponse model
        return ParsedResumeResponse(
            personalInfo={
                "fullName": profile.personalInfo.fullName.model_dump() if profile.personalInfo.fullName else None,
                "email": profile.personalInfo.email.model_dump() if profile.personalInfo.email else None,
                "phone": profile.personalInfo.phone.model_dump() if profile.personalInfo.phone else None,
                "linkedin": profile.personalInfo.linkedin.model_dump() if profile.personalInfo.linkedin else None,
                "github": profile.personalInfo.github.model_dump() if profile.personalInfo.github else None,
            },
            education=[
                {
                    "institution": e.institution.model_dump() if e.institution else None,
                    "degree": e.degree.model_dump() if e.degree else None,
                    "branch": e.branch.model_dump() if e.branch else None,
                    "startYear": e.startYear.model_dump() if e.startYear else None,
                    "endYear": e.endYear.model_dump() if e.endYear else None,
                    "gpa": e.gpa.model_dump() if e.gpa else None,
                    "grade": e.grade.model_dump() if e.grade else None,
                    "isCurrent": e.isCurrent,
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
                    "contributions": [c.model_dump() for c in p.contributions]
                } for p in profile.projects
            ],
            skills=[
                {
                    "name": s.name,
                    "category": s.category,
                    "confidence": s.confidence
                } for s in profile.skills
            ],
            certifications=[c.name.model_dump() for c in profile.certifications],
            languages=[l.language.model_dump() for l in profile.languages],
            achievements=[a.model_dump() for a in profile.achievements],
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
