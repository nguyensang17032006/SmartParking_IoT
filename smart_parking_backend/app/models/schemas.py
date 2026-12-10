from pydantic import BaseModel


class ParsingDetail(BaseModel):
    valid: bool
    lip_ratio: float
    eye_ratio: float
    reason: str


class RegisterFaceResponse(BaseModel):
    accepted: bool
    user_id: str
    face_image_path: str
    confidence: float
    yaw: float | None = None
    parsing: ParsingDetail
    reason: str


class RecognizeFaceResponse(BaseModel):
    matched: bool
    user_id: str | None = None
    full_name: str | None = None
    similarity: float = 0.0
    reason: str | None = None