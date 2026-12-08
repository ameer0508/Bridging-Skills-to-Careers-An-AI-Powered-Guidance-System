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

_BULLET = re.compile(r"^\s*[•\-*‣▪●◦·–➢➤►✓✔\uf0b7\uf0a7](?:\s+|$)")
_NUMBERING = re.compile(r"^\s*(?:\d{1,2}[.)]|\(\d{1,2}\))\s+")
_MONTH = r"(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?"
_DATE = re.compile(rf"(?:{_MONTH}\s+)?(?:19|20)\d{{2}}(?:\s*(?:-|–|—|to)\s*(?:Present|Ongoing|(?:{_MONTH}\s+)?(?:19|20)\d{{2}}))?", re.IGNORECASE)
# " | ", " – ", " — ", " - " separate the title from its tech stack, link or date
_TITLE_SEPARATOR = re.compile(r"\s+[|–—]\s+|\s+-\s+|\s*\|\s*")
# Lines that label part of the current project rather than start a new one
_LABEL_LINE = re.compile(
    r"^(?:technologies(?:\s+used)?|tech(?:nology)?\s*stack|tech|built\s+with|tools(?:\s+used)?|stack|skills(?:\s+used)?|"
    r"link|links|github|repo(?:sitory)?|demo|live(?:\s+demo)?|url|role|team(?:\s+size)?|duration|dates?|timeline|"
    r"description|overview|summary|guide|mentor|client|domain|environment)\s*[:\-–]",
    re.IGNORECASE,
)
_DESCRIPTION_LABEL = re.compile(r"^(?:description|overview|summary)\s*[:\-–]\s*(.+)", re.IGNORECASE)
_DURATION_LABEL = re.compile(r"^(?:duration|dates?|timeline)\s*[:\-–]\s*(.+)", re.IGNORECASE)
_URL_PATTERN = re.compile(r"(?:https?://[^\s,|)>]+|www\.[^\s,|)>]+|github\.com/[\w.-]+(?:/[\w.-]+)?)", re.IGNORECASE)
_OUTCOME_PATTERN = re.compile(
    r"\b(?:reduced|improved|increased|achieved|boosted|accelerated|saved|scaled|handled|served|won|secured|awarded)\b"
    r"|\b\d+(?:\.\d+)?\s*(?:%|x|ms|s|users?|requests?|k\+|m\+)\b",
    re.IGNORECASE,
)
_TECH_LABEL = re.compile(
    r"(?:Technologies(?:\s+used)?|Tech(?:nology)?\s*Stack|Built\s+with|Tools(?:\s+used)?|Stack|Skills(?:\s+used)?)\s*[:\-–]\s*(.+)",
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
# End of a sentence: a full stop, "!" or "?" followed by a space or the end ("Node.js" is not one)
_SENTENCE_END = re.compile(r"[.!?](?=\s|$)")
# Short words that stay lower case in a Title Case project name
_TITLE_SMALL_WORDS = {"a", "an", "and", "as", "at", "by", "for", "from", "in", "of", "on", "or", "the", "to", "via", "with", "using", "&"}
_MAX_TITLE_WORDS = 10


def _entity(value: str, source: str, method: str) -> SemanticExtractedEntity:
    return SemanticExtractedEntity(value=value, source=source, extractor=_EXTRACTOR, extraction_method=method)


class ProjectParser:
    """
    Parses Projects section text into structured SemanticProject objects.

    A project starts at a blank line or at a title-like line: a short line that is not a
    bullet, does not end with a full stop and either carries a separator with a tech stack or
    date ("Campus Marketplace | React, Node.js"), contains a date, or follows a run of bullets
    (the bullet pattern changes back to a heading). A title-like line right after the previous
    project's "Technologies:" line also starts a new project, even when it ends with ":".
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
        has_numbering = bool(_NUMBERING.match(line))
        line = _NUMBERING.sub("", line)
        if has_numbering and cls._looks_like_title(line):
            return True
        if (has_body and previous is not None and _LABEL_LINE.match(_BULLET.sub("", previous))
                and cls._looks_like_title_after_label(line)):
            # "Technologies: Java Swing" usually closes a project; a title-like line after it
            # ("Mealora: Connecting Donors and NGOs:") starts the next one
            return True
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
        previous_is_url = previous is not None and bool(_URL_PATTERN.fullmatch(previous.strip()))
        return previous_is_bullet or previous_is_sentence or (previous_is_url and cls._is_title_case(line))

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

    @classmethod
    def _looks_like_title_after_label(cls, line: str) -> bool:
        """
        A project title as it follows the previous project's "Technologies:" line: short, not a
        sentence, not starting with a verb, and either in Title Case, ending with ":" or carrying
        a short tag after " – " / " | " ("Weather Impact on Daily Activities – PowerBI Project").
        """
        ends_with_colon = line.endswith(":")
        line = line.rstrip(":").strip()
        if not line or line.endswith((".", ",", ";")) or not (line[0].isupper() or line[0].isdigit()):
            return False
        if cls._first_word(line) in _ACTION_VERBS:
            return False
        parts = _TITLE_SEPARATOR.split(line, maxsplit=1)
        name = parts[0].strip()
        if not 1 <= len(name.split()) <= _MAX_TITLE_WORDS:
            return False
        has_short_tag = len(parts) == 2 and 0 < len(parts[1].split()) <= 6
        return ends_with_colon or has_short_tag or cls._is_title_case(name)

    @staticmethod
    def _is_title_case(text: str) -> bool:
        words = [w for w in re.findall(r"[A-Za-z0-9][\w'’.+#-]*", text) if w.lower() not in _TITLE_SMALL_WORDS]
        return bool(words) and all(w[0].isupper() or w[0].isdigit() for w in words)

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
        name, title_tech, title_url, title_duration = cls._split_title_details(title_line)
        if not name:
            return None

        description_line: Optional[str] = None
        duration_val: Optional[str] = title_duration
        project_url: Optional[str] = title_url
        content: List[str] = []

        for line in body:
            clean_line = _BULLET.sub("", line).strip()
            if not project_url:
                url_m = _URL_PATTERN.search(clean_line)
                if url_m:
                    project_url = url_m.group(0).rstrip(".,;)")
            if not duration_val:
                dur_m = _DURATION_LABEL.match(clean_line)
                if dur_m:
                    duration_val = dur_m.group(1).strip()
            desc_m = _DESCRIPTION_LABEL.match(clean_line)
            if desc_m:
                if not description_line:
                    description_line = desc_m.group(1).strip()
                continue
            if _TECH_LABEL.match(clean_line) or _LABEL_LINE.match(clean_line):
                continue
            content.append(line)

        unwrapped = cls._unwrap(content)
        lines = [text for text, _ in unwrapped]
        if not description_line:
            non_bullets = [i for i, line in enumerate(lines) if not _BULLET.match(line)]
            if non_bullets:
                # The description is the first sentence of the first paragraph, completed when it
                # wraps onto the next line; the rest of that paragraph stays a contribution
                index = non_bullets[0]
                text, first_line_length = unwrapped[index]
                end = _SENTENCE_END.search(text, max(first_line_length - 1, 0))
                description_line = text[:end.end()] if end else text
                lines[index] = text[end.end():].strip() if end else ""
            elif lines:
                description_line = lines[0]
                lines[0] = ""

        if not duration_val:
            for line in body:
                dur_search = _DATE.search(line)
                if dur_search:
                    duration_val = dur_search.group(0).strip()
                    break

        contributions = []
        outcomes = []
        for line in lines:
            cleaned = _BULLET.sub("", line).strip()
            if len(cleaned) <= 10 or _URL_PATTERN.fullmatch(cleaned):
                continue
            contributions.append(_entity(cleaned, "project_bullets", "bullet-extraction"))
            if _OUTCOME_PATTERN.search(cleaned):
                outcomes.append(_entity(cleaned, "project_outcomes", "outcome-regex"))

        if description_line and _OUTCOME_PATTERN.search(description_line):
            outcomes.append(_entity(_BULLET.sub("", description_line).strip(), "project_outcomes", "outcome-regex"))

        tech_stack = cls._extract_tech_stack("\n".join(body)) or title_tech
        if title_tech:
            seen_t = {t.lower() for t in tech_stack}
            for t in title_tech:
                if t.lower() not in seen_t:
                    tech_stack.append(t)
                    seen_t.add(t.lower())
        lexicon_skills = [skill.name for skill in get_lexicon().find_skills("\n".join([title_line, *body]))]
        seen_t = {t.lower() for t in tech_stack}
        for sk in lexicon_skills:
            if sk.lower() not in seen_t:
                tech_stack.append(sk)
                seen_t.add(sk.lower())

        return SemanticProject(
            name=_entity(name, "project_title", "title-heuristic"),
            description=_entity(_BULLET.sub("", description_line).strip(), "project_summary", "first-body-line")
            if description_line else None,
            technologies=[_entity(t, "project_tech", "tech-regex") for t in tech_stack],
            contributions=contributions,
            outcomes=outcomes,
            projectUrl=_entity(project_url, "project_url", "url-regex") if project_url else None,
            duration=_entity(duration_val, "project_duration", "date-regex") if duration_val else None,
        )

    @staticmethod
    def _unwrap(lines: List[str]) -> List[Tuple[str, int]]:
        """
        Joins lines that continue the previous line's sentence (the previous line has no full
        stop and ends with a word such as "and" or a comma, or the line starts in lower case).
        Returns each joined line with the length of its first physical line.
        """
        joined: List[Tuple[str, int]] = []
        for line in lines:
            if joined and not _BULLET.match(line):
                previous, first_line_length = joined[-1]
                if not previous.rstrip().endswith((".", "!", "?")) and (line[0].islower() or _CONTINUES.search(previous)):
                    separator = "" if previous.endswith("-") and line[0].islower() else " "
                    joined[-1] = (previous + separator + line, first_line_length)
                    continue
            joined.append((line, len(line)))
        return joined

    @staticmethod
    def _split_title(title_line: str) -> Tuple[str, List[str]]:
        name, tech, _, _ = ProjectParser._split_title_details(title_line)
        return name, tech

    @staticmethod
    def _split_title_details(title_line: str) -> Tuple[str, List[str], Optional[str], Optional[str]]:
        """'Campus Marketplace | React, Node.js | Jan 2024' -> ('Campus Marketplace', ['React', 'Node.js'], url, duration)."""
        url_match = _URL_PATTERN.search(title_line)
        found_url = url_match.group(0).rstrip(".,;)") if url_match else None
        date_match = _DATE.search(title_line)
        found_duration = date_match.group(0).strip() if date_match else None

        parts = [p.strip() for p in _TITLE_SEPARATOR.split(title_line) if p.strip()]
        if not parts:
            return "", [], found_url, found_duration
        name_raw = _URL_PATTERN.sub("", parts[0])
        name = _DATE.sub("", name_raw).strip(" ()-–—,:") or parts[0]
        tech: List[str] = []
        for part in parts[1:]:
            remainder = _URL_PATTERN.sub("", _DATE.sub("", part)).strip(" ()-–—,")
            if not remainder or re.match(r"^(?:link|github|demo|live)\b", remainder, re.IGNORECASE):
                continue
            labelled = _TECH_LABEL.match(remainder)
            if labelled:
                remainder = labelled.group(1)
            items = [t.strip() for t in re.split(r",|/|\s+\+\s+", remainder) if t.strip()]
            # A tech list: comma separated, or names the lexicon knows
            if len(items) > 1 or get_lexicon().find_skills(remainder):
                tech.extend(items)
        return name, tech, found_url, found_duration

    @classmethod
    def _extract_tech_stack(cls, text: str) -> List[str]:
        # Lines like "Technologies: Python, React, MongoDB" or "Tech Stack: TypeScript, Docker"
        for line in text.splitlines():
            match = _TECH_LABEL.match(_BULLET.sub("", line).strip())
            if match:
                return [t.strip() for t in re.split(r",|\s+\|\s+", match.group(1)) if t.strip()]
        return []
