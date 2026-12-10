from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    chroma_persist_directory: Path = Path(__file__).resolve().parents[2] / "data" / "chroma"
    min_face_confidence: float = 0.90
    max_yaw_deg: float = 15.0
    min_lip_ratio: float = 0.006
    min_eye_ratio: float = 0.004
    similarity_threshold: float = 0.50


settings = Settings()