"""
Rule-based parser for the Education section. No machine-learning model is used: degrees,
branches, institutions, years and grades are read with fixed regular expressions and keyword
lists, and only what is written is returned (no degree, branch or grade scale is assumed).
"""
import re
from dataclasses import dataclass, field
from typing import List, Optional, Tuple

from app.resume_intelligence.semantic_entities import SemanticEducation, SemanticExtractedEntity


@dataclass
class EducationGrade:
    value: str
    scale: Optional[str]
    grade_type: str
    text: str
    display_text: str
    numeric_value: Optional[float] = None
    # Backward-compatible aliases
    @property
    def kind(self) -> str:
        return self.grade_type

_EXTRACTOR = "rule-based:education-parser-v1"

# \uf0b7 and \uf0a7 are the Symbol and Wingdings bullets as PDF text extraction returns them
_BULLET = re.compile(r"^\s*[•\-*‣▪●◦·–\uf0b7\uf0a7](?:\s+|$)")
_MONTH = r"(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?"
_YEAR = r"(?:19|20)\d{2}"
_ONGOING = r"(?:Present|Current|Currently|Now|Ongoing|Till\s+Date|Till\s+Now|Pursuing)"

# "2021 - 2025", "Aug 2021 – May 2025", "2021–Present", "2021-25"
_YEAR_RANGE = re.compile(
    rf"(?:{_MONTH}\s+)?(?P<start>{_YEAR})\s*(?:-|–|—|to)\s*"
    rf"(?:(?P<ongoing>{_ONGOING})|(?:{_MONTH}\s+)?(?P<end>{_YEAR})|(?P<short>\d{{2}})(?!\d))",
    re.IGNORECASE,
)
# "Expected 2025", "Expected: May 2025", "Graduating 2025", "Class of 2025"
_EXPECTED_YEAR = re.compile(
    rf"\b(?P<label>Expected|Exp\.|Graduating|Expected\s+Graduation|Graduation|Class\s+of|Batch\s+of|Batch)"
    rf"\s*(?:[:\-–]|in)?\s*(?:{_MONTH}\s+)?(?P<year>{_YEAR})\b",
    re.IGNORECASE,
)
_SINGLE_YEAR = re.compile(rf"(?<!\d)({_YEAR})(?!\d)")
_STILL_STUDYING = re.compile(rf"\b{_ONGOING}\b", re.IGNORECASE)

# Grades: "CGPA: 9.2/10", "8.5 CGPA", "GPA: 3.6/4.0", "85%", "92.5 percent", "Percentage: 78", "Grade: A+", "First Class"
_NUMBER = r"\d{1,3}(?:\.\d{1,2})?"
_GPA_KIND = r"CGPA|CPI|SGPA|GPA"
_GRADE_LABEL_FIRST = re.compile(
    rf"\b(?P<kind>{_GPA_KIND})\b\s*(?:[:\-–=]|of|is)?\s*(?P<value>{_NUMBER})"
    rf"(?:\s*(?:/|out\s+of)\s*(?P<scale>{_NUMBER}))?",
    re.IGNORECASE,
)
_GRADE_VALUE_FIRST = re.compile(
    rf"(?<![\d.])(?P<value>{_NUMBER})(?:\s*(?:/|out\s+of)\s*(?P<scale>{_NUMBER}))?\s*(?P<kind>{_GPA_KIND})\b",
    re.IGNORECASE,
)
_PERCENTAGE = re.compile(
    rf"(?:\b(?:Percentage|Percent|Marks|Aggregate)\b\s*(?:[:\-–=]|of)?\s*(?P<labelled>{_NUMBER})\s*(?:%|percent\b)?)"
    rf"|(?<![\d.])(?P<value>{_NUMBER})\s*(?:%|percent\b)",
    re.IGNORECASE,
)
_LETTER_GRADE = re.compile(
    r"\b(?:Grade|Letter\s+Grade)\b\s*(?:[:\-–=]|of|is)?\s*(?P<letter>[A-F][+-]?)(?=\s|$|[,;|()])",
    re.IGNORECASE,
)
_CLASSIFICATION = re.compile(
    r"\b(?P<class>(?:First|Second)\s+Class(?:\s+with\s+Distinction)?|Distinction|Summa\s+Cum\s+Laude|Magna\s+Cum\s+Laude|Cum\s+Laude|Merit)\b",
    re.IGNORECASE,
)
_AMBIGUOUS_GRADE = re.compile(
    rf"\b(?:Grade|Score|Result|Marks)\b\s*(?:[:\-–=]|of|is)?\s*(?P<value>{_NUMBER})(?:\s*/\s*(?P<scale>{_NUMBER}))?\b",
    re.IGNORECASE,
)

# Degrees. Short forms that are also ordinary words or initials (BE, MS, BA, MA) must be written
# in capitals; distinctive ones (B.Tech, B.Sc, MBA) are matched in any case. B.E. and M.E. may be
# written with or without dots and spaces: "B.E.", "B.E", "B. E.", "B E", "BE".
_DEGREE_PATTERNS: List[Tuple[str, int]] = [
    (r"Bachelor\s+of\s+(?:Technology|Engineering|Science|Computer\s+Applications?|Arts|Commerce|Business\s+Administration|Architecture|Design|Pharmacy)", re.IGNORECASE),
    (r"Master\s+of\s+(?:Technology|Engineering|Science|Computer\s+Applications?|Arts|Commerce|Business\s+Administration|Design)", re.IGNORECASE),
    (r"Doctor\s+of\s+Philosophy", re.IGNORECASE),
    (r"Post\s*Graduate\s+Diploma|Associate\s+Degree|Diploma", re.IGNORECASE),
    (r"B\.?\s?Tech|M\.?\s?Tech|B\.?\s?Sc|M\.?\s?Sc|B\.?\s?Com|M\.?\s?Com|B\.?\s?Arch|B\.?\s?Pharm|Ph\.?\s?D\.?|BCA|MCA|MBA|BBA|PGDM", re.IGNORECASE),
    (r"[BM]\s?\.?\s?E\.?|B\.S\.?|M\.S\.?|B\.A\.?|M\.A\.?|BS|MS|BA|MA", 0),
    # School leaving qualifications commonly listed by Indian students
    (r"Class\s+(?:XII|X|12(?:th)?|10(?:th)?)|(?:XII|X)(?:th)?\s+(?:Standard|Grade)|12th|10th|"
     r"Higher\s+Secondary(?:\s+(?:Certificate|Education|School\s+Certificate))?|Senior\s+Secondary(?:\s+(?:Certificate|Education))?|"
     r"Secondary\s+School\s+Certificate|HSC|SSC|Intermediate", re.IGNORECASE),
]
_DEGREES = [re.compile(rf"(?<![A-Za-z]){p}(?![A-Za-z])", flags) for p, flags in _DEGREE_PATTERNS]
_SCHOOL_DEGREE = re.compile(r"Class|XII|\bX\b|12|10|Secondary|HSC|SSC|Intermediate", re.IGNORECASE)

# Branches (fields of study) as commonly written; the text is returned as written
_ENG = r"(?:\s+Engineering)?"
_AND = r"\s*(?:and|&)\s*"
_BRANCHES = [re.compile(p, re.IGNORECASE) for p in (
    rf"Computer\s+Science{_AND}Engineering(?:\s*\([^)]{{2,40}}\))?",
    rf"Computer\s+Science{_AND}(?:Information\s+Technology|Business\s+Systems|Design)",
    rf"Electronics{_AND}(?:Communication|Telecommunication|Instrumentation|Computer){_ENG}",
    rf"Electrical{_AND}Electronics{_ENG}",
    rf"Artificial\s+Intelligence{_AND}(?:Machine\s+Learning|Data\s+Science)",
    rf"Instrumentation{_AND}Control{_ENG}",
    rf"Mathematics{_AND}Computing",
    rf"Computer\s+Science{_ENG}",
    rf"Computer\s+Engineering",
    rf"Computer\s+Applications?",
    rf"Information\s+(?:Technology|Science){_ENG}",
    rf"Data\s+Science{_ENG}",
    rf"Artificial\s+Intelligence",
    rf"(?:Electronics|Electrical|Mechanical|Civil|Chemical|Aerospace|Aeronautical|Automobile|Production|Industrial|Metallurgical|Mining|Biomedical|Environmental|Software|Mechatronics|Robotics){_ENG}",
    rf"Bio-?technology",
)]
# Branch abbreviations, only accepted right after the degree: "B.Tech (CSE)", "B.E. - ECE", "B.Tech in IT"
_BRANCH_ABBREVIATION = re.compile(
    r"^\s*(?:in\s+|[-–—,:(]\s*|\s)(CSE\s*\(\s*[A-Za-z &]+\)|CSE|CS|ECE|EEE|EE|IT|ME|CE|EIE|ICE|ISE|AI\s*&\s*DS|AI\s*&\s*ML|AIDS|AIML|E&TC|ENTC)(?![A-Za-z])"
)
# Any other field written after the degree: "B.Sc in Physics", "Master of Science (Statistics)"
_BRANCH_AFTER_DEGREE = re.compile(r"^\s*(?:in\s+|\(\s*|[-–—:]\s+)([A-Z][A-Za-z&.' ]{2,60}?)\s*(?=[,|()\d]|\s+(?:from|at)\s|\s+[-–—]\s|$)")

_INSTITUTION_KEYWORD = re.compile(
    r"\b(?:University|College|Institute|Institution|School|Academy|Polytechnic|Vidyalaya|Vidyapeeth|Vidyapith|"
    r"Vishwavidyalaya|Mahavidyalaya|Campus)\b",
    re.IGNORECASE,
)
_INSTITUTION_ACRONYM = re.compile(r"\b(?:IIT|NIT|IIIT|BITS|IISc|VIT|NSUT|DTU)\b")
_COURSEWORK_LINE = re.compile(r"^(?:relevant\s+)?(?:course\s*work|courses|subjects|electives)\s*[:\-–]", re.IGNORECASE)


@dataclass
class _Entry:
    degree: str = ""
    degree_line: str = ""
    branch: str = ""
    institution: str = ""
    start_year: str = ""
    end_year: str = ""
    end_year_method: str = ""
    is_current: Optional[bool] = None
    grade: Optional[EducationGrade] = None
    gpa_text: str = ""
    lines: List[str] = field(default_factory=list)

    def has_content(self) -> bool:
        return bool(self.degree or self.institution)


def _entity(value: str, source: str, method: str) -> SemanticExtractedEntity:
    return SemanticExtractedEntity(value=value, source=source, extractor=_EXTRACTOR, extraction_method=method)


class EducationParser:
    """
    Parses Education section text into structured SemanticEducation objects.

    One entry may span several lines (degree on one line, institution and years on the next,
    grade below). A new entry starts at a blank line, or at a line naming a degree or an
    institution when the current entry already has one.
    """

    @classmethod
    def parse_education_section(cls, text: str) -> List[SemanticEducation]:
        if not text.strip():
            return []

        entries: List[_Entry] = []
        current = _Entry()

        def close() -> None:
            nonlocal current
            if current.has_content():
                entries.append(current)
            current = _Entry()

        for raw_line in text.splitlines():
            line = _BULLET.sub("", raw_line).strip()
            if not line:
                close()
                continue
            if _COURSEWORK_LINE.match(line):
                current.lines.append(line)
                continue

            degree, degree_end = cls._find_degree(line)
            institution = cls._extract_institution(line, degree)
            if (degree and current.degree) or (institution and current.institution):
                close()
            cls._read_line_into(current, line, degree, degree_end, institution)
        close()

        return [cls._to_semantic(entry) for entry in entries]

    # --- per-line reading ------------------------------------------------------------------

    @classmethod
    def _read_line_into(cls, entry: _Entry, line: str, degree: str, degree_end: int, institution: str) -> None:
        entry.lines.append(line)
        if degree and not entry.degree:
            entry.degree = degree
            entry.degree_line = line
            rest = line[degree_end:]
            if institution:
                rest = rest.replace(institution, " | ")
            branch = cls._extract_branch_after_degree(rest, degree)
            if branch:
                entry.branch = branch
        if not entry.branch:
            entry.branch = cls._extract_known_branch(line, institution)
        if institution and not entry.institution:
            entry.institution = institution
        if not entry.start_year and not entry.end_year:
            cls._read_years(entry, line)
        elif entry.is_current is None and _STILL_STUDYING.search(line):
            entry.is_current = True
        if entry.grade is None:
            grade = cls.extract_grade(line)
            if grade:
                entry.grade = grade
                entry.gpa_text = grade.display_text

    @staticmethod
    def _find_degree(line: str) -> Tuple[str, int]:
        best: Optional[re.Match] = None
        for pattern in _DEGREES:
            match = pattern.search(line)
            if match and (best is None or match.start() < best.start()):
                best = match
        if not best:
            return "", 0
        return re.sub(r"\s+", " ", best.group(0)).strip(), best.end()

    @staticmethod
    def _extract_known_branch(text: str, institution: str = "") -> str:
        searchable = text.replace(institution, " ") if institution else text
        for pattern in _BRANCHES:
            match = pattern.search(searchable)
            if match:
                return re.sub(r"\s+", " ", match.group(0)).strip()
        return ""

    @classmethod
    def _extract_branch_after_degree(cls, rest: str, degree: str) -> str:
        known = cls._extract_known_branch(rest.split("|")[0])
        if known:
            return known
        abbreviation = _BRANCH_ABBREVIATION.match(rest)
        if abbreviation:
            return re.sub(r"\s+", "", abbreviation.group(1)) if "&" in abbreviation.group(1) else abbreviation.group(1).strip()
        if _SCHOOL_DEGREE.search(degree):
            return ""  # "Class XII (CBSE)": the board is not a branch
        written = _BRANCH_AFTER_DEGREE.match(rest)
        if written:
            candidate = written.group(1).strip(" .")
            if candidate and not _INSTITUTION_KEYWORD.search(candidate) and not _INSTITUTION_ACRONYM.search(candidate):
                return candidate
        return ""

    @classmethod
    def _extract_institution(cls, text: str, degree: str = "") -> str:
        # A grade written on the same line ("... (Affiliated to VTU)    CGPA: 9.79") is its own field
        for grade in (_GRADE_LABEL_FIRST, _GRADE_VALUE_FIRST, _PERCENTAGE, _LETTER_GRADE, _CLASSIFICATION, _AMBIGUOUS_GRADE):
            text = grade.sub(" | ", text)
        for segment in re.split(r"\s*[|,•;]\s*|\s+[–—]\s+|\s+-\s+", text):
            if not (_INSTITUTION_KEYWORD.search(segment) or _INSTITUTION_ACRONYM.search(segment)):
                continue
            # "B.Tech in CSE from Example Institute of Technology"
            parts = re.split(r"\s+(?:from|at)\s+", segment, flags=re.IGNORECASE)
            candidate = parts[-1]
            candidate = _YEAR_RANGE.sub(" ", candidate)
            candidate = _SINGLE_YEAR.sub(" ", candidate)
            candidate = re.sub(r"\(\s*\)", " ", candidate)  # brackets that only held the years
            candidate = re.sub(r"\s+", " ", candidate).strip(" -–—:")
            if candidate.count("(") != candidate.count(")"):
                candidate = candidate.strip("()").strip()
            if candidate and (_INSTITUTION_KEYWORD.search(candidate) or _INSTITUTION_ACRONYM.search(candidate)):
                if degree and candidate.startswith(degree):
                    continue
                return candidate
        return ""

    @staticmethod
    def _read_years(entry: _Entry, line: str) -> None:
        span = _YEAR_RANGE.search(line)
        if span:
            entry.start_year = span.group("start")
            if span.group("ongoing"):
                entry.is_current = True
            elif span.group("end"):
                entry.end_year = span.group("end")
                entry.end_year_method = "year-range-regex"
            elif span.group("short"):
                entry.end_year = span.group("start")[:2] + span.group("short")
                entry.end_year_method = "year-range-regex"
            if _EXPECTED_YEAR.search(line) or re.search(r"\bExpected\b", line, re.IGNORECASE):
                entry.is_current = True
            return
        expected = _EXPECTED_YEAR.search(line)
        if expected:
            entry.end_year = expected.group("year")
            label = expected.group("label").lower()
            if label.startswith(("exp", "graduating")):
                entry.is_current = True
                entry.end_year_method = "expected-year-regex"
            else:
                entry.end_year_method = "graduation-year-regex"
            return
        single = _SINGLE_YEAR.search(line)
        if single:
            # A lone year next to a degree is the year it was (or will be) completed
            entry.end_year = single.group(1)
            entry.end_year_method = "year-regex"
            if _STILL_STUDYING.search(line):
                entry.is_current = True
        elif _STILL_STUDYING.search(line):
            entry.is_current = True

    # --- grades ----------------------------------------------------------------------------

    @staticmethod
    def extract_grade(text: str) -> Optional[EducationGrade]:
        """
        Dynamically detect and preserve the original grading format without converting
        percentages to CGPA or assuming an unstated university scale.
        """
        # 1. Explicit percentage ("85%", "92.5 percent", "Percentage: 78")
        pct_match = _PERCENTAGE.search(text)
        if pct_match:
            raw = (pct_match.group("labelled") or pct_match.group("value")).strip()
            try:
                num = float(raw)
            except ValueError:
                num = -1.0
            if 0 < num <= 100:
                val_str = f"{num:g}"
                return EducationGrade(
                    value=val_str,
                    numeric_value=num,
                    scale="100",
                    grade_type="percentage",
                    text=pct_match.group(0).strip(),
                    display_text=f"{val_str}%",
                )

        # 2. Explicit CGPA / CPI / SGPA / GPA ("8.5 CGPA", "CGPA: 9.2/10", "GPA: 3.6/4.0")
        for pattern in (_GRADE_LABEL_FIRST, _GRADE_VALUE_FIRST):
            match = pattern.search(text)
            if not match:
                continue
            raw_val = match.group("value").strip()
            value = float(raw_val)
            raw_kind = match.group("kind").upper()
            grade_type = "gpa" if raw_kind == "GPA" else "cgpa"
            scale_text = match.group("scale").strip() if match.group("scale") else None
            scale_num = float(scale_text) if scale_text else None
            if value <= 0 or (scale_num is not None and (scale_num <= 0 or value > scale_num)):
                continue
            display = f"{raw_val} {raw_kind} / {scale_text}" if scale_text else f"{raw_val} {raw_kind}"
            return EducationGrade(
                value=raw_val,
                numeric_value=value,
                scale=scale_text,
                grade_type=grade_type,
                text=match.group(0).strip(),
                display_text=display,
            )

        # 3. Letter grade ("Grade: A+", "Grade: B")
        letter_match = _LETTER_GRADE.search(text)
        if letter_match:
            letter = letter_match.group("letter").upper()
            return EducationGrade(
                value=letter,
                numeric_value=None,
                scale=None,
                grade_type="letter_grade",
                text=letter_match.group(0).strip(),
                display_text=f"Grade: {letter}",
            )

        # 4. Academic classification ("First Class", "Distinction", "Cum Laude")
        class_match = _CLASSIFICATION.search(text)
        if class_match:
            cls_val = re.sub(r"\s+", " ", class_match.group("class")).strip()
            return EducationGrade(
                value=cls_val,
                numeric_value=None,
                scale=None,
                grade_type="classification",
                text=class_match.group(0).strip(),
                display_text=cls_val,
            )

        # 5. Ambiguous numeric grade ("Grade: 8.5", "Score: 8.5") -> preserve raw value as unknown scale
        amb_match = _AMBIGUOUS_GRADE.search(text)
        if amb_match:
            raw_val = amb_match.group("value").strip()
            scale_text = amb_match.group("scale").strip() if amb_match.group("scale") else None
            try:
                num = float(raw_val)
            except ValueError:
                num = None
            display = f"{raw_val}/{scale_text}" if scale_text else raw_val
            return EducationGrade(
                value=raw_val,
                numeric_value=num,
                scale=scale_text,
                grade_type="unknown",
                text=amb_match.group(0).strip(),
                display_text=display,
            )

        return None

    # --- output ----------------------------------------------------------------------------

    @staticmethod
    def _to_semantic(entry: _Entry) -> SemanticEducation:
        return SemanticEducation(
            institution=_entity(entry.institution, "education_header", "institution-keyword") if entry.institution else None,
            degree=_entity(entry.degree, "education_header", "degree-regex") if entry.degree else None,
            branch=_entity(entry.branch, "education_header", "branch-regex") if entry.branch else None,
            startYear=_entity(entry.start_year, "education_year", "year-range-regex") if entry.start_year else None,
            endYear=_entity(entry.end_year, "education_year", entry.end_year_method or "year-regex") if entry.end_year else None,
            gpa=_entity(entry.gpa_text, "education_gpa", "grade-format-regex") if entry.gpa_text else None,
            gradeValue=_entity(entry.grade.value, "education_gpa", f"grade-{entry.grade.grade_type}") if entry.grade else None,
            gradeType=entry.grade.grade_type if entry.grade else None,
            gradeScale=entry.grade.scale if entry.grade else None,
            originalGradeText=entry.grade.text if entry.grade else None,
        )
