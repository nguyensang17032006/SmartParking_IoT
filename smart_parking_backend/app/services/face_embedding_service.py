
from app.core.config import settings
from app.services.face_quality_service import (
    check_face_parts_parsing,
    check_yaw_angle,
    extract_face_representations,
)
from app.services.face_repository import find_best_matching_user, upsert_user_embedding



def register_user_face(
    image_path: str,
    user_id: str,
    full_name: str,
    face_image_path: str,
    min_confidence: float | None = None,
    max_yaw_deg: float | None = None,
) -> dict:
    conf_thresh = settings.min_face_confidence if min_confidence is None else min_confidence
    yaw_thresh = settings.max_yaw_deg if max_yaw_deg is None else max_yaw_deg

    reps = extract_face_representations(image_path)
    if len(reps) != 1:
        raise ValueError(f"Phát hiện {len(reps)} khuôn mặt (chỉ cho phép 1)")

    item = reps[0]
    conf = float(item.get("face_confidence", 0.0))
    if conf < conf_thresh:
        raise ValueError(f"Ảnh chưa đủ rõ nét ({conf:.3f} < {conf_thresh})")

    area = item.get("facial_area") or {}
    yaw = check_yaw_angle(area)
    if yaw is not None and abs(yaw) > yaw_thresh:
        raise ValueError(f"Mặt bị nghiêng (yaw={yaw:.1f}°), vui lòng nhìn thẳng")

    parsing_res = check_face_parts_parsing(
        image_path=image_path,
        facial_area=area,
        min_lip_ratio=settings.min_lip_ratio,
        min_eye_ratio=settings.min_eye_ratio,
    )
    if not parsing_res.get("valid", False):
        raise ValueError(parsing_res.get("reason", "Không đạt kiểm tra vùng mặt"))

    embedding = item.get("embedding")
    if not embedding:
        raise ValueError("Lỗi trích xuất vector đặc trưng")

    upsert_user_embedding(
        user_id=user_id,
        embedding=embedding,
        full_name=full_name,
        lip_ratio=float(parsing_res["lip_ratio"]),
        eye_ratio=float(parsing_res["eye_ratio"]),
        face_image_path=face_image_path,
    )

    return {
        "accepted": True,
        "user_id": user_id,
        "face_image_path": face_image_path,
        "confidence": round(conf, 4),
        "yaw": round(yaw, 2) if yaw is not None else None,
        "parsing": parsing_res,
        "reason": "Đăng ký khuôn mặt thành công",
    }


def recognize_user_face(image_path: str, similarity_threshold: float | None = None) -> dict:
    thresh = settings.similarity_threshold if similarity_threshold is None else similarity_threshold
    try:
        reps = extract_face_representations(image_path)
    except Exception:
        return {
            "matched": False,
            "user_id": None,
            "full_name": None,
            "similarity": 0.0,
            "reason": "Không trích xuất được đặc trưng khuôn mặt. Kiểm tra log backend.",
        }

    if not reps:
        return {
            "matched": False,
            "user_id": None,
            "full_name": None,
            "similarity": 0.0,
            "reason": "Không phát hiện khuôn mặt trong ảnh.",
        }

    primary_face = max(
        reps,
        key=lambda r: (r.get("facial_area", {}).get("w", 0) * r.get("facial_area", {}).get("h", 0)),
    )
    query_emb = primary_face.get("embedding")
    if not query_emb:
        return {
            "matched": False,
            "user_id": None,
            "full_name": None,
            "similarity": 0.0,
            "reason": "Không tạo được vector khuôn mặt từ ảnh.",
        }

    row = find_best_matching_user(query_emb)
    if not row:
        return {
            "matched": False,
            "user_id": None,
            "full_name": None,
            "similarity": 0.0,
            "reason": "ChromaDB chưa có embedding đã đăng ký.",
        }

    uid, display_name, sim = row[0], row[1], round(float(row[2]), 4)
    matched = sim >= thresh

    return {
        "matched": matched,
        "user_id": uid if matched else None,
        "full_name": display_name if matched else None,
        "similarity": sim,
        "reason": None if matched else "Điểm tương đồng thấp hơn ngưỡng yêu cầu.",
    }