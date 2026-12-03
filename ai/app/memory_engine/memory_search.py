from typing import List, Dict, Any
from app.memory_engine.memory_embeddings import MemoryEmbeddingsEngine

class MemoryVectorSearch:
    """
    Placeholder: search_memories returns one fixed, made-up result (including its
    similarity_score) whatever the query; no vector search is performed. memory_manager.py
    imports this class but never calls it. Do not wire it to an endpoint as is.
    """

    @staticmethod
    def search_memories(query: str, top_k: int = 5) -> List[Dict[str, Any]]:
        vec = MemoryEmbeddingsEngine.embed_text(query)
        return [
            {
                "memory_id": "mem_vec_01",
                "content": f"Vector indexing benchmarking preference matching query: '{query}'",
                "similarity_score": 0.985,
                "dimension": len(vec)
            }
        ]
