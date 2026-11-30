import { useState, useEffect } from "react";
import { Link, useParams, Navigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Package, ChevronRight } from "lucide-react";
import { categoryApi } from "../lib/api/category.api";
import { ROUTES } from "../constants/routes";
import { toSlug } from "../utils/toSlug";
import { cn } from "../utils/cn";

import imgMode    from "../assets/images/categories/Mode.png";
import imgMaison  from "../assets/images/categories/Maison.png";
import imgElec    from "../assets/images/categories/Electronique.png";
import imgBeaute  from "../assets/images/categories/Beaute.png";
import imgSport   from "../assets/images/categories/Sport.png";
import imgLivre   from "../assets/images/categories/Livre.png";
import imgAlim    from "../assets/images/categories/Alimentation.png";
import imgJouet   from "../assets/images/categories/Jouet.png";
import Seo from "../components/common/Seo";
import ProductCard from "../components/ui/ProductCard";
import { SortSelect, LoadMoreButton } from "../components/ui/ListingControls";
import { useProductListing } from "../hooks/useProductListing";
import { CATEGORY_INTROS, categoryTitle, categoryDescription } from "../constants/seoTexts";

const CATEGORY_IMAGES = {
  mode: imgMode, maison: imgMaison, electronique: imgElec,
  beaute: imgBeaute, sport: imgSport, livres: imgLivre,
  alimentation: imgAlim, jouets: imgJouet,
};

function ProductSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="aspect-[3/4] bg-stone-100 mb-3" />
      <div className="h-2.5 bg-stone-100 w-1/4 mb-2" />
      <div className="h-4 bg-stone-100 w-3/4 mb-1.5" />
      <div className="h-3 bg-stone-100 w-1/3" />
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function CategoryPage() {
  const { slug } = useParams();
  const [selectedSubcatId, setSelectedSubcatId] = useState(null);

  // Réinitialiser au changement de catégorie
  useEffect(() => {
    setSelectedSubcatId(null);
  }, [slug]);

  const { data: apiCategories = [] } = useQuery({
    queryKey: ["nav-categories"],
    queryFn: categoryApi.getAll,
    staleTime: 10 * 60 * 1000,
  });

  const cats         = Array.isArray(apiCategories) ? apiCategories : apiCategories?.data ?? [];
  const apiCat       = cats.find((c) => toSlug(c.name) === slug);
  const subcategories = cats.filter((c) => c.parent_id === apiCat?.id);
  const parentCat    = apiCat?.parent_id ? cats.find((c) => c.id === apiCat.parent_id) : null;

  // Une seule requête, pour l'onglet affiché (la catégorie entière par défaut) :
  // l'API renvoie les produits de la catégorie et de toutes ses sous-catégories.
  const shownCatId = selectedSubcatId ?? apiCat?.id;
  const listing = useProductListing({ category_id: shownCatId }, { enabled: !!shownCatId });

  const isLoading = !shownCatId || listing.isLoading;
  const tabProducts = listing.products;
  const totalProducts = listing.total;

  const showTabs = subcategories.length > 0;

  if (cats.length > 0 && !apiCat) return <Navigate to={ROUTES.HOME} replace />;

  const categoryImage = CATEGORY_IMAGES[slug] ?? null;
  const parentSlug = parentCat ? toSlug(parentCat.name) : null;

  return (
    <div className="min-h-screen bg-white">
      {apiCat && (
        <Seo
          title={categoryTitle(apiCat.name, parentCat?.name)}
          description={categoryDescription(apiCat.name)}
          path={ROUTES.CATEGORY(slug)}
        />
      )}

      {/* ── Hero bannière catégorie ───────────────────────────────────────── */}
      <div className="relative h-52 sm:h-64 overflow-hidden bg-stone-200">
        {categoryImage && (
          <img
            src={categoryImage}
            alt={apiCat?.name ?? slug}
            className="w-full h-full object-cover object-center"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-black/10" />

        {/* Breadcrumb + titre en overlay */}
        <div className="absolute inset-0 flex flex-col justify-end px-4 sm:px-6 pb-7 max-w-7xl mx-auto w-full">
          <nav className="flex items-center gap-1.5 text-[10px] text-white/60 mb-3 tracking-wide">
            <Link to={ROUTES.HOME} className="hover:text-white transition-colors">Accueil</Link>
            <ChevronRight size={9} strokeWidth={2} />
            {parentCat && (
              <>
                <Link to={ROUTES.CATEGORY(parentSlug)} className="hover:text-white transition-colors">
                  {parentCat.name}
                </Link>
                <ChevronRight size={9} strokeWidth={2} />
              </>
            )}
            <span className="text-white/90">{apiCat?.name ?? slug}</span>
          </nav>
          <div className="flex items-end justify-between">
            <div>
              {parentCat && (
                <p className="text-[10px] tracking-[0.35em] uppercase text-accent-300 mb-1">
                  {parentCat.name}
                </p>
              )}
              <h1 className="text-4xl sm:text-5xl font-serif font-light text-white tracking-tight leading-none">
                {apiCat?.name ?? slug}
              </h1>
            </div>
            {!isLoading && (
              <p className="text-[11px] text-white/50 shrink-0 mb-1">
                {totalProducts} produit{totalProducts !== 1 ? "s" : ""}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Présentation de la catégorie (aussi lue par Google) */}
      {CATEGORY_INTROS[slug] && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5">
          <p className="max-w-2xl text-sm text-stone-500 leading-relaxed">{CATEGORY_INTROS[slug]}</p>
        </div>
      )}

      {/* ── Onglets sous-catégories (filtre client-side) ─────────────────── */}
      {showTabs && (
        <div className="sticky top-[calc(6rem_+_var(--qa-h))] z-40 bg-white/95 backdrop-blur-sm border-b border-stone-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div
              className="flex items-center gap-1 overflow-x-auto"
              style={{ scrollbarWidth: "none" }}
            >
              <button
                onClick={() => setSelectedSubcatId(null)}
                className={cn(
                  "shrink-0 px-5 py-3 text-xs font-medium transition-colors border-b-2 -mb-px",
                  !selectedSubcatId
                    ? "border-accent-500 text-accent-600"
                    : "border-transparent text-stone-400 hover:text-stone-700"
                )}
              >
                Tous
              </button>
              {subcategories.map((sub) => (
                <button
                  key={sub.id}
                  onClick={() => setSelectedSubcatId(sub.id)}
                  className={cn(
                    "shrink-0 px-5 py-3 text-xs font-medium transition-colors border-b-2 -mb-px",
                    selectedSubcatId === sub.id
                      ? "border-accent-500 text-accent-600"
                      : "border-transparent text-stone-400 hover:text-stone-700"
                  )}
                >
                  {sub.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Contenu ─────────────────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12">

        <div className="flex justify-end mb-6 sm:mb-8">
          <SortSelect value={listing.sort} onChange={listing.setSort} />
        </div>

        {/* Grille produits */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-3 sm:gap-x-5 gap-y-8 sm:gap-y-10">
          {isLoading
            ? Array.from({ length: 12 }).map((_, i) => <ProductSkeleton key={i} />)
            : tabProducts.length === 0
            ? (
              <div className="col-span-full flex flex-col items-center justify-center py-20 text-center">
                <Package size={36} strokeWidth={1} className="text-stone-200 mb-4" />
                <p className="text-sm font-medium text-stone-900 mb-1">
                  Aucun produit dans cette catégorie
                </p>
                <p className="text-xs text-stone-400">
                  Revenez bientôt, le catalogue s'enrichit régulièrement.
                </p>
              </div>
            )
            : tabProducts.map((p) => <ProductCard key={p.id} product={p} />)
          }
        </div>

        {!isLoading && (
          <LoadMoreButton
            shown={tabProducts.length}
            total={totalProducts}
            hasMore={listing.hasMore}
            isLoading={listing.isLoadingMore}
            onClick={listing.loadMore}
          />
        )}
      </div>
    </div>
  );
}
