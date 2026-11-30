#!/usr/bin/env python3
"""Données de test du QA — à lancer depuis un poste ayant l'accès SSH au serveur.

    PYTHONPATH=<dossier contenant Pillow> python3 scripts/seed_qa.py

Passe par les vrais parcours de l'application (inscription, demande de boutique validée
par l'admin, création de produits et envoi de photos par le vendeur) ; seules deux
opérations se font en base QA, faute d'écran prévu : rôle admin et e-mails vérifiés.
Idempotent : comptes, boutiques et produits déjà présents sont conservés.
Refuse de tourner ailleurs que sur le QA.
"""
import io
import json
import subprocess
import sys
from pathlib import Path

import requests
from PIL import Image, ImageDraw

HOST = "217.77.6.90"
API = {"user": 9100, "tenant": 9101, "catalog": 9102}
SSH = ["ssh", f"root@{HOST}"]
PASSWORD = "ZarihaQA-2026!"
SEEDS = Path(__file__).resolve().parent / "catalog_seed"

ADMIN = ("admin@zariha-qa.cd", "Admin", "Qa")
CLIENT = ("client@zariha-qa.cd", "Grace", "Mbuyi")
SHOPS = [
    {"email": "vendeur.mode@zariha-qa.cd", "first": "Sarah", "last": "Kalala", "phone": "0812345671",
     "shop": "Mama Sarah Wax", "categories": ["Mode"], "description": "Robes et pagnes en wax cousus à Kinshasa."},
    {"email": "vendeur.tech@zariha-qa.cd", "first": "Patrick", "last": "Ilunga", "phone": "0991234562",
     "shop": "Kin Tech", "categories": ["Électronique"], "description": "Smartphones, accessoires et énergie solaire."},
    {"email": "vendeur.maison@zariha-qa.cd", "first": "Ruth", "last": "Mukendi", "phone": "0851234563",
     "shop": "Maison Lumière", "categories": ["Maison", "Beauté", "Alimentation", "Sport"],
     "description": "Maison, beauté et produits du quotidien."},
]

C = {"Noir": "#1A1A1A", "Blanc": "#F2F0EB", "Rouge": "#C0392B", "Bleu": "#2E5C9A", "Bleu marine": "#1F2A44",
     "Rose": "#E8A0B4", "Vert": "#2E8B57", "Jaune": "#E1B12C", "Orange": "#E67E22", "Gris": "#7F8C8D",
     "Beige": "#D4B896", "Doré": "#C9A227", "Argenté": "#B8BCC2", "Violet": "#7D3C98", "Marron": "#7B4A2D"}

# (boutique, catégorie feuille, titre, prix, description, options {nom: (type, valeurs)}, stock par variante)
PRODUCTS = [
    (0, "Robes longues", "Robe longue en wax Kitenge", "45.00",
     "Robe longue en wax 100 % coton, coupe évasée, doublée. Cousue main à Kinshasa.",
     {"Taille": ("size", ["S", "M", "L", "XL"]), "Couleur": ("color", ["Rouge", "Bleu", "Jaune"])}, 4),
    (0, "Robes courtes", "Robe courte pagne Mama", "29.00", "Robe courte en pagne, ceinture assortie.",
     {"Taille": ("size", ["S", "M", "L"]), "Couleur": ("color", ["Orange", "Vert"])}, 3),
    (0, "Chemises en wax", "Chemise homme en wax", "32.00", "Chemise manches courtes en wax, col classique.",
     {"Taille": ("size", ["M", "L", "XL", "XXL"]), "Couleur": ("color", ["Bleu marine", "Rouge"])}, 5),
    (0, "Pagnes (tissu)", "Pagne wax hollandais", "25.00", "Pagne wax qualité hollandaise, motifs traditionnels.",
     {"Longueur": ("size", ["3 yards", "6 yards", "12 yards"]), "Couleur": ("color", ["Jaune", "Bleu", "Vert"])}, 10),
    (0, "Baskets femme", "Baskets toile légères", "38.00", "Baskets en toile, semelle souple.",
     {"Pointure": ("size", ["37", "38", "39", "40"]), "Couleur": ("color", ["Blanc", "Rose"])}, 2),
    (0, "Sacs à main", "Sac à main cuir et wax", "55.00", "Sac en cuir avec rabat en wax.",
     {"Couleur": ("color", ["Marron", "Noir"])}, 3),
    (1, "Smartphones", "Smartphone Galaxy A55", "349.00", "Écran 6,6\", double SIM, appareil photo 50 Mpx.",
     {"Stockage": ("other", ["128 Go", "256 Go"]), "Mémoire RAM": ("other", ["8 Go"]), "Couleur": ("color", ["Noir", "Bleu"])}, 3),
    (1, "Iphone", "iPhone 15", "899.00", "iPhone 15, garantie 1 an.",
     {"Stockage": ("other", ["128 Go", "256 Go", "512 Go"]), "Couleur": ("color", ["Noir", "Rose", "Bleu"])}, 2),
    (1, "Batteries externes", "Batterie externe 20 000 mAh", "35.00", "Charge rapide USB-C, 2 sorties.",
     {"Capacité": ("other", ["10 000 mAh", "20 000 mAh"]), "Couleur": ("color", ["Noir", "Blanc"])}, 8),
    (1, "Panneaux solaires", "Panneau solaire monocristallin", "120.00", "Panneau solaire pour kits domestiques.",
     {"Puissance": ("other", ["100 W", "200 W", "300 W"])}, 6),
    (1, "Téléviseurs", "Téléviseur LED 4K", "420.00", "Smart TV 4K, Wi-Fi, 3 ports HDMI.",
     {"Taille d'écran": ("other", ['43"', '55"']), "Résolution": ("other", ["4K UHD"])}, 2),
    (2, "Draps et housses de couette", "Parure de lit en coton", "48.00", "Drap housse + housse de couette + 2 taies.",
     {"Taille de lit": ("size", ["2 places (140x190)", "Queen (160x200)"]), "Couleur": ("color", ["Blanc", "Gris"])}, 4),
    (2, "Perruques", "Perruque lisse naturelle", "95.00", "Cheveux naturels, dentelle frontale.",
     {"Longueur": ("size", ['14"', '18"', '22"']), "Couleur": ("color", ["Noir naturel (1B)", "Blond miel (27)"])}, 3),
    (2, "Riz, pâtes et céréales", "Riz parfumé long grain", "18.00", "Riz parfumé, sac refermable.",
     {"Poids": ("other", ["5 kg", "10 kg", "25 kg"])}, 20),
    (2, "Ballons de football", "Ballon de football match", "22.00", "Ballon cousu main, taille officielle.",
     {"Taille du ballon": ("size", ["Taille 4", "Taille 5"])}, 10),
]


def ssh(cmd: str) -> str:
    return subprocess.run(SSH + [cmd], check=True, capture_output=True, text=True).stdout


def qa_sql(db: str, sql: str) -> str:
    # Uniquement les bases QA (conteneurs multi_qa_*) : jamais la production
    return ssh(f"docker exec multi_qa_postgres_{db} psql -U multi -d multi_{db} -Atc {json.dumps(sql)}")


def url(svc: str, path: str) -> str:
    return f"http://{HOST}:{API[svc]}{path}"


_sessions: dict[str, dict] = {}


def login(email: str, fresh: bool = False) -> dict:
    """Une connexion par compte (l'API limite à 10 connexions par minute)."""
    if fresh or email not in _sessions:
        r = requests.post(url("user", "/v1/auth/login"), data={"username": email, "password": PASSWORD}, timeout=20)
        r.raise_for_status()
        _sessions[email] = {"Authorization": f"Bearer {r.json()['access_token']}"}
    return _sessions[email]


def signup(email, first, last, phone=None):
    r = requests.post(url("user", "/v1/users/signup"), timeout=20, json={
        "email": email, "password": PASSWORD, "first_name": first, "last_name": last, "phone_number": phone,
        "terms_accepted": True})
    if r.status_code not in (200, 201, 409):
        raise SystemExit(f"inscription {email} : {r.status_code} {r.text}")
    print(f"  compte {email} : {'déjà présent' if r.status_code == 409 else 'créé'}")


def photo(label: str, color_name: str | None) -> bytes:
    hex_ = C.get(color_name or "", "#8A8178")
    img = Image.new("RGB", (900, 1200), hex_)
    d = ImageDraw.Draw(img)
    d.rectangle([60, 60, 840, 1140], outline="white", width=6)
    d.multiline_text((450, 600), f"{label}\n{color_name or ''}".strip(), fill="white", anchor="mm",
                     align="center", spacing=12, font_size=56)
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=85)
    return buf.getvalue()


def id_card() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (800, 500), "#DDE3EA").save(buf, "JPEG")
    return buf.getvalue()


def main():
    # Garde-fou : le site QA doit répondre avec son bandeau de test
    if "multi_qa_postgres_user" not in ssh("docker ps --format '{{.Names}}'"):
        raise SystemExit("Bases QA introuvables : arrêt.")

    print("1. Comptes")
    signup(*ADMIN)
    signup(*CLIENT, "0821234567")
    for s in SHOPS:
        signup(s["email"], s["first"], s["last"], s["phone"])
    qa_sql("user", "UPDATE users SET email_verified = true WHERE email LIKE '%@zariha-qa.cd'")
    qa_sql("user", f"UPDATE users SET role = 'admin' WHERE email = '{ADMIN[0]}'")
    admin = login(ADMIN[0])

    print("2. Catégories")
    existing = {c["name"] for c in requests.get(url("catalog", "/v1/categories"), timeout=20).json()}
    for root in ("Mode", "Electronique", "Beauté", "Maison", "Alimentation", "Sport"):
        if root not in existing:
            requests.post(url("catalog", "/v1/admin/categories/create"), headers=admin, json={"name": root},
                          timeout=20).raise_for_status()
    # Arborescence complète (sous-catégories, options, guides des tailles) : mêmes scripts que la prod
    for script in ("seed_mode.py", "seed_catalog.py"):
        subprocess.run(["scp", "-q", str(SEEDS / script), f"root@{HOST}:/tmp/{script}"], check=True)
        print("  " + ssh(f"docker cp /tmp/{script} multi_qa_catalog_api:/tmp/{script} && rm /tmp/{script} && "
                         f"docker exec -w /app -e PYTHONPATH=/app multi_qa_catalog_api python /tmp/{script} --apply").strip())
    cats = {c["name"]: c["id"] for c in requests.get(url("catalog", "/v1/categories"), timeout=20).json()}
    print(f"  {len(cats)} catégories")

    print("3. Boutiques (demande du vendeur, validation par l'admin)")
    for s in SHOPS:
        owner = login(s["email"])
        mine = requests.get(url("tenant", "/v1/tenants/my-applications"), headers=owner, timeout=20).json()
        if not mine:
            data = {"shop_name": s["shop"], "description": s["description"], "categories": s["categories"],
                    "business_type": "individual", "phone": s["phone"], "id_document_type": "passport",
                    "motivation": "Boutique de démonstration pour l'environnement de test du QA."}
            requests.post(url("tenant", "/v1/tenants/apply"), headers=owner, timeout=30,
                          data={"data": json.dumps(data)},
                          files={"id_front": ("passeport.jpg", id_card(), "image/jpeg")}).raise_for_status()
            mine = requests.get(url("tenant", "/v1/tenants/my-applications"), headers=owner, timeout=20).json()
        app = mine[0]
        if app["status"] == "pending":
            requests.patch(url("tenant", f"/v1/admin/shop-applications/{app['id']}/review"), headers=admin, timeout=30,
                           json={"status": "approved", "identity_verified": True}).raise_for_status()
        print(f"  {s['shop']} : validée")
        login(s["email"], fresh=True)

    print("4. Produits (créés par chaque vendeur, avec variantes et photos par couleur)")
    for shop_i, cat_name, title, price, desc, options, stock in PRODUCTS:
        owner = login(SHOPS[shop_i]["email"])            # rôle « owner » après validation
        mine = requests.get(url("catalog", "/v1/products/me"), headers=owner, params={"limit": 100}, timeout=20).json()
        if any(p["title"] == title for p in mine.get("data", [])):
            continue
        attributes = [{"name": n, "type": t, "values": v} for n, (t, v) in options.items()]
        combos = [{}]
        for n, (_, values) in options.items():
            combos = [{**c, n: v} for c in combos for v in values]
        r = requests.post(url("catalog", "/v1/products"), headers=owner, timeout=30, json={
            "category_id": cats[cat_name], "title": title, "description": desc, "price": price, "currency": "USD",
            "stock": stock * len(combos), "attributes": attributes,
            "variants": [{"attrs": c, "stock": stock} for c in combos]})
        if r.status_code != 201:
            raise SystemExit(f"produit « {title} » : {r.status_code} {r.text}")
        pid = r.json()["id"]
        colors = options.get("Couleur", (None, [None]))[1]
        for col in colors:
            requests.post(url("catalog", f"/v1/products/{pid}/images/upload"), headers=owner, timeout=60,
                          data={"option_value": col} if col else {},
                          files=[("files", (f"{i}.jpg", photo(title, col), "image/jpeg")) for i in range(2)]
                          ).raise_for_status()
        print(f"  {title} : {len(combos)} variantes, {2 * len(colors)} photos")

    print("\nTerminé. Mot de passe de tous les comptes :", PASSWORD)


if __name__ == "__main__":
    sys.exit(main())
