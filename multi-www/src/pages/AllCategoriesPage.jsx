import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { categoryApi } from "../lib/api/category.api";
import { ROUTES } from "../constants/routes";
import { toSlug } from "../utils/toSlug";
import Seo from "../components/common/Seo";

export default function AllCategoriesPage() {
  const { data: categories = [], isLoading } = useQuery({
    queryKey: ["nav-categories"],
    queryFn: categoryApi.getAll,
    staleTime: 10 * 60 * 1000,
  });

  const cats       = Array.isArray(categories) ? categories : categories?.data ?? [];
  const roots      = cats.filter((c) => !c.parent_id);
  const childrenOf = (id) => cats.filter((c) => c.parent_id === id);

  return (
    <div className="min-h-screen bg-white">
      <Seo
        title="Toutes les catégories"
        description="Mode, beauté, électronique, maison, alimentation, sport : toutes les catégories des boutiques de Kinshasa et de RDC, à commander en ligne sur Zariha."
        path="/categories"
      />
      <div className="max-w-7xl mx-auto px-6 py-16">

        {/* En-tête */}
        <div className="border-b border-stone-100 pb-10 mb-12">
          <p className="text-[11px] tracking-[0.3em] uppercase text-accent-500 mb-2">
            Catalogue
          </p>
          <h1 className="text-5xl font-serif font-light text-stone-900 tracking-tight">
            Toutes les catégories
          </h1>
        </div>

        {/* Grille des catégories */}
        {isLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-6">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="animate-pulse">
                <div className="h-5 bg-stone-100 w-2/3 mb-3" />
                <div className="space-y-2">
                  <div className="h-3 bg-stone-50 w-1/2" />
                  <div className="h-3 bg-stone-50 w-2/5" />
                  <div className="h-3 bg-stone-50 w-3/5" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-8 gap-y-10">
            {roots.map((cat) => {
              const children = childrenOf(cat.id);
              return (
                <div key={cat.id}>
                  {/* Nom catégorie racine */}
                  <Link
                    to={ROUTES.CATEGORY(toSlug(cat.name))}
                    className="group flex items-center gap-1 mb-3"
                  >
                    <span className="text-sm font-semibold text-stone-900 group-hover:text-accent-600 transition-colors uppercase tracking-wide">
                      {cat.name}
                    </span>
                    <ChevronRight
                      size={13}
                      strokeWidth={1.5}
                      className="text-stone-300 group-hover:text-accent-500 transition-colors"
                    />
                  </Link>

                  {/* Sous-catégories */}
                  <ul className="space-y-1.5">
                    {children.length > 0 ? (
                      children.map((child) => (
                        <li key={child.id}>
                          <Link
                            to={ROUTES.CATEGORY(toSlug(child.name))}
                            className="text-xs text-stone-500 hover:text-stone-900 transition-colors tracking-wide"
                          >
                            {child.name}
                          </Link>
                        </li>
                      ))
                    ) : (
                      <li>
                        <span className="text-xs text-stone-300 italic">
                          Aucune sous-catégorie
                        </span>
                      </li>
                    )}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
