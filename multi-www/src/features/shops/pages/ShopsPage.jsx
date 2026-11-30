import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Store, ArrowRight, Package } from "lucide-react";
import { shopApi } from "../../../lib/api/shop.api";
import { ROUTES } from "../../../constants/routes";
import { cn } from "../../../utils/cn";
import { resolveTenantImageUrl } from "../../../utils/resolveImageUrl";
import { SHOP_CATEGORIES } from "../../../constants/shopCategories";
import Seo from "../../../components/common/Seo";

const FILTERS = ["Tous", ...SHOP_CATEGORIES];

// ─── Skeletons ────────────────────────────────────────────────────────────────

function ShopSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="aspect-[4/3] bg-stone-100 mb-4" />
      <div className="h-2.5 bg-stone-100 w-1/4 mb-2" />
      <div className="h-4 bg-stone-100 w-2/3 mb-1.5" />
      <div className="h-3 bg-stone-100 w-1/2" />
    </div>
  );
}

// ─── Shop Card ────────────────────────────────────────────────────────────────

function ShopCard({ shop, productCount }) {
  return (
    <Link to={ROUTES.SHOP(shop)} className="group block">
      {/* Image / placeholder éditorial */}
      <div className="aspect-[4/3] bg-stone-100 overflow-hidden mb-4 relative rounded-2xl shadow-sm transition-shadow duration-300 group-hover:shadow-xl group-hover:shadow-black/10">
        {shop.banner_url || shop.banner_image || shop.cover_image ? (
          <img
            src={resolveTenantImageUrl(shop.banner_url ?? shop.banner_image ?? shop.cover_image)}
            alt={shop.name}
            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
        ) : (
          <div className="w-full h-full bg-stone-100 flex items-center justify-center transition-colors group-hover:bg-stone-200">
            <Store size={24} strokeWidth={1} className="text-stone-300" />
          </div>
        )}

        {/* Badge catégorie */}
        {shop.categories?.[0] && (
          <span className="absolute top-3 left-3 text-[10px] tracking-[0.2em] uppercase bg-white/90 backdrop-blur-sm text-stone-700 px-3 py-1 rounded-full ring-1 ring-stone-900/5">
            {shop.categories[0]}
          </span>
        )}
      </div>

      {/* Infos */}
      <p className="text-[10px] tracking-[0.3em] uppercase text-accent-500 mb-1.5">
        {shop.categories?.[0] ?? "Boutique"}
      </p>
      <h3 className="text-sm font-medium text-stone-900 mb-1 group-hover:underline underline-offset-2 transition-all">
        {shop.name ?? shop.tenant_name}
      </h3>
      {shop.description && (
        <p className="text-xs text-stone-400 line-clamp-2 leading-relaxed">
          {shop.description}
        </p>
      )}
      <div className="flex items-center justify-between mt-3">
        {productCount != null && (
          <span className="inline-flex items-center gap-1.5 text-[11px] text-stone-500">
            <Package size={11} strokeWidth={1.5} className="text-accent-500" />
            {productCount} produit{productCount > 1 ? "s" : ""}
          </span>
        )}
        <span className="inline-flex items-center gap-1.5 text-[11px] text-stone-500 group-hover:text-accent-600 transition-colors tracking-wide">
          Visiter <ArrowRight size={11} strokeWidth={1.5} />
        </span>
      </div>
    </Link>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ShopsPage() {
  const [activeFilter, setActiveFilter] = useState("Tous");

  // Toutes les boutiques actives (sans filtre — le filtre se fait côté client)
  const { data: allData, isLoading: shopsLoading } = useQuery({
    queryKey: ["shops"],
    queryFn: () => shopApi.getAll(),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  // Tenant IDs ayant des produits dans la catégorie sélectionnée
  const { data: filteredIds, isLoading: idsLoading } = useQuery({
    queryKey: ["shop-category-ids", activeFilter],
    queryFn: () => shopApi.getTenantIdsByCategory(activeFilter),
    enabled: activeFilter !== "Tous",
    staleTime: 2 * 60 * 1000,
    retry: 1,
  });

  const isLoading = shopsLoading || (activeFilter !== "Tous" && idsLoading);

  const shops = useMemo(() => {
    const allShops = Array.isArray(allData) ? allData : allData?.data ?? [];
    if (activeFilter === "Tous") return allShops;
    if (!filteredIds) return [];
    const idSet = new Set(filteredIds);
    return allShops.filter((s) => idSet.has(s.id));
  }, [allData, filteredIds, activeFilter]);

  // Comptes réels de produits par boutique (une seule requête groupée)
  const allIds = useMemo(
    () => (Array.isArray(allData) ? allData : allData?.data ?? []).map((s) => s.id),
    [allData]
  );
  const { data: counts } = useQuery({
    queryKey: ["shops-product-counts", allIds],
    queryFn:  () => shopApi.getProductCounts(allIds),
    enabled:  allIds.length > 0,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  return (
    <div className="min-h-screen bg-white">
      <Seo
        title="Boutiques en ligne de Kinshasa et de RDC"
        description="Toutes les boutiques de Zariha : créateurs, commerçants et artisans de Kinshasa et de RDC réunis sur une seule plateforme. Paiement Mobile Money ou carte."
        path={ROUTES.SHOPS}
      />

      {/* ── En-tête éditorial ────────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 sm:pt-12 pb-10 sm:pb-12 border-b border-stone-100">
        <p className="text-[11px] tracking-[0.3em] uppercase text-accent-500 mb-3">
          Marketplace
        </p>
        <div className="flex items-end justify-between gap-6">
          <h1 className="text-3xl sm:text-5xl font-serif font-light text-stone-900 tracking-tight">
            Toutes les boutiques
          </h1>
          <p className="text-xs text-stone-400 mb-1 hidden md:block">
            {isLoading ? "—" : `${shops.length} boutique${shops.length !== 1 ? "s" : ""}`}
          </p>
        </div>
      </div>

      {/* ── Filtres ──────────────────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <div className="flex items-center gap-1 border-b border-stone-100 overflow-x-auto pb-0">
          {FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setActiveFilter(f)}
              className={cn(
                "shrink-0 px-5 py-3 text-xs tracking-wide transition-colors border-b-2 -mb-px",
                activeFilter === f
                  ? "border-accent-500 text-accent-600 font-medium"
                  : "border-transparent text-stone-400 hover:text-stone-700"
              )}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* ── Grille ───────────────────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-16 sm:pb-24">
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-12">
            {Array.from({ length: 8 }).map((_, i) => <ShopSkeleton key={i} />)}
          </div>
        ) : shops.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-32 text-center">
            <Store size={40} strokeWidth={1} className="text-stone-200 mb-4" />
            <p className="text-sm font-medium text-stone-900 mb-1">Aucune boutique</p>
            <p className="text-xs text-stone-400">
              {activeFilter !== "Tous"
                ? `Aucune boutique dans la catégorie « ${activeFilter} » pour le moment.`
                : "Aucune boutique disponible pour le moment."}
            </p>
            {activeFilter !== "Tous" && (
              <button
                onClick={() => setActiveFilter("Tous")}
                className="mt-6 text-xs text-stone-900 border border-stone-900 px-6 py-2.5 rounded-full hover:bg-stone-900 hover:text-white transition-colors duration-300"
              >
                Voir toutes les boutiques
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-12">
            {shops.map((shop) => (
              <ShopCard key={shop.id ?? shop.slug} shop={shop} productCount={counts?.[shop.id]} />
            ))}
          </div>
        )}
      </div>

    </div>
  );
}
