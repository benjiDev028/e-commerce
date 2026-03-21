import { Link } from "react-router-dom";
import { ROUTES } from "../../../constants/routes";
import { Button } from "../../../components/ui/Button";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white">
      {/* Hero */}
      <section className="flex flex-col items-center justify-center text-center px-6 py-32 bg-white">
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
          <Button size="lg" onClick={() => {}}>
            <Link to={ROUTES.SHOPS}>Explorer les boutiques</Link>
          </Button>
          <Button size="lg" variant="outline">
            <Link to={ROUTES.REGISTER}>Créer un compte</Link>
          </Button>
        </div>
      </section>

      {/* Séparateur */}
      <div className="h-px bg-gray-100 mx-6" />

      {/* Catégories */}
      <section className="max-w-6xl mx-auto px-6 py-24">
        <h2 className="text-3xl font-semibold text-gray-900 text-center mb-12">
          Parcourir par catégorie
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {CATEGORIES.map((cat) => (
            <Link
              key={cat.label}
              to={`${ROUTES.SHOPS}?category=${cat.value}`}
              className="group flex flex-col items-center gap-3 p-8 rounded-2xl bg-gray-50 hover:bg-gray-100 transition-colors"
            >
              <span className="text-3xl">{cat.icon}</span>
              <span className="text-sm font-medium text-gray-700 group-hover:text-gray-900">
                {cat.label}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Boutiques en vedette */}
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
            <Link to={ROUTES.SHOPS} className="text-sm font-medium text-gray-500 hover:text-gray-900 underline underline-offset-4">
              Voir toutes les boutiques →
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

const CATEGORIES = [
  { label: "Mode", value: "mode", icon: "👗" },
  { label: "Maison", value: "maison", icon: "🏠" },
  { label: "Électronique", value: "electronique", icon: "💻" },
  { label: "Beauté", value: "beaute", icon: "✨" },
  { label: "Sport", value: "sport", icon: "⚽" },
  { label: "Livres", value: "livres", icon: "📚" },
  { label: "Alimentation", value: "alimentation", icon: "🥗" },
  { label: "Jouets", value: "jouets", icon: "🧸" },
];
