import numpy as np
from deepface import DeepFace
from PIL import Image

_FP_MODEL_ID = "jonathandinu/face-parsing"
_fp_processor = None
_fp_model = None


def preload_face_parsing_model():
    """Tải trước model Face Parsing lúc startup để tránh trễ ở request đầu tiên."""
    global _fp_processor, _fp_model
    import torch
    from transformers import SegformerForSemanticSegmentation, SegformerImageProcessor

    if _fp_processor is None:
        _fp_processor = SegformerImageProcessor.from_pretrained(_FP_MODEL_ID)
    if _fp_model is None:
        _fp_model = SegformerForSemanticSegmentation.from_pretrained(_FP_MODEL_ID)
        _fp_model.eval()
    return _fp_processor, _fp_model, torch


def check_yaw_angle(facial_area: dict | None) -> float | None:
    if not facial_area:
        return None
    left_eye = facial_area.get("left_eye")
    right_eye = facial_area.get("right_eye")
    nose = facial_area.get("nose")
    if not all(pt is not None for pt in [left_eye, right_eye, nose]):
        return None

    eye_center_x = (left_eye[0] + right_eye[0]) / 2.0
    eye_dist = max(float(np.hypot(right_eye[0] - left_eye[0], right_eye[1] - left_eye[1])), 1.0)
    return float(((nose[0] - eye_center_x) / eye_dist) * 45.0)


def check_face_parts_parsing(
    image_path: str,
    facial_area: dict,
    min_lip_ratio: float = 0.006,
    min_eye_ratio: float = 0.004,
) -> dict:
    try:
        processor, model, torch = preload_face_parsing_model()
        import torch.nn.functional as F

        img = Image.open(image_path).convert("RGB")
        x = max(0, int(facial_area.get("x", 0)))
        y = max(0, int(facial_area.get("y", 0)))
        w = max(1, int(facial_area.get("w", img.width)))
        h = max(1, int(facial_area.get("h", img.height)))

        face_crop = img.crop((x, y, min(img.width, x + w), min(img.height, y + h))).convert("RGB")

        inputs = processor(images=face_crop, return_tensors="pt")
        with torch.no_grad():
            logits = model(**inputs).logits
        upsampled = F.interpolate(
            logits,
            size=face_crop.size[::-1],
            mode="bilinear",
            align_corners=False,
        )
        seg = upsampled.argmax(dim=1)[0].cpu().numpy()
    except Exception as exc:
        return {
            "valid": False,
            "lip_ratio": 0.0,
            "eye_ratio": 0.0,
            "reason": f"Lỗi chạy Face Parsing: {exc}",
        }

    total_pixels = float(seg.size)
    lip_ratio = float(np.isin(seg, [11, 12, 13]).sum()) / total_pixels
    eye_ratio = float(np.isin(seg, [4, 5]).sum()) / total_pixels

    if lip_ratio < min_lip_ratio:
        return {
            "valid": False,
            "lip_ratio": round(lip_ratio, 4),
            "eye_ratio": round(eye_ratio, 4),
            "reason": f"Không thấy rõ vùng môi/miệng (lip_ratio={lip_ratio:.4f} < {min_lip_ratio}), nghi ngờ đeo khẩu trang",
        }

    if eye_ratio < min_eye_ratio:
        return {
            "valid": False,
            "lip_ratio": round(lip_ratio, 4),
            "eye_ratio": round(eye_ratio, 4),
            "reason": f"Vùng mắt bị che khuất (eye_ratio={eye_ratio:.4f} < {min_eye_ratio}), vui lòng tháo kính râm",
        }

    return {
        "valid": True,
        "lip_ratio": round(lip_ratio, 4),
        "eye_ratio": round(eye_ratio, 4),
        "reason": "Đủ mắt và môi rõ ràng",
    }


def extract_face_representations(image_path: str) -> list[dict]:
    return DeepFace.represent(
        img_path=image_path,
        model_name="ArcFace",
        detector_backend="retinaface",
        enforce_detection=True,
        align=True,
    )