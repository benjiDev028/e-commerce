"""Régression XSS stockée : l'extension d'un upload vient du contenu, pas du client."""
import io

import pytest
from fastapi import HTTPException, UploadFile
from starlette.datastructures import Headers

from app.core.storage import local
from app.core.storage.image_type import detect_image_ext

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
JPG = b"\xff\xd8\xff\xe0" + b"\x00" * 32
WEBP = b"RIFF\x00\x00\x00\x00WEBPVP8 " + b"\x00" * 32
AVIF = b"\x00\x00\x00\x1cftypavif" + b"\x00" * 32
HTML = b"<html><script>alert(document.cookie)</script></html>"
SVG = b'<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'


@pytest.mark.parametrize("content,ext", [(PNG, "png"), (JPG, "jpg"), (WEBP, "webp"), (AVIF, "avif")])
def test_detect_real_images(content, ext):
    assert detect_image_ext(content) == ext


@pytest.mark.parametrize("content", [HTML, SVG, b"", b"RIFF\x00\x00\x00\x00AVI ", b"\x00\x00\x00\x1cftypmp42"])
def test_detect_rejects_non_images(content):
    assert detect_image_ext(content) is None


def _upload(content: bytes, filename: str, content_type: str) -> UploadFile:
    return UploadFile(
        file=io.BytesIO(content),
        filename=filename,
        headers=Headers({"content-type": content_type}),
    )


def _save(file, tmp_path, monkeypatch):
    monkeypatch.setattr(local.settings, "UPLOAD_DIR", str(tmp_path), raising=False)
    if "tenant_id" in local.save_upload.__code__.co_varnames:
        return local.save_upload(file, 1, "logo")
    return local.save_upload(file, "prod-1")


@pytest.mark.asyncio
async def test_html_disguised_as_png_rejected(tmp_path, monkeypatch):
    with pytest.raises(HTTPException) as exc:
        await _save(_upload(HTML, "evil.html", "image/png"), tmp_path, monkeypatch)
    assert exc.value.status_code == 400
    assert not any(p.is_file() for p in tmp_path.rglob("*"))


@pytest.mark.asyncio
async def test_extension_taken_from_content_not_filename(tmp_path, monkeypatch):
    # Une vraie image, réencodée : le nom « evil.html » ne compte jamais
    import io
    from PIL import Image
    buf = io.BytesIO()
    Image.new("RGB", (10, 10)).save(buf, "PNG")
    url = await _save(_upload(buf.getvalue(), "evil.html", "image/png"), tmp_path, monkeypatch)
    assert url.endswith(".webp")
    assert sorted(p.name.endswith("-400.webp") for p in tmp_path.rglob("*") if p.is_file()) == [False, True]


@pytest.mark.asyncio
async def test_avif_accepted_and_converted_to_webp(tmp_path, monkeypatch):
    import io
    from PIL import Image
    buf = io.BytesIO()
    Image.new("RGB", (10, 10), "red").save(buf, "AVIF")
    url = await _save(_upload(buf.getvalue(), "photo.avif", "image/avif"), tmp_path, monkeypatch)
    assert url.endswith(".webp")
