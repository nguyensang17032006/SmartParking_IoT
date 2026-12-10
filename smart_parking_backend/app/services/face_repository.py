import threading
from pathlib import Path

import chromadb

from app.core.config import settings


class FaceVectorStore:
    def __init__(self, persist_directory: Path | str):
        self._client = chromadb.PersistentClient(path=str(persist_directory))
        self._collection = self._client.get_or_create_collection(
            name="face_embeddings",
            metadata={"hnsw:space": "cosine"},
        )

    def upsert(
        self,
        *,
        user_id: str,
        embedding: list[float],
        full_name: str,
        lip_ratio: float,
        eye_ratio: float,
        face_image_path: str,
    ) -> None:
        self._collection.upsert(
            ids=[user_id],
            embeddings=[[float(value) for value in embedding]],
            metadatas=[
                {
                    "full_name": full_name,
                    "lip_ratio": float(lip_ratio),
                    "eye_ratio": float(eye_ratio),
                    "face_image_path": face_image_path,
                }
            ],
        )

    def find_best_match(
        self,
        query_embedding: list[float],
    ) -> tuple[str, str, float] | None:
        if self._collection.count() == 0:
            return None

        results = self._collection.query(
            query_embeddings=[[float(value) for value in query_embedding]],
            n_results=1,
            include=["distances", "metadatas"],
        )
        ids = results["ids"][0]
        if not ids:
            return None

        metadata = (results["metadatas"] or [[]])[0][0] or {}
        distance = (results["distances"] or [[]])[0][0]
        user_id = ids[0]
        full_name = str(metadata.get("full_name") or user_id)
        similarity = 1.0 - float(distance)
        return user_id, full_name, similarity


_store: FaceVectorStore | None = None
_store_lock = threading.Lock()


def _get_store() -> FaceVectorStore:
    global _store
    if _store is None:
        with _store_lock:
            if _store is None:
                _store = FaceVectorStore(settings.chroma_persist_directory)
    return _store


def upsert_user_embedding(
    *,
    user_id: str,
    embedding: list[float],
    full_name: str,
    lip_ratio: float,
    eye_ratio: float,
    face_image_path: str,
) -> None:
    _get_store().upsert(
        user_id=user_id,
        embedding=embedding,
        full_name=full_name,
        lip_ratio=lip_ratio,
        eye_ratio=eye_ratio,
        face_image_path=face_image_path,
    )


def find_best_matching_user(
    query_embedding: list[float],
) -> tuple[str, str, float] | None:
    return _get_store().find_best_match(query_embedding)
