import { Link, useSearchParams } from "react-router-dom";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, ArrowRight, ChevronRight, Store } from "lucide-react";
import { useProductListing, SEARCH_SORT_OPTIONS } from "../hooks/useProductListing";
import { shopApi } from "../lib/api/shop.api";
import { searchShops } from "../utils/fuzzySearch";
import { resolveTenantImageUrl } from "../utils/resolveImageUrl";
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

  const listing = useProductListing({ q }, { enabled: q.length > 0, sortOptions: SEARCH_SORT_OPTIONS });
  const { products, total, isLoading, approximate } = listing;

  // Boutiques : liste publique, filtrée ici (accents et fautes de frappe tolérés)
  const { data: shopsRes } = useQuery({
    queryKey: ["nav-shops-suggest"],
    queryFn: shopApi.getAll,
    enabled: q.length > 0,
    staleTime: 5 * 60_000,
  });
  const shops = useMemo(() => (q ? searchShops(shopsRes?.data, q, 6) : []), [shopsRes, q]);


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
              ? `${total} article${total > 1 ? "s" : ""}${approximate ? " proche" + (total > 1 ? "s" : "") : ""}`
              : shops.length > 0 ? "Aucun article" : "Aucun résultat"}
            {shops.length > 0 && ` · ${shops.length} boutique${shops.length > 1 ? "s" : ""}`}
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
        ) : products.length === 0 && shops.length === 0 ? (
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
            {shops.length > 0 && (
              <section className="mb-10 sm:mb-14">
                <p className="text-[11px] tracking-[0.25em] uppercase text-stone-400 mb-4">Boutiques</p>
                <div className="flex gap-3 overflow-x-auto pb-1 -mx-1 px-1">
                  {shops.map((s) => (
                    <Link
                      key={s.id}
                      to={ROUTES.SHOP(s)}
                      className="flex items-center gap-3 border border-stone-200 rounded-full pl-2 pr-5 py-2 shrink-0 hover:border-stone-900 transition-colors"
                    >
                      <span className="w-9 h-9 rounded-full bg-accent-100 flex items-center justify-center shrink-0 overflow-hidden">
                        {s.logo_url ? (
                          <img src={resolveTenantImageUrl(s.logo_url)} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <Store size={14} strokeWidth={1.5} className="text-accent-600" />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-stone-900 truncate max-w-[180px]">{s.name}</span>
                        <span className="block text-[11px] text-stone-400 truncate max-w-[180px]">
                          {(s.categories ?? []).slice(0, 2).join(" · ") || "Boutique"}
                        </span>
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {products.length > 0 && approximate && (
              <p className="text-sm text-stone-500 mb-6">
                Aucun article ne correspond exactement à «&nbsp;{q}&nbsp;». Voici les plus proches :
              </p>
            )}

            {products.length > 0 && (
            <div className="flex justify-end mb-6 sm:mb-8">
              <SortSelect value={listing.sort} onChange={listing.setSort} options={SEARCH_SORT_OPTIONS} />
            </div>
            )}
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
