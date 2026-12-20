"""Secure profile-image uploads: content sniffing, size limit, Cloudinary (or local in dev)."""
import hashlib
import secrets
import time
from pathlib import Path

import httpx

from app.core.config import settings
from app.core.errors import AppError


def sniff_image(data: bytes) -> str | None:
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


def store_image(data: bytes, folder_name: str = "avatars") -> str:
    """Stores an image under a random name. The name never contains a user id: photos are shown to
    other members and must not let anyone link a file back to its owner."""
    if not data:
        raise AppError(422, "empty_file", "No file received.")
    if len(data) > settings.max_upload_bytes:
        raise AppError(413, "file_too_large", f"Image must be under {settings.max_upload_bytes // (1024 * 1024)} MB.")
    ext = sniff_image(data)  # never trust the client's content-type or filename
    if ext is None:
        raise AppError(422, "invalid_image", "Only JPEG, PNG or WebP images are allowed.")

    if settings.cloudinary_enabled:
        ts = str(int(time.time()))
        public_id = secrets.token_hex(12)
        to_sign = f"folder={settings.cloudinary_folder}/{folder_name}&public_id={public_id}&timestamp={ts}"
        signature = hashlib.sha1((to_sign + settings.cloudinary_api_secret).encode()).hexdigest()
        try:
            r = httpx.post(
                f"https://api.cloudinary.com/v1_1/{settings.cloudinary_cloud_name}/image/upload",
                data={"api_key": settings.cloudinary_api_key, "timestamp": ts, "signature": signature,
                      "folder": f"{settings.cloudinary_folder}/{folder_name}", "public_id": public_id},
                files={"file": (f"photo.{ext}", data)}, timeout=20,
            )
            r.raise_for_status()
            return r.json()["secure_url"]
        except (httpx.HTTPError, KeyError, ValueError):
            raise AppError(502, "upload_failed", "Could not upload the image. Please try again.")

    if settings.is_production:
        raise AppError(503, "uploads_unavailable", "Image uploads are not configured.")
    folder = Path(settings.upload_dir) / folder_name
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{secrets.token_hex(12)}.{ext}"
    (folder / name).write_bytes(data)
    return f"/uploads/{folder_name}/{name}"


def store_avatar(data: bytes, user_id: int = 0) -> str:
    return store_image(data, "avatars")
