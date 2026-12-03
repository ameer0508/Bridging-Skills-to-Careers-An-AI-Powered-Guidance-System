import re
from typing import List
from app.resume_intelligence.semantic_entities import SemanticProject, SemanticExtractedEntity
from app.resume_intelligence.skill_lexicon import get_lexicon

class ProjectParser:
    """
    Parses Projects section text into structured SemanticProject objects.
    """

    @classmethod
    def parse_projects_section(cls, text: str) -> List[SemanticProject]:
        if not text.strip():
            return []

        projects: List[SemanticProject] = []
        blocks = [b.strip() for b in re.split(r'\n\s*\n', text) if b.strip()]

        for block in blocks:
            lines = [l.strip() for l in block.splitlines() if l.strip()]
            if not lines:
                continue

            name = lines[0].strip('•-*\t ')
            description = lines[1] if len(lines) > 1 else name
            tech_stack = cls._extract_tech_stack(block)
            contributions = [
                SemanticExtractedEntity(
                    value=l.strip('•-*\t '),
                    source="project_bullets",
                    extractor="rule-based:project-parser-v1",
                    extraction_method="bullet-extraction"
                )
                for l in lines[2:] if len(l) > 10
            ]

            projects.append(SemanticProject(
                name=SemanticExtractedEntity(
                    value=name,
                    source="project_title",
                    extractor="rule-based:project-parser-v1",
                    extraction_method="title-heuristic"
                ),
                description=SemanticExtractedEntity(
                    value=description,
                    source="project_summary",
                    extractor="rule-based:project-parser-v1",
                    extraction_method="text-summary"
                ),
                technologies=[
                    SemanticExtractedEntity(
                        value=t,
                        source="project_tech",
                        extractor="rule-based:project-parser-v1",
                        extraction_method="tech-regex"
                    ) for t in tech_stack
                ],
                contributions=contributions
            ))

        return projects

    @classmethod
    def _extract_tech_stack(cls, text: str) -> List[str]:
        # Match lines like "Technologies: Python, React, MongoDB" or "Tech Stack: TypeScript, Docker"
        match = re.search(r'(?:Technologies|Tech Stack|Built with|Tools used)[:\s]*(.+)', text, re.IGNORECASE)
        if match:
            return [t.strip() for t in match.group(1).split(',') if t.strip()]
        # No explicit "Technologies:" line: use the known skills named in the project text
        return [skill.name for skill in get_lexicon().find_skills(text)]
