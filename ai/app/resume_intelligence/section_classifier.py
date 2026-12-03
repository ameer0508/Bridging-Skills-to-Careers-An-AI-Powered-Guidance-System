import re
from typing import Dict, List, Optional

from app.resume_intelligence.language_detector import LanguageDetector
from app.resume_intelligence.skill_lexicon import get_lexicon

# Labels that name a group of skills ("Languages: Java, Python", "Frameworks: React"). Inside a
# skills, projects or experience block they are sub-labels of that block, not new sections.
_SKILL_SUB_LABEL = re.compile(
    r"^(?:(?:programming|coding|computer|scripting)\s+)?languages?$"
    r"|^(?:frameworks?|libraries|frameworks?\s*(?:&|and|/)\s*libraries|tools?|technologies|tech\s+stack"
    r"|databases?|platforms?|cloud|devops|web\s+technologies|developer\s+tools|others?|concepts|core\s+subjects)$",
    re.IGNORECASE,
)


class SectionClassifier:
    """
    Rule-based: classifies resume lines into canonical sections by matching heading lines
    against fixed regular expressions. No machine-learning model is used.
    """

    SECTION_PATTERNS: Dict[str, List[str]] = {
        "header": [
            r"contact", r"contact\s+(?:details|information|info)", r"personal\s+(?:details|information|info)",
        ],
        "experience": [
            r"work\s+experience", r"professional\s+experience", r"employment\s+history",
            r"work\s+history", r"career\_summary", r"career\s+history", r"relevant\s+experience",
            r"experience", r"internships?", r"internship\s+experience", r"industry\s+experience"
        ],
        "education": [
            r"education", r"academic\s+background", r"academic\s+qualifications?",
            r"education\s+&\s+credentials", r"educational\s+qualifications?", r"academic\s+details",
            r"degrees?",
        ],
        "skills": [
            r"technical\s+skills", r"core\s+competencies", r"skills\s+&\s+abilities",
            r"areas\s+of\s+expertise", r"technologies", r"technical\s+proficiencies",
            r"skills", r"programming\s+languages", r"skills\s+overview", r"key\s+skills", r"skill\s+set",
        ],
        "projects": [
            r"projects", r"academic\s+projects", r"personal\s+projects", r"key\s+projects",
            r"research\s+experience", r"open\s+source\s+contributions", r"portfolio\s+projects",
            r"major\s+projects", r"mini\s+projects", r"technical\s+projects",
        ],
        "certifications": [
            r"certifications?", r"licenses\s+&\s+certifications?", r"professional\s+certifications?",
            r"credentials", r"accreditations?", r"certificates?", r"courses\s+(?:&|and)\s+certifications?",
        ],
        "achievements": [
            r"achievements?", r"key\s+achievements?", r"scholastic\s+achievements?", r"academic\s+achievements?",
            r"awards?", r"honou?rs?", r"accomplishments?",
            r"(?:awards?|honou?rs?|achievements?)\s*(?:&|and|/|,)\s*(?:awards?|honou?rs?|achievements?|recognitions?)",
            r"awards?\s+(?:&|and)\s+recognitions?",
        ],
        "languages": [
            r"languages?", r"language\s+proficiency", r"spoken\s+languages?", r"languages?\s+known",
        ],
        "summary": [
            r"summary", r"professional\s+summary", r"profile", r"executive\s+summary",
            r"about\s+me", r"objective", r"career\s+objective"
        ]
    }

    # Sections in which "Languages:", "Tools:", "Technologies:" are sub-labels of the same block
    _BLOCKS_WITH_SKILL_LABELS = ("skills", "projects", "experience")

    @classmethod
    def classify_sections(cls, raw_text: str) -> Dict[str, str]:
        """
        Splits text into lines/blocks and groups them under canonical section names.
        Returns a dict mapping section_name -> block_text.
        """
        sections: Dict[str, List[str]] = {
            "header": [],
            "summary": [],
            "experience": [],
            "education": [],
            "skills": [],
            "projects": [],
            "certifications": [],
            "achievements": [],
            "languages": [],
            "other": []
        }

        current_section = "header"
        for raw_line in raw_text.splitlines():
            line = raw_line.strip()
            if not line:
                # Blank lines are kept: they separate jobs and projects inside a section
                sections[current_section].append("")
                continue

            detected = cls._match_heading(line)
            if detected:
                current_section = detected
                continue

            # Inline heading: "Skills: Python, SQL" or "Languages - English, Hindi"
            inline = re.match(r"^([A-Za-z &/]{3,40}?)\s*[:\-–]\s+(.+)$", line)
            if inline:
                label, content = inline.group(1).strip(), inline.group(2).strip()
                if current_section in cls._BLOCKS_WITH_SKILL_LABELS and _SKILL_SUB_LABEL.match(label):
                    # "Languages: Java, Python" inside skills, "Technologies: React" inside a project:
                    # a sub-label of the current block, which continues after it. Only a line that
                    # names spoken languages and no technical skill ("Languages: English, Hindi")
                    # is moved to the languages section.
                    is_spoken_only = (
                        re.search(r"languages?$", label, re.IGNORECASE) is not None
                        and LanguageDetector.find_spoken_languages(content)
                        and not get_lexicon().find_skills(content)
                    )
                    if is_spoken_only:
                        sections["languages"].append(content)
                    else:
                        sections[current_section].append(line)
                    continue
                inline_section = cls._match_heading(label)
                if inline_section == "languages":
                    # A single labelled line elsewhere ("Languages: English, Hindi" in the header)
                    # belongs wherever its content says; the current section does not change
                    sections[cls._route_language_line(content)].append(content)
                    continue
                if inline_section:
                    current_section = inline_section
                    sections[current_section].append(content)
                    continue

            if current_section == "languages":
                sections[cls._route_language_line(line)].append(line)
            else:
                sections[current_section].append(line)

        return {k: "\n".join(v).strip() for k, v in sections.items() if "\n".join(v).strip()}

    @staticmethod
    def _route_language_line(content: str) -> str:
        """
        A line under a "Languages" heading is about spoken languages only when it names spoken
        languages; a list of programming languages ("Java, Python, C++") is a list of skills.
        """
        spoken = LanguageDetector.find_spoken_languages(content)
        technical = get_lexicon().find_skills(content)
        if technical and not spoken:
            return "skills"
        return "languages"

    @classmethod
    def _match_heading(cls, line: str) -> Optional[str]:
        # Heading criteria: short line (< 50 chars), no trailing period, matches pattern
        if len(line) > 50 or line.endswith('.'):
            return None

        clean_line = line.lower().strip(':').strip('-').strip()

        for canonical, patterns in cls.SECTION_PATTERNS.items():
            for p in patterns:
                if re.fullmatch(p, clean_line):
                    return canonical
        return None
