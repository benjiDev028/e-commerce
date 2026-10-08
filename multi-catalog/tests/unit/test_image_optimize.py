"""Photos produit : redimensionnées, en WebP, orientées, sans métadonnées GPS."""
import io

import pytest
from fastapi import HTTPException
from PIL import Image

from app.core.storage import local
from app.core.storage.local import optimize_image, thumbnail_url


def _jpeg(w, h, exif=None):
    buf = io.BytesIO()
    Image.new("RGB", (w, h), (200, 80, 40)).save(buf, "JPEG", exif=exif or b"")
    return buf.getvalue()


def _size(data):
    with Image.open(io.BytesIO(data)) as im:
        return im.format, im.size, im.getexif()


def test_big_photo_resized_to_webp():
    main, thumb = optimize_image(_jpeg(4000, 3000))
    assert _size(main)[:2] == ("WEBP", (1600, 1200))
    assert _size(thumb)[:2] == ("WEBP", (400, 300))


def test_small_photo_never_enlarged():
    main, thumb = optimize_image(_jpeg(300, 200))
    assert _size(main)[1] == (300, 200) and _size(thumb)[1] == (300, 200)


def test_orientation_applied_and_metadata_removed():
    exif = Image.Exif()
    exif[0x0112] = 6                                  # photo tenue de côté
    exif[0x8825] = {2: (48.0, 51.0, 24.0)}            # position GPS
    main, _ = optimize_image(_jpeg(400, 200, exif=exif.tobytes()))
    fmt, size, meta = _size(main)
    assert size == (200, 400)                         # remise droite
    assert len(meta) == 0                             # plus de GPS ni d'EXIF


def test_transparency_kept():
    buf = io.BytesIO()
    Image.new("RGBA", (100, 100), (0, 0, 0, 0)).save(buf, "PNG")
    main, _ = optimize_image(buf.getvalue())
    with Image.open(io.BytesIO(main)) as im:
        assert im.mode == "RGBA"


def test_unreadable_or_huge_image_rejected(monkeypatch):
    with pytest.raises(HTTPException):
        optimize_image(b"\xff\xd8\xff" + b"pas une image")
    monkeypatch.setattr(local, "_MAX_PIXELS", 1000)
    with pytest.raises(HTTPException):
        optimize_image(_jpeg(100, 100))


@pytest.mark.parametrize("url, thumb", [
    ("/uploads/products/p/a.webp", "/uploads/products/p/a-400.webp"),
    ("/uploads/products/p/a.JPG", "/uploads/products/p/a-400.webp"),
    ("/uploads/products/p/a.png", "/uploads/products/p/a-400.webp"),
])
def test_thumbnail_url(url, thumb):
    assert thumbnail_url(url) == thumb
