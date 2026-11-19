#!/usr/bin/env python3
"""Génère docker-compose.qa.yml (environnement de test) à partir de docker-compose.prod.yml.

À relancer après chaque modification de la prod :  python3 scripts/gen_qa_compose.py

Différences voulues avec la prod :
  - images « :qa » (construites depuis la branche release) au lieu de « :latest »
  - conteneurs « multi_qa_* » ; leurs anciens noms (multi_catalog_api…) restent
    joignables comme alias sur le réseau QA, donc les fichiers .env gardent les
    mêmes adresses internes et ne voient jamais la prod
  - ports +100 (site 9105, API 9100-9106), bases, volumes et réseau séparés
  - 1 processus par service, SEO désactivé, e-mails redirigés, SMS journalisés
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE, PAYMENT = "https://qa.zariha.com", "https://qa.zariha.com/api/payment"

src = (ROOT / "docker-compose.prod.yml").read_text()
out = src

# Images construites depuis la branche release
out = re.sub(r"(image: ghcr\.io/benjidev028/multi-[a-z]+):latest", r"\1:qa", out)

# Ports publics : +100 (9000 → 9100…), ports locaux d'administration aussi
out = re.sub(r'- "(9\d{3}):(\d+)"', lambda m: f'- "{int(m.group(1)) + 100}:{m.group(2)}"', out)
out = re.sub(r'- "127\.0\.0\.1:(\d+):(\d+)"', lambda m: f'- "127.0.0.1:{int(m.group(1)) + 10}:{m.group(2)}"', out)

# Conteneurs renommés, ancien nom gardé comme alias sur le réseau QA
def rename(block: str) -> str:
    m = re.search(r"\n    container_name: (multi_[a-z_]+)\n", block)
    if not m:
        return block
    old = m.group(1)
    block = block.replace(f"container_name: {old}", f"container_name: {old.replace('multi_', 'multi_qa_', 1)}")
    return re.sub(r"\n    networks:\n      - multi_network\n",
                  f"\n    networks:\n      multi_network:\n        aliases:\n          - {old}\n", block)

head, services_and_rest = out.split("\nservices:\n", 1)
services, rest = re.split(r"\n(?=volumes:\n)", services_and_rest, maxsplit=1)
blocks = re.split(r"\n(?=  [a-z_]+:\n)", services)
out = head + "\nservices:\n" + "\n".join(rename(b) for b in blocks) + "\n" + rest

# Adresses publiques du QA
out = out.replace("PUBLIC_SITE_URL: ${PUBLIC_SITE_URL:-http://217.77.6.90:9005}", f"PUBLIC_SITE_URL: {SITE}")
out = out.replace("SITE_URL: http://217.77.6.90:9005", f"SITE_URL: {SITE}")
out = out.replace("PAYMENT_LINK_BASE_URL: http://217.77.6.90:9006", f"PAYMENT_LINK_BASE_URL: {PAYMENT}")
out = out.replace(
    """ALLOWED_ORIGINS: '["https://zariha.com","https://www.zariha.com","http://217.77.6.90:9005"]'""",
    """ALLOWED_ORIGINS: '["https://qa.zariha.com","http://217.77.6.90:9105"]'""",
)

# Réglages propres au test, ajoutés en tête de chaque bloc « environment » des API
QA_ENV = {
    "catalog_api": ['UVICORN_WORKERS: "1"', 'SEO_INDEXABLE: "false"'],
    # E-mails envoyés aux vrais destinataires (plus de renvoi vers l'admin, 2026-11-16)
    "multi_notification": ["SMS_PROVIDER: log"],
}
for svc in ("user_api", "tenant_api", "cart_api", "order_api", "payment_api"):
    QA_ENV[svc] = ['UVICORN_WORKERS: "1"']
for svc, lines in QA_ENV.items():
    pattern = rf"(\n  {svc}:\n(?:    .*\n|\n)*?    environment:\n)"
    extra = "".join(f"      {line}\n" for line in ["# QA"] + lines)
    out, n = re.subn(pattern, lambda m: m.group(1) + extra, out, count=1)
    assert n == 1, f"bloc environment introuvable pour {svc}"

banner = ("# ⚠️ FICHIER GÉNÉRÉ par scripts/gen_qa_compose.py depuis docker-compose.prod.yml — ne pas modifier à la main.\n"
          "# Environnement de test (QA) : https://qa.zariha.com (aussi http://217.77.6.90:9105) — dossier serveur /opt/e-commerce-qa\n"
          "name: multi-qa\n\n")
(ROOT / "docker-compose.qa.yml").write_text(banner + out.lstrip())
print("docker-compose.qa.yml généré")
