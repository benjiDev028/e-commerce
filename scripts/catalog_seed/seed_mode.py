"""Arborescence « Mode » : sous-catégories, options (tailles, couleurs) et guides des tailles.

Idempotent : ne crée que ce qui manque, ne modifie ni ne supprime rien d'existant
(une catégorie qui a déjà des options ou un guide est laissée telle quelle).
Usage (conteneur catalog) : python seed_mode.py [--apply]   (sans --apply : aperçu)
"""
import asyncio
import json
import sys

from sqlalchemy import func, select

from app.db.database import async_session
from app.db.models.category import Category
from app.db.models.category_attribute import CategoryAttribute

APPLY = "--apply" in sys.argv

# ─── Options ──────────────────────────────────────────────────────────────────
COULEURS = ["Noir", "Blanc", "Gris", "Beige", "Marron", "Bleu marine", "Bleu", "Bleu ciel", "Vert", "Kaki",
            "Rouge", "Bordeaux", "Rose", "Violet", "Jaune", "Orange", "Doré", "Argenté", "Multicolore"]
ADULTE = ["XS", "S", "M", "L", "XL", "XXL", "3XL"]
BEBE = ["0-3 mois", "3-6 mois", "6-9 mois", "9-12 mois", "12-18 mois", "18-24 mois"]
ENFANT = ["2 ans", "3 ans", "4 ans", "5 ans", "6 ans", "8 ans", "10 ans", "12 ans", "14 ans"]
P_FEMME = [str(p) for p in range(35, 43)]
P_HOMME = [str(p) for p in range(39, 48)]
P_ENFANT = [str(p) for p in range(20, 36)]
LONGUEUR_PAGNE = ["2 yards", "3 yards", "6 yards", "12 yards"]

def opts(size=None, size_name="Taille", color=True):
    out = []
    if size:
        out.append({"name": size_name, "type": "size", "values": size})
    if color:
        out.append({"name": "Couleur", "type": "color", "values": COULEURS})
    return out

VET = opts(ADULTE)
COLOR_ONLY = opts()

# ─── Guides des tailles (hérités par les sous-catégories) ─────────────────────
G_HAUTS = {"unit": "cm", "columns": ["Taille", "Tour de poitrine", "Tour de taille", "Tour de hanches"],
           "rows": [["XS", "80-84", "64-68", "86-90"], ["S", "88-92", "72-76", "94-98"], ["M", "96-100", "80-84", "102-106"],
                    ["L", "104-108", "88-92", "110-114"], ["XL", "112-116", "96-100", "118-122"],
                    ["XXL", "120-124", "104-108", "126-130"], ["3XL", "128-132", "112-116", "134-138"]],
           "notes": "Mesures du corps, en centimètres. Tour de poitrine : sous les bras, à l'endroit le plus large. "
                    "Tour de taille : au niveau du nombril. Entre deux tailles, choisissez la plus grande."}
G_BAS = {"unit": "cm", "columns": ["Taille", "Tour de taille", "Tour de hanches", "Entrejambe"],
         "rows": [["XS", "62-66", "86-90", "78"], ["S", "68-72", "92-96", "79"], ["M", "76-80", "98-102", "80"],
                  ["L", "84-88", "104-108", "81"], ["XL", "92-96", "110-114", "82"], ["XXL", "100-104", "116-120", "83"],
                  ["3XL", "108-112", "122-126", "84"]],
         "notes": "Mesures du corps, en centimètres. Tour de hanches : à l'endroit le plus large du bassin. "
                  "Entrejambe : de l'entrejambe jusqu'au sol, pieds nus."}
G_CHAUSSURES = {"unit": "EU", "columns": ["Pointure EU", "Longueur du pied (cm)", "US", "UK"],
                "rows": [["35", "22,5", "4,5", "2,5"], ["36", "23", "5,5", "3,5"], ["37", "23,7", "6,5", "4"],
                         ["38", "24", "7", "5"], ["39", "24,7", "7,5", "6"], ["40", "25,3", "8", "6,5"],
                         ["41", "26", "8,5", "7"], ["42", "26,7", "9", "8"], ["43", "27,3", "10", "9"],
                         ["44", "28", "10,5", "9,5"], ["45", "28,7", "11,5", "10,5"], ["46", "29,3", "12", "11"],
                         ["47", "30", "13", "12"]],
                "notes": "Posez le pied à plat sur une feuille, talon contre le mur, et mesurez jusqu'au bout du plus long "
                         "orteil. Mesurez en fin de journée ; entre deux pointures, prenez la plus grande."}
G_BEBE = {"unit": "cm", "columns": ["Âge", "Taille de l'enfant (cm)", "Poids (kg)"],
          "rows": [["0-3 mois", "50-62", "3-6"], ["3-6 mois", "62-68", "6-8"], ["6-9 mois", "68-74", "8-9"],
                   ["9-12 mois", "74-80", "9-10"], ["12-18 mois", "80-86", "10-12"], ["18-24 mois", "86-92", "12-13"]],
          "notes": "Repère indicatif : choisissez d'abord selon la taille de l'enfant, puis son âge."}
G_ENFANT = {"unit": "cm", "columns": ["Âge", "Taille de l'enfant (cm)", "Tour de poitrine", "Tour de taille"],
            "rows": [["2 ans", "86-92", "52-54", "50-51"], ["3 ans", "92-98", "54-56", "51-52"], ["4 ans", "98-104", "56-58", "52-53"],
                     ["5 ans", "104-110", "58-60", "53-55"], ["6 ans", "110-116", "60-62", "55-56"], ["8 ans", "122-128", "64-68", "57-59"],
                     ["10 ans", "134-140", "70-74", "60-62"], ["12 ans", "146-152", "76-80", "63-65"], ["14 ans", "158-164", "82-86", "66-68"]],
            "notes": "Mesures du corps, en centimètres. En cas de doute, choisissez selon la taille de l'enfant plutôt que son âge."}
G_P_ENFANT = {"unit": "EU", "columns": ["Pointure EU", "Longueur du pied (cm)", "Âge indicatif"],
              "rows": [[str(p), f"{12.5 + (p - 20) * 0.65:.1f}".replace(".", ","), a] for p, a in zip(range(20, 36), [
                  "1 an", "1 an", "1-2 ans", "2 ans", "2-3 ans", "3 ans", "3-4 ans", "4-5 ans", "5 ans", "5-6 ans",
                  "6-7 ans", "7 ans", "7-8 ans", "8-9 ans", "9-10 ans", "10-11 ans"])],
              "notes": "Mesurez le pied debout, talon contre le mur ; ajoutez environ 1 cm de marge pour la croissance."}

# ─── Arborescence : (nom, options, guide, enfants) ────────────────────────────
def leaf(name, options=VET, guide=None):
    return (name, options, guide, [])

# Noms uniques dans tout le catalogue (index unique + adresse /categories/<nom>) :
# les doublons sont précisés (« Baskets femme », « Sport homme »…).
TREE = [
    ("Femme", None, G_HAUTS, [
        ("Robes", None, None, [leaf("Robes courtes"), leaf("Robes longues"), leaf("Robes de soirée"), leaf("Robes en pagne / wax")]),
        leaf("T-shirts et tops"), leaf("Chemisiers et blouses"), leaf("Pulls et gilets"), leaf("Vestes et manteaux femme"),
        leaf("Pantalons et jeans femme", guide=G_BAS), leaf("Jupes", guide=G_BAS), leaf("Shorts femme", guide=G_BAS),
        leaf("Combinaisons"), leaf("Ensembles et tailleurs"),
        ("Tenues traditionnelles femme", None, None, [leaf("Kaba et boubous"), leaf("Pagnes (tissu)", opts(LONGUEUR_PAGNE, "Longueur"))]),
        leaf("Lingerie et nuit"), leaf("Sport femme"), leaf("Maillots de bain"),
    ]),
    ("Homme", None, G_HAUTS, [
        leaf("T-shirts et polos"), leaf("Chemises"), leaf("Pulls et sweats"), leaf("Vestes et manteaux homme"),
        leaf("Costumes et blazers"), leaf("Pantalons et jeans homme", guide=G_BAS), leaf("Shorts homme", guide=G_BAS),
        ("Tenues traditionnelles homme", None, None, [leaf("Abacost"), leaf("Boubous homme"), leaf("Chemises en wax")]),
        leaf("Sous-vêtements et nuit"), leaf("Sport homme"),
    ]),
    ("Enfant", None, G_ENFANT, [
        leaf("Bébé (0-24 mois)", opts(BEBE), G_BEBE), leaf("Fille (2-14 ans)", opts(ENFANT)),
        leaf("Garçon (2-14 ans)", opts(ENFANT)), leaf("Uniformes scolaires", opts(ENFANT)),
    ]),
    ("Chaussures", None, G_CHAUSSURES, [
        ("Chaussures femme", None, None, [leaf(n, opts(P_FEMME, "Pointure")) for n in ("Talons", "Sandales femme", "Baskets femme", "Ballerines", "Bottes")]),
        ("Chaussures homme", None, None, [leaf(n, opts(P_HOMME, "Pointure")) for n in ("Chaussures de ville", "Baskets homme", "Sandales et mules")]),
        leaf("Chaussures enfant", opts(P_ENFANT, "Pointure"), G_P_ENFANT),
    ]),
    ("Accessoires", None, None, [
        ("Sacs", None, None, [leaf(n, COLOR_ONLY) for n in ("Sacs à main", "Sacs à dos", "Pochettes")]),
        leaf("Bijoux", COLOR_ONLY), leaf("Montres", COLOR_ONLY), leaf("Ceintures", opts(["S", "M", "L", "XL"])),
        leaf("Chapeaux, casquettes et foulards", COLOR_ONLY), leaf("Lunettes de soleil", COLOR_ONLY),
    ]),
]


async def main():
    created, attrs_added, guides_set, kept, conflicts = [], 0, 0, [], []
    async with async_session() as db:
        root = (await db.execute(select(Category).where(Category.name == "Mode", Category.parent_id.is_(None),
                                                        Category.deleted_at.is_(None)))).scalar_one_or_none()
        if root is None:
            raise SystemExit("Catégorie racine « Mode » introuvable")

        async def ensure(name, parent, path):
            existing = (await db.execute(select(Category).where(Category.name == name, Category.parent_id == parent.id,
                                                                Category.deleted_at.is_(None)))).scalar_one_or_none()
            if existing:
                kept.append(path)
                return existing
            # Nom déjà pris ailleurs dans le catalogue (unicité globale) : on n'y touche pas
            elsewhere = (await db.execute(select(Category).where(func.lower(Category.name) == name.lower(),
                                                                 Category.deleted_at.is_(None)))).scalar_one_or_none()
            if elsewhere:
                conflicts.append(path)
                return None
            cat = Category(name=name, parent_id=parent.id, is_active=True)
            db.add(cat)
            await db.flush()
            created.append(path)
            return cat

        async def walk(nodes, parent, prefix):
            nonlocal attrs_added, guides_set
            for name, options, guide, children in nodes:
                path = f"{prefix} › {name}"
                cat = await ensure(name, parent, path)
                if cat is None:
                    continue
                if guide and not cat.size_guide:
                    cat.size_guide = guide
                    guides_set += 1
                if options:
                    has = (await db.execute(select(CategoryAttribute.id).where(CategoryAttribute.category_id == cat.id))).first()
                    if not has:
                        for pos, o in enumerate(options):
                            db.add(CategoryAttribute(category_id=cat.id, name=o["name"], type=o["type"], values=o["values"], position=pos))
                            attrs_added += 1
                await walk(children, cat, path)

        await walk(TREE, root, "Mode")
        if APPLY:
            await db.commit()
            try:
                from app.core.cache import get_redis
                redis = await get_redis()
                if redis:
                    await redis.delete("categories:flat", "categories:tree")
            except Exception:
                pass
        else:
            await db.rollback()

    print(json.dumps({"mode": "appliqué" if APPLY else "aperçu", "catégories_créées": len(created),
                      "déjà_présentes": len(kept), "options_ajoutées": attrs_added, "guides_posés": guides_set,
                      "noms_déjà_pris_ailleurs": conflicts},
                     ensure_ascii=False))

asyncio.run(main())
