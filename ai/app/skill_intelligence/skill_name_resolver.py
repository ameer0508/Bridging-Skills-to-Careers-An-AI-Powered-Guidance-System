import re
from app.resume_intelligence.skill_lexicon import get_lexicon
from typing import Dict, Optional, Tuple

class SkillNameResolver:
    """
    Rule-based: resolves a raw skill name to its canonical name by exact lookup in the shared
    skill lexicon, then in a fixed alias table (also after removing a version number). There is
    no fuzzy matching, similarity score, embedding or machine-learning model; an unknown name is
    returned as written with each word capitalised. (Formerly named SemanticSimilarity.)
    """

    ALIAS_MAP: Dict[str, str] = {
        "js": "JavaScript",
        "javascript": "JavaScript",
        "ts": "TypeScript",
        "typescript": "TypeScript",
        "node": "Node.js",
        "nodejs": "Node.js",
        "node.js": "Node.js",
        "react": "React",
        "reactjs": "React",
        "react.js": "React",
        "next": "Next.js",
        "nextjs": "Next.js",
        "next.js": "Next.js",
        "py": "Python",
        "python3": "Python",
        "tf": "TensorFlow",
        "tensorflow": "TensorFlow",
        "tensorflow 2": "TensorFlow",
        "tf2": "TensorFlow",
        "pytorch": "PyTorch",
        "aws": "Amazon Web Services (AWS)",
        "amazon web services": "Amazon Web Services (AWS)",
        "gcp": "Google Cloud Platform (GCP)",
        "google cloud": "Google Cloud Platform (GCP)",
        "k8s": "Kubernetes",
        "kubernetes": "Kubernetes",
        "postgres": "PostgreSQL",
        "postgresql": "PostgreSQL",
        "mongo": "MongoDB",
        "mongodb": "MongoDB",
        "docker": "Docker",
        "fastapi": "FastAPI",
        "express": "Express.js",
        "expressjs": "Express.js"
    }

    @classmethod
    def resolve_canonical_name(cls, raw_skill: str) -> Tuple[str, str]:
        """
        Resolves a raw skill string to its canonical name.
        Returns (canonical_name, method), where method says how the name was found. It is a rule
        lookup, so there is no similarity score or confidence to report.
        """
        if not raw_skill or not raw_skill.strip():
            return "", "empty input"

        clean = raw_skill.strip().lower()

        # 0. Shared lexicon (single source of truth for canonical names)
        known = get_lexicon().lookup(raw_skill)
        if known:
            return known.name, "shared skill lexicon"

        # 1. Exact Alias Lookup
        if clean in cls.ALIAS_MAP:
            return cls.ALIAS_MAP[clean], "alias table"

        # 2. Stripped Punctuation / Version Match
        clean_no_version = re.sub(r'\s+v?[0-9]+(?:\.[0-9]+)*$', '', clean).strip()
        if clean_no_version in cls.ALIAS_MAP:
            return cls.ALIAS_MAP[clean_no_version], "alias table after removing a version number"

        # 3. Capitalization Normalization Fallback
        words = raw_skill.strip().split()
        capitalized = " ".join([w.capitalize() if w.lower() not in ["and", "of", "in", "for", "on"] else w for w in words])
        return capitalized, "not recognised; kept as written"
