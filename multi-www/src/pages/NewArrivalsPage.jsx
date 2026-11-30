import { Link } from "react-router-dom";
import { ChevronRight, Package } from "lucide-react";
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

// Tous les articles de toutes les boutiques, les plus récents d'abord (tri modifiable).
export default function NewArrivalsPage() {
  const listing = useProductListing({});
  const { products, total, isLoading } = listing;

  return (
    <div className="min-h-screen bg-white">
      <Seo
        title="Nouveautés"
        description="Tous les articles des boutiques, les plus récents en premier."
        path={ROUTES.NEW_ARRIVALS}
      />
      <div className="max-w-7xl mx-auto px-6 pt-10 pb-6 border-b border-stone-100">
        <nav className="flex items-center gap-1 text-[11px] text-stone-400 mb-4 flex-wrap">
          <Link to={ROUTES.HOME} className="hover:text-stone-900 transition-colors">Accueil</Link>
          <ChevronRight size={10} strokeWidth={2} />
          <span className="text-stone-600">Nouveautés</span>
        </nav>
        <p className="text-[11px] tracking-[0.3em] uppercase text-accent-500 mb-2">Tous les articles</p>
        <h1 className="text-2xl sm:text-4xl font-serif font-light text-stone-900">Nouveautés</h1>
        {!isLoading && (
          <p className="text-sm text-stone-400 mt-2">
            {total > 0 ? `${total} article${total > 1 ? "s" : ""}` : "Aucun article pour le moment"}
          </p>
        )}
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {isLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-12">
            {Array.from({ length: 8 }).map((_, i) => <ProductSkeleton key={i} />)}
          </div>
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <Package size={44} strokeWidth={1} className="text-stone-200 mb-6" />
            <p className="text-sm text-stone-400">Aucun article pour le moment.</p>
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
