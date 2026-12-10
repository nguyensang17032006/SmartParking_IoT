import os
import shutil
import tempfile
from contextlib import contextmanager
from typing import Iterator

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from app.models.schemas import RecognizeFaceResponse, RegisterFaceResponse
from app.services.face_embedding_service import recognize_user_face, register_user_face

router = APIRouter(prefix="/api/face", tags=["Face"])


@contextmanager
def _temporary_image(upload: UploadFile) -> Iterator[str]:
    suffix = os.path.splitext(upload.filename or "frame.jpg")[1] or ".jpg"
    temp_file = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
    tmp_path = temp_file.name
    try:
        with temp_file:
            shutil.copyfileobj(upload.file, temp_file)
        yield tmp_path
    finally:
        os.remove(tmp_path)


@router.post("/register", response_model=RegisterFaceResponse)
def api_register_face(
    user_id: str = Form(...),
    full_name: str = Form(""),
    face_image_path: str = Form(...),
    file: UploadFile = File(...),
    min_confidence: float | None = Form(None),
    max_yaw_deg: float | None = Form(None),
):
    path_parts = face_image_path.split("/")
    if len(path_parts) != 2 or path_parts[0] != user_id or not path_parts[1]:
        raise HTTPException(status_code=400, detail="Đường dẫn ảnh khuôn mặt không hợp lệ")

    with _temporary_image(file) as tmp_path:
        try:
            return register_user_face(
                image_path=tmp_path,
                user_id=user_id,
                full_name=full_name.strip() or user_id,
                face_image_path=face_image_path,
                min_confidence=min_confidence,
                max_yaw_deg=max_yaw_deg,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Lỗi hệ thống khi đăng ký khuôn mặt: {exc}") from exc


@router.post("/recognize", response_model=RecognizeFaceResponse)
def api_recognize_face(
    file: UploadFile = File(...),
    similarity_threshold: float | None = Form(None),
):
    with _temporary_image(file) as tmp_path:
        return recognize_user_face(
            image_path=tmp_path,
            similarity_threshold=similarity_threshold,
        )