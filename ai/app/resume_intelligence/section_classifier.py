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

_HEADING_CONNECTORS = {"and", "&", "/", "of", "+"}
_MAX_HEADING_WORDS = 5


class SectionClassifier:
    """
    Rule-based: classifies resume lines into canonical sections by matching heading lines
    against fixed regular expressions, or against a fixed list of heading words for headings
    written with extra words. No machine-learning model is used.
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

    # Words that make up section headings written with extra words ("Technical skills and Interests",
    # "Skills & Interests", "Relevant Coursework"). Each maps to the section it opens; None marks a
    # word that only qualifies another ("Technical", "Relevant", "Known").
    HEADING_WORDS: Dict[str, Optional[str]] = {
        **dict.fromkeys(("skills", "skill", "competencies", "proficiencies", "expertise", "abilities", "strengths"), "skills"),
        **dict.fromkeys(("projects",), "projects"),
        **dict.fromkeys(("experience", "internships", "internship", "employment"), "experience"),
        **dict.fromkeys(("education", "qualifications", "qualification"), "education"),
        **dict.fromkeys(("certifications", "certification", "certificates", "licenses", "licences"), "certifications"),
        **dict.fromkeys(("achievements", "achievement", "awards", "honors", "honours", "accomplishments", "recognitions"), "achievements"),
        **dict.fromkeys(("languages",), "languages"),
        **dict.fromkeys(("summary", "objective", "profile"), "summary"),
        **dict.fromkeys((
            "interests", "interest", "hobbies", "coursework", "activities", "extracurricular", "extra-curricular",
            "co-curricular", "volunteering", "publications", "responsibility", "responsibilities", "references",
            "declaration",
        ), "other"),
        **dict.fromkeys((
            "technical", "relevant", "key", "core", "professional", "personal", "academic", "other", "additional",
            "soft", "areas", "area", "known", "spoken", "work", "industry", "career", "positions", "position",
            "extra", "curricular", "general",
        ), None),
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

            detected = cls._match_heading(line) or cls._match_keyword_heading(line)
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

    @classmethod
    def _match_keyword_heading(cls, line: str) -> Optional[str]:
        """
        A heading written with extra words ("Technical skills and Interests", "Skills & Interests",
        "Relevant Coursework"). Only whole lines are considered, and only when they are short, start
        with a capital, carry no sentence punctuation and every word is a heading word, so a
        sentence such as "Implemented skills tracking" never ends a section.
        """
        text = line.strip().rstrip(":").strip()
        if not text or len(text) > 50 or not text[0].isupper() or re.search(r"[.,;:!?()]", text):
            return None
        words = [w for w in re.split(r"\s+|(?<=\w)(?=[&/+])|(?<=[&/+])(?=\w)", text.lower()) if w]
        if len(words) > _MAX_HEADING_WORDS:
            return None
        section: Optional[str] = None
        for word in words:
            if word in _HEADING_CONNECTORS:
                continue
            if word not in cls.HEADING_WORDS:
                return None
            section = section or cls.HEADING_WORDS[word]
        return section
