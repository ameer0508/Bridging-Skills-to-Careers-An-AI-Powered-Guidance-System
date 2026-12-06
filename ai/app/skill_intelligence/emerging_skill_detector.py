from typing import Set

class EmergingSkillDetector:
    """
    Identifies modern emerging technologies and modern AI/Cloud tech stacks.
    """

    EMERGING_REGISTRY: Set[str] = {
        "generative ai", "llms", "prompt engineering", "langchain", "rag",
        "vector databases", "pinecone", "chromadb", "mlops", "kubernetes",
        "rust", "webassembly", "edge ai", "model context protocol", "mcp",
        "agentic ai", "transformers", "autogen", "crewai"
    }

    @classmethod
    def is_emerging(cls, skill_name: str) -> bool:
        clean = skill_name.lower().strip()
        for tech in cls.EMERGING_REGISTRY:
            if tech in clean or clean in tech:
                return True
        return False

