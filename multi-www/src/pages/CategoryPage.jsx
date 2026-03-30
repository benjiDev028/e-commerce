import { useState } from "react";
import { useParams, Navigate } from "react-router-dom";
import { CATEGORIES } from "../constants/categories";

export default function CategoryPage() {
  const { slug } = useParams();
  const category = CATEGORIES.find((c) => c.slug === slug);

  const [active, setActive] = useState("Tous");

  if (!category) return <Navigate to="/shops" replace />;

  return (
    <div>
      {/* Navbar sous-catégories */}
      <div className="sticky top-16 z-40 bg-white/90 backdrop-blur-md border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-6">
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-hide py-3">
            {category.subcategories.map((sub) => (
              <button
                key={sub}
                onClick={() => setActive(sub)}
                className={[
                  "shrink-0 px-4 py-1.5 rounded-full text-sm font-medium transition-all",
                  active === sub
                    ? "bg-gray-900 text-white"
                    : "text-gray-500 hover:text-gray-900 hover:bg-gray-100",
                ].join(" ")}
              >
                {sub}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Contenu */}
      <div className="max-w-6xl mx-auto px-6 py-16">
        <div className="mb-10">
          <p className="text-sm text-gray-400 uppercase tracking-widest mb-2">
            {category.label}
          </p>
          <h1 className="text-4xl font-semibold text-gray-900">
            {active === "Tous" ? `Tout en ${category.label}` : active}
          </h1>
        </div>

        {/* Grille produits — placeholder */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-5">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="group cursor-pointer">
              <div className="aspect-square bg-gray-50 rounded-2xl group-hover:bg-gray-100 transition-colors" />
              <div className="mt-3 px-1 space-y-1.5">
                <div className="h-3.5 w-3/4 bg-gray-100 rounded" />
                <div className="h-3 w-1/3 bg-gray-50 rounded" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
