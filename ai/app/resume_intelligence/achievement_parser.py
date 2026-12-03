"""
Rule-based parser for the Achievements / Awards / Honours / Accomplishments section.
No machine-learning model is used: each bullet (or each line, when there are no bullets) is one
achievement, and lines that wrap are joined to the achievement they continue.
"""
import re
from typing import List

from app.resume_intelligence.semantic_entities import SemanticExtractedEntity

_EXTRACTOR = "rule-based:achievement-parser-v1"
_BULLET = re.compile(r"^\s*(?:[•\-*‣▪●◦·–➢➤►✓✔]|\d{1,2}[.)])\s+")


class AchievementParser:
    @classmethod
    def parse_achievements_section(cls, text: str) -> List[SemanticExtractedEntity]:
        lines = [line.strip() for line in (text or "").splitlines()]
        has_bullets = any(_BULLET.match(line) for line in lines if line)

        items: List[str] = []
        starts_new = True
        for line in lines:
            if not line:
                starts_new = True
                continue
            is_bullet = bool(_BULLET.match(line))
            content = _BULLET.sub("", line).strip()
            if not content:
                continue
            if has_bullets:
                # A bullet starts an item; a plain line continues the item above it
                if is_bullet or not items or starts_new:
                    items.append(content)
                else:
                    items[-1] = f"{items[-1]} {content}"
            else:
                # Without bullets every line is an item, except a lower-case line that wraps
                if items and not starts_new and content[0].islower():
                    items[-1] = f"{items[-1]} {content}"
                else:
                    items.append(content)
            starts_new = False

        return [
            SemanticExtractedEntity(value=item, source="achievements_section", extractor=_EXTRACTOR,
                                    extraction_method="line-extraction")
            for item in items
        ]
