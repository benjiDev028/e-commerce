import { Link } from "react-router-dom";
import { ROUTES } from "../constants/routes";
import { Button } from "../components/ui/Button";
import imgMode from "../assets/images/categories/Mode.png";
import imgMaison from "../assets/images/categories/Maison.png";
import imgElectronique from "../assets/images/categories/Electronique.png";
import imgBeaute from "../assets/images/categories/Beaute.png";
import imgSport from "../assets/images/categories/Sport.png";
import imgLivre from "../assets/images/categories/Livre.png";
import imgAlimentation from "../assets/images/categories/Alimentation.png";
import imgJouet from "../assets/images/categories/Jouet.png";
import imgDiag1 from "../assets/images/diagonales/diagonale_1.png";
import imgDiag2 from "../assets/images/diagonales/diagonale_2.png";
import diag3 from "../assets/images/diagonales/diagonale_3.png";
import diag4 from "../assets/images/diagonales/diagonale_4.png";
import fsport from "../assets/images/sport/femme_sport.png";
import imgM from "../assets/images/maison/maison.png";
import imgM2 from "../assets/images/mode/mode_mw.png";
import imgElect from "../assets/images/electronique/elec.png";
const CATEGORIES = [
  { label: "Mode",         value: "mode",          image: imgMode },
  { label: "Maison",       value: "maison",         image: imgMaison },
  { label: "Électronique", value: "electronique",   image: imgElectronique },
  { label: "Beauté",       value: "beaute",         image: imgBeaute },
  { label: "Sport",        value: "sport",          image: imgSport },
  { label: "Livres",       value: "livres",         image: imgLivre },
  { label: "Alimentation", value: "alimentation",   image: imgAlimentation },
  { label: "Jouets",       value: "jouets",         image: imgJouet },
];

// ─── Composant placeholder réutilisable ──────────────────────────────────────
// Remplace <Placeholder /> par <img src={...} alt="..." className="..." />
function Placeholder({ className = "" }) {
  return (
    <div className={`bg-gray-100 ${className}`} />
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white">

      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="flex flex-col items-center justify-center text-center px-6 py-32">
        <p className="text-sm font-semibold tracking-widest text-gray-400 uppercase mb-4">
          Bienvenue sur MultiShop
        </p>
        <h1 className="text-5xl md:text-7xl font-semibold text-gray-900 leading-tight max-w-3xl">
          Découvrez des boutiques uniques.
        </h1>
        <p className="mt-6 text-xl text-gray-500 max-w-xl">
          Des milliers de vendeurs, une seule plateforme. Trouvez ce dont vous avez besoin.
        </p>
        <div className="mt-10 flex gap-4">
          <Button size="lg">
            <Link to={ROUTES.SHOPS}>Explorer les boutiques</Link>
          </Button>
          <Button size="lg" variant="outline">
            <Link to={ROUTES.REGISTER}>Créer un compte</Link>
          </Button>
        </div>
      </section>

      <div className="h-px bg-gray-100" />

      {/* ── Catégories ───────────────────────────────────────────────────── */}
      <section className="max-w-6xl mx-auto px-6 py-24">
        <h2 className="text-3xl font-semibold text-gray-900 text-center mb-12">
          Parcourir par catégorie
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {CATEGORIES.map((cat) => (
            <Link
              key={cat.label}
              to={ROUTES.CATEGORY(cat.value)}
              className="group relative overflow-hidden rounded-2xl aspect-square"
            >
              {cat.image ? (
                <img
                  src={cat.image}
                  alt={cat.label}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <div className="w-full h-full bg-gray-100 flex items-center justify-center text-4xl">
                  {cat.icon}
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
              <span className="absolute bottom-3 left-0 right-0 text-center text-sm font-semibold text-white drop-shadow">
                {cat.label}
              </span>
            </Link>
          ))}
        </div>
      </section>

      <div className="h-px bg-gray-100" />

      {/* ── Section A : 2 images côte à côte (normale) ───────────────────── */}
      {/* Layout : 2 colonnes égales, portrait, avec légende sous chaque image */}
      <section className="max-w-6xl mx-auto px-6 py-24">
        <h2 className="text-3xl font-semibold text-gray-900 mb-3">Titre de la section</h2>
        <p className="text-gray-500 mb-12">Sous-titre ou description courte.</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Image gauche */}
          <div className="flex flex-col gap-4">
            <Placeholder className="w-full aspect-[4/5] rounded-2xl" />
            <div>
              <p className="font-semibold text-gray-900">Titre image 1</p>
              <p className="text-sm text-gray-500 mt-1">Description courte de cette image.</p>
            </div>
          </div>

          {/* Image droite */}
          <div className="flex flex-col gap-4">
            <Placeholder className="w-full aspect-[4/5] rounded-2xl" />
            <div>
              <p className="font-semibold text-gray-900">Titre image 2</p>
              <p className="text-sm text-gray-500 mt-1">Description courte de cette image.</p>
            </div>
          </div>
        </div>
      </section>

      <div className="h-px bg-gray-100" />

      {/* ── Section B : Bento asymétrique (1 grande + 2 petites) ─────────── */}
      {/* Layout : image principale à gauche (2/3), 2 petites empilées à droite (1/3) */}
      <section className="max-w-6xl mx-auto px-6 py-24">
        <h2 className="text-3xl font-semibold text-gray-900 mb-3">Titre de la section</h2>
        <p className="text-gray-500 mb-12">Sous-titre ou description courte.</p>

        <div className="grid grid-cols-3 grid-rows-2 gap-4 h-[560px]">
          {/* Grande image — occupe 2 colonnes et 2 rangées */}
          <Placeholder className="col-span-2 row-span-2 rounded-2xl" />

          {/* Petite image haut-droite */}
          <Placeholder className="col-span-1 row-span-1 rounded-2xl" />

          {/* Petite image bas-droite */}
          <Placeholder className="col-span-1 row-span-1 rounded-2xl" />
        </div>
      </section>

      <div className="h-px bg-gray-100" />

      {/* ── Section C : Grille 4 images ──────────────────────────────────── */}
      {/* Layout : 2 colonnes × 2 rangées, toutes carrées */}
      <section className="bg-gray-50 py-24">
        <div className="max-w-6xl mx-auto px-6">
          <h2 className="text-3xl font-semibold text-gray-900 mb-3">Titre de la section</h2>
          <p className="text-gray-500 mb-12">Sous-titre ou description courte.</p>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <img src={imgElect} className="w-full h-full aspect-square rounded-2xl" />
            <img src={imgM2} className="w-full h-fullaspect-square rounded-2xl" />
            <img src={imgM} alt="Maison" className="w-full h-full aspect-square rounded-2xl" />
            <img src={fsport} alt="Femme Sport" className="w-full h-full aspect-square rounded-2xl" />
          </div>
        </div>
      </section>

      <div className="h-px bg-gray-100" />

      {/* ── Section D : Diagonale (images décalées) ──────────────────────── */}
      {/* Layout : 4 images de même taille mais chacune décalée vers le bas */}
      <section className="max-w-6xl mx-auto px-6 py-24 overflow-hidden">
        <h2 className="text-3xl font-semibold text-gray-900 mb-3">Titre de la section</h2>
        <p className="text-gray-500 mb-16">Sous-titre ou description courte.</p>

        <div className="flex gap-4 items-start">
          <img src={imgDiag1} alt="Diag 1" className="w-full h-full flex-1 aspect-[3/4] rounded-2xl mt-0" />
          <img src={imgDiag2} alt="Diag 2" className="w-full h-full flex-1 aspect-[3/4] rounded-2xl mt-10" />
          <img src={diag3} alt="Diag 3" className="w-full h-full flex-1 aspect-[3/4] rounded-2xl mt-20" />
          <img src={diag4} alt="Diag 4" className="w-full h-full flex-1 aspect-[3/4] rounded-2xl mt-32" />
        </div>
      </section>

      <div className="h-px bg-gray-100" />

      {/* ── Boutiques en vedette ─────────────────────────────────────────── */}
      <section className="bg-gray-50 py-24">
        <div className="max-w-6xl mx-auto px-6">
          <h2 className="text-3xl font-semibold text-gray-900 mb-2">
            Boutiques en vedette
          </h2>
          <p className="text-gray-500 mb-12">Sélectionnées par notre équipe</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="bg-white rounded-2xl overflow-hidden border border-gray-100 hover:shadow-md transition-shadow"
              >
                <div className="h-40 bg-gray-100" />
                <div className="p-5">
                  <div className="h-4 w-2/3 bg-gray-100 rounded mb-2" />
                  <div className="h-3 w-1/2 bg-gray-50 rounded" />
                </div>
              </div>
            ))}
          </div>
          <div className="text-center mt-10">
            <Link
              to={ROUTES.SHOPS}
              className="text-sm font-medium text-gray-500 hover:text-gray-900 underline underline-offset-4"
            >
              Voir toutes les boutiques →
            </Link>
          </div>
        </div>
      </section>

    </div>
  );
}
