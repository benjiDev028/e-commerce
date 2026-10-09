"""Sous-catégories, options de variantes et guides pour Electronique, Beauté, Maison,
Alimentation et Sport.

Idempotent : crée seulement ce qui manque ; ajoute des options à une catégorie qui
n'en a AUCUNE (ex. « Iphone » existant) ; ne modifie ni ne supprime rien.
Usage (conteneur catalog) : python seed_catalog.py [--apply]   (sans --apply : aperçu)
"""
import asyncio
import json
import sys

from sqlalchemy import func, select

from app.db.database import async_session
from app.db.models.category import Category
from app.db.models.category_attribute import CategoryAttribute

APPLY = "--apply" in sys.argv


def o(name, values, type_="other"):
    return {"name": name, "type": type_, "values": values}


def color(values):
    return o("Couleur", values, "color")


# ─── Valeurs ──────────────────────────────────────────────────────────────────
C_TECH = ["Noir", "Blanc", "Gris", "Argenté", "Doré", "Bleu", "Vert", "Rose", "Violet", "Rouge"]
C_BASE = ["Noir", "Blanc", "Gris", "Beige", "Marron", "Bleu", "Vert", "Rouge", "Rose", "Jaune", "Orange", "Multicolore"]
C_MAISON = ["Blanc", "Écru", "Beige", "Gris", "Noir", "Marron", "Bleu", "Vert", "Rose", "Jaune", "Multicolore"]
C_LEVRES = ["Nude", "Rose", "Rouge", "Bordeaux", "Corail", "Prune", "Marron", "Transparent"]
C_ONGLES = ["Transparent", "Blanc", "Nude", "Rose", "Rouge", "Bordeaux", "Noir", "Bleu", "Doré", "Pailleté"]
TEINTES_TEINT = ["Très clair", "Clair", "Moyen", "Hâlé", "Foncé", "Très foncé", "Ébène"]
C_CHEVEUX = ["Noir naturel (1B)", "Noir (1)", "Brun foncé (2)", "Châtain (4)", "Blond miel (27)", "Blond (613)",
             "Bordeaux (99J)", "Ombré"]

STOCKAGE_TEL = ["32 Go", "64 Go", "128 Go", "256 Go", "512 Go", "1 To"]
RAM_TEL = ["2 Go", "3 Go", "4 Go", "6 Go", "8 Go", "12 Go", "16 Go"]
RAM_PC = ["4 Go", "8 Go", "16 Go", "32 Go", "64 Go"]
STOCKAGE_PC = ["128 Go SSD", "256 Go SSD", "512 Go SSD", "1 To SSD", "2 To SSD", "500 Go HDD", "1 To HDD"]
ECRAN_PC = ['13"', '14"', '15,6"', '16"', '17"']
ECRAN_MONITEUR = ['22"', '24"', '27"', '32"', '34"']
ECRAN_TV = ['32"', '40"', '43"', '50"', '55"', '65"', '75"', '85"']
RESOLUTION = ["HD", "Full HD", "2K", "4K UHD", "8K"]
CAPACITE_STOCKAGE = ["16 Go", "32 Go", "64 Go", "128 Go", "256 Go", "512 Go", "1 To", "2 To", "4 To"]
CONSOLE_STOCKAGE = ["500 Go", "825 Go", "1 To", "2 To"]
PLATEFORME = ["PS5", "PS4", "Xbox Series X|S", "Xbox One", "Nintendo Switch", "PC"]
CONNECTEUR = ["USB-C", "Lightning", "Micro-USB", "USB-A"]
PUISSANCE_CHARGEUR = ["10 W", "18 W", "20 W", "25 W", "33 W", "45 W", "65 W"]
POWERBANK = ["5 000 mAh", "10 000 mAh", "20 000 mAh", "30 000 mAh", "50 000 mAh"]
MONTRE_BOITIER = ["38 mm", "40 mm", "41 mm", "42 mm", "44 mm", "45 mm", "46 mm", "49 mm"]
PANNEAU = ["50 W", "100 W", "150 W", "200 W", "300 W", "400 W", "550 W"]
ONDULEUR = ["600 VA", "1 000 VA", "1 500 VA", "2 000 VA", "3 000 VA", "5 000 VA"]
GROUPE = ["1 kVA", "2,5 kVA", "3,5 kVA", "5 kVA", "7,5 kVA", "10 kVA", "15 kVA"]
BATTERIE_SOLAIRE = ["100 Ah", "150 Ah", "200 Ah", "250 Ah"]

CONT_VISAGE = ["15 ml", "30 ml", "50 ml", "100 ml", "200 ml"]
CONT_CORPS = ["100 ml", "200 ml", "250 ml", "400 ml", "500 ml", "1 L"]
CONT_PARFUM = ["30 ml", "50 ml", "75 ml", "100 ml", "125 ml", "200 ml"]
CONCENTRATION = ["Eau de toilette", "Eau de parfum", "Parfum (extrait)", "Eau de Cologne"]
LONGUEUR_CHEVEUX = ['10"', '12"', '14"', '16"', '18"', '20"', '22"', '24"', '26"', '28"', '30"']
DENSITE = ["150 %", "180 %", "200 %", "250 %"]

TAILLE_LIT = ["1 place (90x190)", "1 place large (120x190)", "2 places (140x190)", "Queen (160x200)", "King (180x200)",
              "Super King (200x200)"]
EPAISSEUR_MATELAS = ["15 cm", "20 cm", "25 cm", "30 cm"]
SERVIETTE = ["Invité (30x50)", "Toilette (50x100)", "Bain (70x140)", "Drap de bain (100x150)"]
RIDEAU = ["140x180", "140x240", "140x260", "200x260", "280x260"]
CAPACITE_FRIGO = ["< 100 L", "100-200 L", "200-300 L", "300-400 L", "400-500 L", "> 500 L"]
CAPACITE_LAVAGE = ["6 kg", "7 kg", "8 kg", "9 kg", "10 kg", "12 kg"]
FEUX = ["2 feux", "3 feux", "4 feux", "5 feux", "6 feux"]
BTU = ["9 000 BTU", "12 000 BTU", "18 000 BTU", "24 000 BTU"]
DIAMETRE_CASSEROLE = ["16 cm", "18 cm", "20 cm", "24 cm", "28 cm", "32 cm"]
PIECES_SERVICE = ["6 pièces", "12 pièces", "18 pièces", "24 pièces", "30 pièces"]

POIDS_EPICERIE = ["250 g", "500 g", "1 kg", "2 kg", "5 kg", "10 kg", "25 kg", "50 kg"]
POIDS_PETIT = ["50 g", "100 g", "200 g", "250 g", "500 g", "1 kg"]
VOLUME_HUILE = ["50 cl", "1 L", "2 L", "5 L", "10 L", "20 L", "25 L"]
VOLUME_BOISSON = ["33 cl", "50 cl", "65 cl", "1 L", "1,5 L", "2 L"]
CONDITIONNEMENT = ["À l'unité", "Pack de 6", "Pack de 12", "Pack de 24", "Carton"]
AGE_LAIT = ["1er âge (0-6 mois)", "2e âge (6-12 mois)", "3e âge (1-3 ans)"]

ADULTE = ["XS", "S", "M", "L", "XL", "XXL", "3XL"]
POINTURES = [str(p) for p in range(35, 48)]
BALLON_FOOT = ["Taille 3", "Taille 4", "Taille 5"]
BALLON_BASKET = ["Taille 5", "Taille 6", "Taille 7"]
HALTERES = ["1 kg", "2 kg", "3 kg", "5 kg", "8 kg", "10 kg", "12 kg", "15 kg", "20 kg"]
GANTS_BOXE = ["8 oz", "10 oz", "12 oz", "14 oz", "16 oz"]
CADRE_VELO = ["XS (< 1,60 m)", "S (1,60-1,70 m)", "M (1,70-1,80 m)", "L (1,80-1,90 m)", "XL (> 1,90 m)"]
ROUES_ENFANT = ['12"', '14"', '16"', '20"', '24"']


def sz(values, name="Taille"):
    return o(name, values, "size")


# ─── Guides ───────────────────────────────────────────────────────────────────
G_TV = {"unit": "cm", "columns": ["Taille d'écran", "Diagonale", "Distance de visionnage conseillée"],
        "rows": [['32"', "81 cm", "1,2 à 2 m"], ['40"', "102 cm", "1,5 à 2,5 m"], ['43"', "109 cm", "1,6 à 2,7 m"],
                 ['50"', "127 cm", "1,9 à 3,2 m"], ['55"', "140 cm", "2,1 à 3,5 m"], ['65"', "165 cm", "2,5 à 4,1 m"],
                 ['75"', "191 cm", "2,9 à 4,8 m"], ['85"', "216 cm", "3,2 à 5,4 m"]],
        "notes": "La taille d'écran est la diagonale, en pouces (1\" = 2,54 cm). En 4K, vous pouvez vous asseoir plus près."}
G_LIT = {"unit": "cm", "columns": ["Taille", "Matelas", "Drap housse", "Housse de couette"],
         "rows": [["1 place (90x190)", "90x190", "90x190", "140x200"], ["1 place large (120x190)", "120x190", "120x190", "200x200"],
                  ["2 places (140x190)", "140x190", "140x190", "220x240"], ["Queen (160x200)", "160x200", "160x200", "240x220"],
                  ["King (180x200)", "180x200", "180x200", "260x240"], ["Super King (200x200)", "200x200", "200x200", "280x240"]],
         "notes": "Choisissez d'après les dimensions de votre matelas. Pour un matelas épais (plus de 25 cm), prenez un drap housse à grands bonnets."}
G_PERRUQUE = {"unit": "in", "columns": ["Longueur", "En centimètres", "Tombe environ…"],
              "rows": [['10"', "25 cm", "au menton"], ['12"', "30 cm", "sous le menton"], ['14"', "36 cm", "aux épaules"],
                       ['16"', "41 cm", "sous les épaules"], ['18"', "46 cm", "à la poitrine"], ['20"', "51 cm", "sous la poitrine"],
                       ['22"', "56 cm", "mi-dos"], ['24"', "61 cm", "à la taille"], ['26"', "66 cm", "sous la taille"],
                       ['28"', "71 cm", "aux hanches"], ['30"', "76 cm", "sous les hanches"]],
              "notes": "Longueur mesurée cheveux lissés. Les cheveux bouclés paraissent 2 à 5 cm plus courts."}
G_CHAUSSURES = {"unit": "EU", "columns": ["Pointure EU", "Longueur du pied (cm)", "US", "UK"],
                "rows": [["35", "22,5", "4,5", "2,5"], ["36", "23", "5,5", "3,5"], ["37", "23,7", "6,5", "4"],
                         ["38", "24", "7", "5"], ["39", "24,7", "7,5", "6"], ["40", "25,3", "8", "6,5"],
                         ["41", "26", "8,5", "7"], ["42", "26,7", "9", "8"], ["43", "27,3", "10", "9"],
                         ["44", "28", "10,5", "9,5"], ["45", "28,7", "11,5", "10,5"], ["46", "29,3", "12", "11"],
                         ["47", "30", "13", "12"]],
                "notes": "Posez le pied à plat, talon contre le mur, et mesurez jusqu'au bout du plus long orteil. "
                         "Pour le sport, gardez environ 1 cm de marge."}
G_MAILLOT = {"unit": "cm", "columns": ["Taille", "Tour de poitrine", "Tour de taille", "Hauteur"],
             "rows": [["XS", "82-87", "70-75", "160-166"], ["S", "88-93", "76-81", "166-172"], ["M", "94-99", "82-87", "172-178"],
                      ["L", "100-105", "88-93", "178-184"], ["XL", "106-111", "94-99", "184-190"], ["XXL", "112-117", "100-105", "190-196"],
                      ["3XL", "118-123", "106-111", "196-202"]],
             "notes": "Mesures du corps, en centimètres. Les maillots de sport sont ajustés : entre deux tailles, prenez la plus grande."}
G_BALLON = {"unit": "—", "columns": ["Taille du ballon", "Circonférence", "Âge / usage"],
            "rows": [["Taille 3", "58-61 cm", "Moins de 8 ans"], ["Taille 4", "63-66 cm", "8 à 12 ans, futsal"],
                     ["Taille 5", "68-70 cm", "12 ans et plus, matchs officiels"]],
            "notes": "Taille 5 : ballon officiel adulte."}
G_GANTS = {"unit": "—", "columns": ["Poids des gants", "Poids du boxeur", "Usage"],
           "rows": [["8 oz", "< 45 kg", "Enfants, compétition légère"], ["10 oz", "45-60 kg", "Sac, compétition"],
                    ["12 oz", "60-70 kg", "Entraînement"], ["14 oz", "70-85 kg", "Entraînement, sparring"],
                    ["16 oz", "> 85 kg", "Sparring"]],
           "notes": "Pour le sparring, privilégiez des gants plus lourds (14-16 oz) : ils protègent mieux le partenaire."}


def leaf(name, options=None, guide=None):
    return (name, options or [], guide, [])


def node(name, children, guide=None):
    return (name, [], guide, children)


ROOTS = {
    "Electronique": [
        node("Téléphones et tablettes", [
            leaf("Smartphones", [o("Stockage", STOCKAGE_TEL), o("Mémoire RAM", RAM_TEL), color(C_TECH)]),
            leaf("Téléphones basiques", [color(C_TECH)]),
            leaf("Tablettes", [o("Stockage", STOCKAGE_TEL), o("Mémoire RAM", RAM_TEL), color(C_TECH)]),
            node("Accessoires téléphones", [
                leaf("Coques et protections", [color(C_TECH)]),
                leaf("Chargeurs et câbles", [o("Connecteur", CONNECTEUR), o("Puissance", PUISSANCE_CHARGEUR)]),
                leaf("Batteries externes", [o("Capacité", POWERBANK), color(C_TECH)]),
                leaf("Écouteurs", [color(C_TECH)]),
            ]),
            leaf("Montres connectées", [sz(MONTRE_BOITIER, "Taille du boîtier"), color(C_TECH)]),
        ]),
        node("Informatique", [
            leaf("Ordinateurs portables", [o("Mémoire RAM", RAM_PC), o("Stockage", STOCKAGE_PC), o("Taille d'écran", ECRAN_PC), color(C_TECH)]),
            leaf("Ordinateurs de bureau", [o("Mémoire RAM", RAM_PC), o("Stockage", STOCKAGE_PC)]),
            leaf("Écrans PC", [o("Taille d'écran", ECRAN_MONITEUR), o("Résolution", RESOLUTION)]),
            leaf("Imprimantes et scanners"),
            leaf("Clés USB et disques", [o("Capacité", CAPACITE_STOCKAGE)]),
            leaf("Claviers, souris et accessoires PC", [color(C_TECH)]),
        ]),
        node("TV, audio et vidéo", [
            leaf("Téléviseurs", [o("Taille d'écran", ECRAN_TV), o("Résolution", RESOLUTION)], G_TV),
            leaf("Enceintes et barres de son", [color(C_TECH)]),
            leaf("Casques audio", [color(C_TECH)]),
            leaf("Projecteurs"),
        ]),
        node("Jeux vidéo et consoles", [
            leaf("Consoles", [o("Stockage", CONSOLE_STOCKAGE), color(C_TECH)]),
            leaf("Jeux vidéo", [o("Plateforme", PLATEFORME)]),
            leaf("Manettes et accessoires gaming", [o("Plateforme", PLATEFORME), color(C_TECH)]),
        ]),
        node("Énergie et solaire", [
            leaf("Panneaux solaires", [o("Puissance", PANNEAU)]),
            leaf("Batteries solaires", [o("Capacité", BATTERIE_SOLAIRE)]),
            leaf("Onduleurs et stabilisateurs", [o("Puissance", ONDULEUR)]),
            leaf("Groupes électrogènes", [o("Puissance", GROUPE)]),
            leaf("Lampes et kits solaires"),
        ]),
        leaf("Photo et caméras", [color(C_TECH)]),
        # Existant : options ajoutées seulement si la catégorie n'en a aucune
        leaf("Iphone", [o("Stockage", ["64 Go", "128 Go", "256 Go", "512 Go", "1 To"]), color(C_TECH)]),
    ],
    "Beauté": [
        node("Maquillage", [
            leaf("Teint (fond de teint, poudre)", [o("Teinte", TEINTES_TEINT)]),
            leaf("Lèvres", [color(C_LEVRES)]),
            leaf("Yeux", [color(["Noir", "Marron", "Bleu", "Vert", "Doré", "Argenté", "Violet", "Nude"])]),
            leaf("Ongles", [color(C_ONGLES)]),
        ]),
        leaf("Soins du visage", [o("Contenance", CONT_VISAGE)]),
        leaf("Soins du corps", [o("Contenance", CONT_CORPS)]),
        node("Cheveux", [
            leaf("Soins capillaires", [o("Contenance", CONT_CORPS)]),
            leaf("Perruques", [sz(LONGUEUR_CHEVEUX, "Longueur"), o("Densité", DENSITE), color(C_CHEVEUX)], G_PERRUQUE),
            leaf("Mèches et tissages", [sz(LONGUEUR_CHEVEUX, "Longueur"), color(C_CHEVEUX)], G_PERRUQUE),
            leaf("Tresses et extensions", [color(C_CHEVEUX)]),
            leaf("Accessoires coiffure", [color(C_BASE)]),
        ]),
        leaf("Parfums", [o("Contenance", CONT_PARFUM), o("Concentration", CONCENTRATION)]),
        leaf("Rasage et soins homme", [o("Contenance", CONT_CORPS)]),
    ],
    "Maison": [
        node("Cuisine et arts de la table", [
            leaf("Casseroles et poêles", [o("Diamètre", DIAMETRE_CASSEROLE)]),
            leaf("Vaisselle", [o("Nombre de pièces", PIECES_SERVICE), color(C_MAISON)]),
            leaf("Ustensiles de cuisine", [color(C_MAISON)]),
        ]),
        node("Linge de maison", [
            leaf("Draps et housses de couette", [sz(TAILLE_LIT, "Taille de lit"), color(C_MAISON)], G_LIT),
            leaf("Serviettes de bain", [sz(SERVIETTE), color(C_MAISON)]),
            leaf("Rideaux", [sz(RIDEAU, "Dimensions (cm)"), color(C_MAISON)]),
            leaf("Nappes et linge de table", [color(C_MAISON)]),
        ]),
        node("Meubles", [
            leaf("Salon (canapés, tables)", [color(C_MAISON)]),
            leaf("Lits et matelas", [sz(TAILLE_LIT, "Taille de lit"), o("Épaisseur", EPAISSEUR_MATELAS)], G_LIT),
            leaf("Rangement", [color(C_MAISON)]),
        ]),
        leaf("Décoration", [color(C_MAISON)]),
        node("Électroménager", [
            leaf("Réfrigérateurs et congélateurs", [o("Capacité", CAPACITE_FRIGO), color(["Blanc", "Gris", "Argenté", "Noir"])]),
            leaf("Machines à laver", [o("Capacité", CAPACITE_LAVAGE)]),
            leaf("Cuisinières", [o("Nombre de feux", FEUX)]),
            leaf("Climatiseurs", [o("Puissance", BTU)]),
            leaf("Ventilateurs", [color(["Blanc", "Noir", "Gris"])]),
            leaf("Petit électroménager", [color(["Blanc", "Noir", "Gris", "Argenté", "Rouge"])]),
        ]),
        leaf("Bricolage et jardin"),
    ],
    "Alimentation": [
        node("Épicerie salée", [
            leaf("Riz, pâtes et céréales", [o("Poids", POIDS_EPICERIE)]),
            leaf("Huiles", [o("Volume", VOLUME_HUILE)]),
            leaf("Conserves", [o("Poids", POIDS_PETIT), o("Conditionnement", CONDITIONNEMENT)]),
            leaf("Épices et condiments", [o("Poids", POIDS_PETIT)]),
        ]),
        leaf("Épicerie sucrée", [o("Poids", POIDS_PETIT), o("Conditionnement", CONDITIONNEMENT)]),
        leaf("Produits locaux (fufu, chikwangue…)", [o("Poids", POIDS_EPICERIE)]),
        node("Boissons", [
            leaf("Eaux et jus", [o("Volume", VOLUME_BOISSON), o("Conditionnement", CONDITIONNEMENT)]),
            leaf("Boissons gazeuses", [o("Volume", VOLUME_BOISSON), o("Conditionnement", CONDITIONNEMENT)]),
            leaf("Café et thé", [o("Poids", POIDS_PETIT)]),
        ]),
        leaf("Produits frais", [o("Poids", POIDS_EPICERIE)]),
        leaf("Alimentation bébé", [o("Âge", AGE_LAIT), o("Poids", POIDS_PETIT)]),
    ],
    "Sport": [
        node("Football", [
            leaf("Maillots de football", [sz(ADULTE), color(["Blanc", "Noir", "Rouge", "Bleu", "Vert", "Jaune", "Orange"])], G_MAILLOT),
            leaf("Chaussures de football", [sz(POINTURES, "Pointure"), color(["Noir", "Blanc", "Rouge", "Bleu", "Jaune", "Orange", "Vert"])], G_CHAUSSURES),
            leaf("Ballons de football", [sz(BALLON_FOOT, "Taille du ballon")], G_BALLON),
            leaf("Protège-tibias et gants de gardien", [sz(["S", "M", "L", "XL"])]),
        ]),
        leaf("Basketball", [sz(BALLON_BASKET, "Taille du ballon")]),
        leaf("Running", [sz(POINTURES, "Pointure"), color(C_BASE)], G_CHAUSSURES),
        node("Fitness et musculation", [
            leaf("Haltères et poids", [o("Poids", HALTERES)]),
            leaf("Tapis et accessoires de fitness", [color(C_BASE)]),
            leaf("Appareils de cardio"),
        ]),
        leaf("Sports de combat", [o("Poids des gants", GANTS_BOXE), color(["Noir", "Rouge", "Bleu", "Blanc"])], G_GANTS),
        leaf("Vélos", [sz(CADRE_VELO, "Taille de cadre"), color(C_BASE)]),
        leaf("Vélos enfant", [sz(ROUES_ENFANT, "Taille des roues"), color(C_BASE)]),
    ],
}


async def main():
    report = {"créées": 0, "déjà_présentes": 0, "options_ajoutées": 0, "guides_posés": 0, "conflits": [], "racines_absentes": []}
    async with async_session() as db:
        async def walk(nodes, parent, prefix):
            for name, options, guide, children in nodes:
                path = f"{prefix} › {name}"
                cat = (await db.execute(select(Category).where(Category.name == name, Category.parent_id == parent.id,
                                                               Category.deleted_at.is_(None)))).scalar_one_or_none()
                if cat:
                    report["déjà_présentes"] += 1
                else:
                    taken = (await db.execute(select(Category.id).where(func.lower(Category.name) == name.lower(),
                                                                        Category.deleted_at.is_(None)))).first()
                    if taken:
                        report["conflits"].append(path)
                        continue
                    cat = Category(name=name, parent_id=parent.id, is_active=True)
                    db.add(cat)
                    await db.flush()
                    report["créées"] += 1
                if guide and not cat.size_guide:
                    cat.size_guide = guide
                    report["guides_posés"] += 1
                if options and not (await db.execute(select(CategoryAttribute.id).where(CategoryAttribute.category_id == cat.id))).first():
                    for pos, opt in enumerate(options):
                        db.add(CategoryAttribute(category_id=cat.id, name=opt["name"], type=opt["type"], values=opt["values"], position=pos))
                        report["options_ajoutées"] += 1
                await walk(children, cat, path)

        for root_name, tree in ROOTS.items():
            root = (await db.execute(select(Category).where(Category.name == root_name, Category.parent_id.is_(None),
                                                            Category.deleted_at.is_(None)))).scalar_one_or_none()
            if root is None:
                report["racines_absentes"].append(root_name)
                continue
            await walk(tree, root, root_name)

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

    report["mode"] = "appliqué" if APPLY else "aperçu"
    print(json.dumps(report, ensure_ascii=False))

asyncio.run(main())
