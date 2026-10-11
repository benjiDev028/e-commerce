import { Link, useSearchParams } from "react-router-dom";
import { Search, ArrowRight, ChevronRight } from "lucide-react";
import { useProductListing } from "../hooks/useProductListing";
import { SortSelect, LoadMoreButton } from "../components/ui/ListingControls";
import ProductCard from "../components/ui/ProductCard";
import { ROUTES } from "../constants/routes";
import Seo from "../components/common/Seo";

function ProductSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="aspect-[3/4] bg-stone-100 mb-3" />
      <div className="h-2.5 bg-stone-100 rounded w-1/4 mb-2" />
      <div className="h-4 bg-stone-100 rounded w-3/4 mb-1.5" />
      <div className="h-3 bg-stone-100 rounded w-1/3" />
    </div>
  );
}

export default function SearchPage() {
  const [searchParams] = useSearchParams();
  const q = searchParams.get("q")?.trim() ?? "";

  const listing = useProductListing({ q }, { enabled: q.length > 0 });
  const { products, total, isLoading } = listing;


  return (
    <div className="min-h-screen bg-white">
      <Seo title={q ? `Recherche « ${q} »` : "Recherche"} noindex />
      <div className="max-w-7xl mx-auto px-6 pt-10 pb-6 border-b border-stone-100">
        <nav className="flex items-center gap-1 text-[11px] text-stone-400 mb-4 flex-wrap">
          <Link to={ROUTES.HOME} className="hover:text-stone-900 transition-colors">Accueil</Link>
          <ChevronRight size={10} strokeWidth={2} />
          {q ? (
            <>
              <Link to={ROUTES.SEARCH} className="hover:text-stone-900 transition-colors">Recherche</Link>
              <ChevronRight size={10} strokeWidth={2} />
              <span className="text-stone-600 truncate max-w-[240px]">«{q}»</span>
            </>
          ) : (
            <span className="text-stone-600">Recherche</span>
          )}
        </nav>
        <p className="text-[11px] tracking-[0.3em] uppercase text-accent-500 mb-2">
          Recherche
        </p>
        <h1 className="text-2xl sm:text-4xl font-serif font-light text-stone-900">
          {q ? (
            <>
              Résultats pour{" "}
              <span className="italic">&laquo;{q}&raquo;</span>
            </>
          ) : (
            "Rechercher"
          )}
        </h1>
        {!isLoading && q && (
          <p className="text-sm text-stone-400 mt-2">
            {total > 0
              ? `${total} résultat${total > 1 ? "s" : ""}`
              : "Aucun résultat"}
          </p>
        )}
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {!q ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <Search size={44} strokeWidth={1} className="text-stone-200 mb-6" />
            <p className="text-sm text-stone-400 mb-4">
              Utilisez la barre de recherche en haut pour trouver des produits.
            </p>
            <Link
              to={ROUTES.SHOPS}
              className="inline-flex items-center gap-2 text-xs text-stone-900 border border-stone-900 px-6 py-2.5 rounded-full hover:bg-stone-900 hover:text-white transition-colors duration-300"
            >
              Parcourir les boutiques <ArrowRight size={12} strokeWidth={1.5} />
            </Link>
          </div>
        ) : isLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-12">
            {Array.from({ length: 8 }).map((_, i) => <ProductSkeleton key={i} />)}
          </div>
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <Search size={44} strokeWidth={1} className="text-stone-200 mb-6" />
            <p className="text-sm font-medium text-stone-900 mb-2">
              Aucun résultat pour &laquo;{q}&raquo;
            </p>
            <p className="text-sm text-stone-400 mb-8 max-w-xs leading-relaxed">
              Essayez avec d'autres mots-clés ou explorez nos catégories.
            </p>
            <Link
              to={ROUTES.SHOPS}
              className="inline-flex items-center gap-2 text-xs text-stone-900 border border-stone-900 px-6 py-2.5 rounded-full hover:bg-stone-900 hover:text-white transition-colors duration-300"
            >
              Explorer les boutiques <ArrowRight size={12} strokeWidth={1.5} />
            </Link>
          </div>
        ) : (
          <>
            <div className="flex justify-end mb-6 sm:mb-8">
              <SortSelect value={listing.sort} onChange={listing.setSort} />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-12">
              {products.map((p, i) => (
                <ProductCard key={p.id} product={p} index={i} animate={false} />
              ))}
            </div>
            <LoadMoreButton
              shown={products.length}
              total={total}
              hasMore={listing.hasMore}
              isLoading={listing.isLoadingMore}
              onClick={listing.loadMore}
            />
          </>
        )}
      </div>
    </div>
  );
}
