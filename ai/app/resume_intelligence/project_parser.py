"""
Rule-based parser for the Projects section. No machine-learning model is used: projects are
split by blank lines and by title-like lines (heuristics below), and technologies are read from
the title, a "Tech Stack:" line or the shared skill lexicon.
"""
import re
from typing import List, Optional, Tuple

from app.resume_intelligence.semantic_entities import SemanticProject, SemanticExtractedEntity
from app.resume_intelligence.skill_lexicon import get_lexicon

_EXTRACTOR = "rule-based:project-parser-v1"

_BULLET = re.compile(r"^\s*[•\-*‣▪●◦·–➢➤►✓✔]\s+")
_NUMBERING = re.compile(r"^\s*(?:\d{1,2}[.)]|\(\d{1,2}\))\s+")
_MONTH = r"(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?"
_DATE = re.compile(rf"(?:{_MONTH}\s+)?(?:19|20)\d{{2}}(?:\s*(?:-|–|—|to)\s*(?:Present|Ongoing|(?:{_MONTH}\s+)?(?:19|20)\d{{2}}))?", re.IGNORECASE)
# " | ", " – ", " — ", " - " separate the title from its tech stack, link or date
_TITLE_SEPARATOR = re.compile(r"\s+[|–—]\s+|\s+-\s+|\s*\|\s*")
# Lines that label part of the current project rather than start a new one
_LABEL_LINE = re.compile(
    r"^(?:technologies(?:\s+used)?|tech(?:nology)?\s*stack|tech|built\s+with|tools(?:\s+used)?|stack|skills(?:\s+used)?|"
    r"link|links|github|repo(?:sitory)?|demo|live(?:\s+demo)?|url|role|team(?:\s+size)?|duration|description|"
    r"guide|mentor|client|domain|environment)\s*[:\-–]",
    re.IGNORECASE,
)
_TECH_LABEL = re.compile(
    r"(?:Technologies(?:\s+used)?|Tech(?:nology)?\s*Stack|Built\s+with|Tools\s+used|Stack|Skills\s+used)\s*[:\-–]\s*(.+)",
    re.IGNORECASE,
)
# A line ending with one of these continues on the next line (a wrapped sentence)
_CONTINUES = re.compile(r"(?:\b(?:and|or|with|using|for|of|to|the|a|an|in|on|by|from|into|via)|[,;:&/(-])\s*$", re.IGNORECASE)
# Common first words of a description or bullet; a title rarely starts with one
_ACTION_VERBS = {
    "built", "developed", "designed", "created", "implemented", "used", "made", "led", "wrote", "added",
    "integrated", "deployed", "improved", "reduced", "achieved", "trained", "worked", "collaborated",
    "engineered", "automated", "optimized", "optimised", "architected", "researched", "analysed", "analyzed",
    "won", "secured", "received", "awarded", "presented", "published", "managed", "handled", "tested",
    "this", "the", "a", "an", "it", "we", "i", "my", "our", "users", "allows", "enables", "includes", "features",
}
_DATE_AT_END = re.compile(rf"\(?\s*{_DATE.pattern}\s*\)?\s*$", re.IGNORECASE)


def _entity(value: str, source: str, method: str) -> SemanticExtractedEntity:
    return SemanticExtractedEntity(value=value, source=source, extractor=_EXTRACTOR, extraction_method=method)


class ProjectParser:
    """
    Parses Projects section text into structured SemanticProject objects.

    A project starts at a blank line or at a title-like line: a short line that is not a
    bullet, does not end with a full stop and either carries a separator with a tech stack or
    date ("Campus Marketplace | React, Node.js"), contains a date, or follows a run of bullets
    (the bullet pattern changes back to a heading).
    """

    @classmethod
    def parse_projects_section(cls, text: str) -> List[SemanticProject]:
        if not text.strip():
            return []
        projects: List[SemanticProject] = []
        for title, body in cls._split_projects(text):
            project = cls._build_project(title, body)
            if project:
                projects.append(project)
        return projects

    # --- splitting -------------------------------------------------------------------------

    @classmethod
    def _split_projects(cls, text: str) -> List[Tuple[str, List[str]]]:
        projects: List[Tuple[str, List[str]]] = []
        title: Optional[str] = None
        body: List[str] = []
        previous: Optional[str] = None  # previous non-empty line

        def close() -> None:
            nonlocal title, body
            if title is not None:
                projects.append((title, body))
            title, body = None, []

        for raw_line in text.splitlines():
            line = raw_line.strip()
            if not line:
                close()
                previous = None
                continue
            if title is None:
                title = line
            elif cls._starts_new_project(line, previous, has_body=bool(body)):
                close()
                title = line
            else:
                body.append(line)
            previous = line
        close()
        return projects

    @classmethod
    def _starts_new_project(cls, line: str, previous: Optional[str], has_body: bool) -> bool:
        if _BULLET.match(line) or _LABEL_LINE.match(line):
            return False
        line = _NUMBERING.sub("", line)
        if not cls._looks_like_title(line):
            return False
        if previous is not None and _CONTINUES.search(previous):
            return False  # the previous line's sentence carries on here
        piped = "|" in line
        strong = cls._title_has_stack_or_date(line)
        if not has_body:
            # Right after a title comes its description, unless both lines are clearly titles
            # ("Chat App | React" directly followed by "Expense Tracker | Python")
            return strong and previous is not None and cls._title_has_stack_or_date(_NUMBERING.sub("", previous))
        if piped:
            return True
        if cls._first_word(line) in _ACTION_VERBS:
            return False  # "Deployed on AWS", "Won 2nd prize in 2023": a sentence, not a title
        if strong:
            return True
        previous_is_bullet = previous is not None and bool(_BULLET.match(previous))
        previous_is_sentence = previous is not None and previous.rstrip().endswith((".", "!", ")"))
        return previous_is_bullet or previous_is_sentence

    @staticmethod
    def _first_word(line: str) -> str:
        words = line.split()
        return re.sub(r"[^A-Za-z]", "", words[0]).lower() if words else ""

    @staticmethod
    def _looks_like_title(line: str) -> bool:
        if not line or len(line) > 100 or line.endswith((".", ",", ";", ":")):
            return False
        if not line[0].isupper() and not line[0].isdigit():
            return False
        name = _TITLE_SEPARATOR.split(line, maxsplit=1)[0]
        return 1 <= len(name.split()) <= 8

    @staticmethod
    def _title_has_stack_or_date(line: str) -> bool:
        parts = _TITLE_SEPARATOR.split(line, maxsplit=1)
        if len(parts) == 2 and parts[1].strip():
            return True
        return bool(_DATE_AT_END.search(line))

    # --- building --------------------------------------------------------------------------

    @classmethod
    def _build_project(cls, title_line: str, body: List[str]) -> Optional[SemanticProject]:
        title_line = _NUMBERING.sub("", _BULLET.sub("", title_line)).strip()
        name, title_tech = cls._split_title(title_line)
        if not name:
            return None

        description_line: Optional[str] = None
        content: List[str] = []
        for line in body:
            if _TECH_LABEL.match(_BULLET.sub("", line)) or _LABEL_LINE.match(_BULLET.sub("", line)):
                continue
            content.append(line)
        non_bullets = [line for line in content if not _BULLET.match(line)]
        if non_bullets:
            description_line = non_bullets[0]
        elif content:
            description_line = content[0]

        contributions = [
            _entity(_BULLET.sub("", line).strip(), "project_bullets", "bullet-extraction")
            for line in content
            if not (line is description_line and not _BULLET.match(line)) and len(_BULLET.sub("", line).strip()) > 10
        ]

        tech_stack = cls._extract_tech_stack("\n".join(body)) or title_tech
        if not tech_stack:
            tech_stack = [skill.name for skill in get_lexicon().find_skills("\n".join([title_line, *body]))]

        return SemanticProject(
            name=_entity(name, "project_title", "title-heuristic"),
            description=_entity(_BULLET.sub("", description_line).strip(), "project_summary", "first-body-line")
            if description_line else None,
            technologies=[_entity(t, "project_tech", "tech-regex") for t in tech_stack],
            contributions=contributions,
        )

    @staticmethod
    def _split_title(title_line: str) -> Tuple[str, List[str]]:
        """'Campus Marketplace | React, Node.js | Jan 2024' -> ('Campus Marketplace', ['React', 'Node.js'])."""
        parts = [p.strip() for p in _TITLE_SEPARATOR.split(title_line) if p.strip()]
        if not parts:
            return "", []
        name = _DATE.sub("", parts[0]).strip(" ()-–—,") or parts[0]
        tech: List[str] = []
        for part in parts[1:]:
            remainder = _DATE.sub("", part).strip(" ()-–—,")
            if not remainder or re.match(r"^(?:https?://|www\.|github\.com|link|github|demo|live)\b", remainder, re.IGNORECASE):
                continue
            labelled = _TECH_LABEL.match(remainder)
            if labelled:
                remainder = labelled.group(1)
            items = [t.strip() for t in re.split(r",|/|\s+\+\s+", remainder) if t.strip()]
            # A tech list: comma separated, or names the lexicon knows
            if len(items) > 1 or get_lexicon().find_skills(remainder):
                tech.extend(items)
        return name, tech

    @classmethod
    def _extract_tech_stack(cls, text: str) -> List[str]:
        # Lines like "Technologies: Python, React, MongoDB" or "Tech Stack: TypeScript, Docker"
        for line in text.splitlines():
            match = _TECH_LABEL.match(_BULLET.sub("", line).strip())
            if match:
                return [t.strip() for t in re.split(r",|\s+\|\s+", match.group(1)) if t.strip()]
        return []
