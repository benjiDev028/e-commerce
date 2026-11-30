"""Détection du type réel d'une image par ses octets magiques.

Ni le Content-Type ni le nom de fichier envoyés par le client ne sont fiables :
un `.html` déclaré `image/png` serait servi en text/html par /uploads (XSS
stockée). L'extension enregistrée est donc toujours déduite du contenu.
"""

EXT_BY_CONTENT_TYPE = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}


def detect_image_ext(content: bytes) -> str | None:
    """Retourne "jpg" | "png" | "webp" | "avif" selon la signature, None sinon."""
    if content.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return "webp"
    # AVIF : boîte ISO-BMFF « ftyp » avec la marque avif (image) ou avis (séquence)
    if len(content) >= 12 and content[4:8] == b"ftyp" and content[8:12] in (b"avif", b"avis"):
        return "avif"
    return None
