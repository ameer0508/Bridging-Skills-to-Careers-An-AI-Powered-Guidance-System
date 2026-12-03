import re
from typing import List
from app.resume_intelligence.semantic_entities import SemanticLanguage, SemanticExtractedEntity

_EXTRACTOR = "rule-based:language-detector-v1"


class LanguageDetector:
    """
    Rule-based: reads the spoken languages written in a resume's "Languages" section by
    matching a fixed list of language names. No machine-learning model is used.

    Nothing is assumed: a resume without a languages section has no spoken languages, and
    programming languages (Java, Python...) are never reported here.
    """

    KNOWN_LANGUAGES = [
        "English", "Spanish", "French", "German", "Mandarin", "Chinese", "Hindi", "Japanese", "Arabic",
        "Portuguese", "Russian", "Italian", "Korean",
        # Languages commonly listed on Indian resumes
        "Bengali", "Bangla", "Telugu", "Tamil", "Marathi", "Gujarati", "Kannada", "Malayalam", "Punjabi",
        "Odia", "Oriya", "Urdu", "Assamese", "Konkani", "Sanskrit", "Nepali", "Sindhi", "Kashmiri", "Maithili",
    ]

    PROFICIENCY_LEVELS = [
        "Native", "Bilingual", "Fluent", "Professional Working", "Conversational", "Elementary", "Intermediate",
        "Advanced", "Basic", "Mother Tongue",
    ]

    @classmethod
    def find_spoken_languages(cls, text: str) -> List[str]:
        """Names of the known spoken languages mentioned in the text, in list order."""
        return [lang for lang in cls.KNOWN_LANGUAGES if re.search(r'\b' + re.escape(lang) + r'\b', text or "", re.IGNORECASE)]

    @classmethod
    def parse_languages_section(cls, text: str) -> List[SemanticLanguage]:
        detected: List[SemanticLanguage] = []
        for lang in cls.find_spoken_languages(text):
            proficiency = cls._extract_proficiency(text, lang)
            detected.append(SemanticLanguage(
                language=SemanticExtractedEntity(
                    value=lang,
                    source="languages_section",
                    extractor=_EXTRACTOR,
                    extraction_method="language-name-match"
                ),
                proficiency=SemanticExtractedEntity(
                    value=proficiency,
                    source="languages_section",
                    extractor=_EXTRACTOR,
                    extraction_method="proficiency-regex"
                ) if proficiency else None
            ))
        return detected

    @classmethod
    def _extract_proficiency(cls, text: str, language: str) -> str:
        for level in cls.PROFICIENCY_LEVELS:
            pattern = r'\b' + re.escape(language) + r'[\s\(\:\-]*' + re.escape(level) + r'\b'
            if re.search(pattern, text, re.IGNORECASE):
                return level
        # No level written: none is reported (previously "Proficient" was assumed)
        return ""
