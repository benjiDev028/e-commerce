"""Images d'aperçu des liens partagés : JPEG 1200×630, chemins contrôlés, cache disque."""
import io

import pytest
from PIL import Image

from app.services import og_image as og


def _webp(size=(800, 1000), color=(200, 30, 30)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, "WEBP")
    return buf.getvalue()


def test_render_card_is_jpeg_1200x630_with_whole_photo():
    jpeg = og.render_card(_webp())
    with Image.open(io.BytesIO(jpeg)) as img:
        assert img.format == "JPEG" and img.size == (1200, 630)
        assert img.getpixel((600, 315))[0] > 150      # photo (rouge) au centre, non rognée


@pytest.mark.asyncio
async def test_product_preview_generated_then_cached(tmp_path, monkeypatch):
    monkeypatch.setattr(og.settings, "UPLOAD_DIR", str(tmp_path))
    (tmp_path / "products" / "p1").mkdir(parents=True)
    (tmp_path / "products" / "p1" / "photo.webp").write_bytes(_webp())

    first = await og.og_image("uploads/products/p1/photo.jpg")
    assert first[:3] == b"\xff\xd8\xff"                 # JPEG
    (tmp_path / "products" / "p1" / "photo.webp").unlink()
    assert await og.og_image("uploads/products/p1/photo.jpg") == first   # servi depuis le cache


@pytest.mark.asyncio
@pytest.mark.parametrize("path", [
    "uploads/products/../../etc/passwd.jpg", "uploads/products/p1/photo.webp", "uploads/private/x.jpg",
    "etc/passwd.jpg", "uploads/products/p1/missing.jpg",
])
async def test_invalid_or_missing_paths_are_404(tmp_path, monkeypatch, path):
    monkeypatch.setattr(og.settings, "UPLOAD_DIR", str(tmp_path))
    with pytest.raises(og.OgImageNotFound):
        await og.og_image(path)
