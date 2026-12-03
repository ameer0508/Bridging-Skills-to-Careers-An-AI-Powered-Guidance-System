from typing import List

class MemoryEmbeddingsEngine:
    """
    Placeholder, not an embedding model. embed_text returns 128 copies of one number derived
    from the sum of the text's character codes, so it carries no meaning and cannot support
    semantic search. Only MemoryVectorSearch refers to it, and nothing calls that.
    """

    @staticmethod
    def embed_text(text: str) -> List[float]:
        # Synthetic 128-dim vector embedding representation for fast retrieval
        val = sum(ord(c) for c in text) % 100 / 100.0
        return [val] * 128
