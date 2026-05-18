import { useState, useEffect, useMemo } from "react";
import { Link, useParams, Navigate, useNavigate } from "react-router-dom";
import { useQuery, useQueries } from "@tanstack/react-query";
import { Package, ShoppingBag, X, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { categoryApi } from "../lib/api/category.api";
import { productApi } from "../lib/api/product.api";
import { useAddToCart } from "../hooks/useCart";
import { ROUTES } from "../constants/routes";
import { formatPrice } from "../utils/formatPrice";
import { toSlug } from "../utils/toSlug";
import { cn } from "../utils/cn";
import WishlistButton from "../components/ui/WishlistButton";

// ─── Helpers ──────────────────────────────────────────────────────────────────

const isHexColor = (v) => /^#[0-9A-Fa-f]{3,6}$/.test(v);

// ─── Product card ──────────────────────────────────────────────────────────────

function ProductCard({ product }) {
  const navigate = useNavigate();
  const addToCart = useAddToCart();
  const shopSlug = product.tenant_name ? toSlug(product.tenant_name) : "boutique";
  const productUrl = ROUTES.PRODUCT(shopSlug, product.id);
  const isLowStock = product.stock > 0 && product.stock <= 5;
  const hasVariants =
    product.attributes && typeof product.attributes === "object"
      ? Object.keys(product.attributes).length > 0
      : false;

  const handleQuickAdd = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (hasVariants) { navigate(productUrl); return; }
    addToCart.mutate({ product_id: product.id, qty: 1 }, {
      onSuccess: () => {
        toast.success(`${product.title} ajouté au panier`, {
          action: { label: "Voir le panier", onClick: () => navigate(ROUTES.CART) },
        });
      },
    });
  };

  return (
    <div className="group">
      <div className="relative aspect-[3/4] bg-stone-100 overflow-hidden mb-3">
        <Link to={productUrl} className="block w-full h-full">
          {product.main_image ? (
            <img
              src={product.main_image}
              alt={product.title}
              className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Package size={20} strokeWidth={1} className="text-stone-300" />
            </div>
          )}
        </Link>

        {isLowStock && (
          <div className="absolute top-2 left-2 pointer-events-none">
            <span className="bg-stone-900 text-white text-[9px] tracking-[0.15em] uppercase px-2 py-0.5 font-semibold">
              Dernières pièces
            </span>
          </div>
        )}

        <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          <WishlistButton product={product} />
        </div>

        <div className="absolute inset-x-0 bottom-0 translate-y-full group-hover:translate-y-0 transition-transform duration-300 ease-out">
          <button
            onClick={handleQuickAdd}
            className="w-full flex items-center justify-center gap-2 bg-white/95 backdrop-blur-sm py-3 text-[10px] tracking-[0.2em] uppercase font-semibold text-stone-900 hover:bg-stone-900 hover:text-white transition-colors duration-200"
          >
            <ShoppingBag size={12} strokeWidth={1.5} />
            {hasVariants ? "Choisir les options" : "Ajouter au panier"}
          </button>
        </div>
      </div>

      <p className="text-[10px] text-accent-500 uppercase tracking-widest mb-1">
        {product.tenant_name}
      </p>
      <Link to={productUrl} className="block">
        <p className="text-sm font-medium text-stone-900 truncate hover:underline underline-offset-2">
          {product.title}
        </p>
      </Link>
      <p className="text-sm text-stone-500 mt-0.5">
        {formatPrice(parseFloat(product.price), product.currency ?? "CAD")}
      </p>
    </div>
  );
}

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

// ─── Filter bar ───────────────────────────────────────────────────────────────

function FilterBar({ filterOptions, activeFilters, onToggle, onClear }) {
  const hasActive = Object.values(activeFilters).some((s) => s.size > 0);
  const [open, setOpen] = useState(false);

  if (filterOptions.length === 0) return null;

  return (
    <div className="mb-10">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 text-xs text-stone-500 hover:text-stone-900 transition-colors mb-3 sm:hidden"
      >
        <SlidersHorizontal size={12} strokeWidth={1.5} />
        Filtrer
        {hasActive && (
          <span className="bg-stone-900 text-white text-[9px] px-1.5 py-0.5 rounded-full">
            {Object.values(activeFilters).reduce((acc, s) => acc + s.size, 0)}
          </span>
        )}
      </button>

      <div className={cn("flex flex-wrap items-start gap-6", !open && "hidden sm:flex")}>
        {filterOptions.map(({ name, type, values }) => (
          <div key={name} className="flex items-start gap-3">
            <span className="text-xs font-medium text-stone-500 shrink-0 pt-1">{name}</span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {values.map((value) => {
                const isActive = activeFilters[name]?.has(value);
                if (type === "color" && isHexColor(value)) {
                  return (
                    <button
                      key={value}
                      onClick={() => onToggle(name, value)}
                      title={value}
                      style={{ backgroundColor: value }}
                      className={cn(
                        "w-6 h-6 rounded-full border-2 transition-all duration-150",
                        isActive ? "border-stone-900 scale-110 shadow-sm" : "border-stone-200 hover:border-stone-500"
                      )}
                    />
                  );
                }
                return (
                  <button
                    key={value}
                    onClick={() => onToggle(name, value)}
                    className={cn(
                      "px-2.5 py-1 text-xs border transition-colors",
                      isActive
                        ? "border-stone-900 bg-stone-900 text-white"
                        : "border-stone-200 text-stone-600 hover:border-stone-500 hover:text-stone-900"
                    )}
                  >
                    {value}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {hasActive && (
          <button
            onClick={onClear}
            className="flex items-center gap-1 text-xs text-stone-400 hover:text-stone-900 transition-colors pt-0.5"
          >
            <X size={11} strokeWidth={1.5} />
            Réinitialiser
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function CategoryPage() {
  const { slug } = useParams();
  const [selectedSubcatId, setSelectedSubcatId] = useState(null);
  const [activeFilters,    setActiveFilters]    = useState({});

  // Réinitialiser au changement de catégorie
  useEffect(() => {
    setSelectedSubcatId(null);
    setActiveFilters({});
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

  // IDs à fetcher : catégorie courante + toutes ses sous-catégories
  const allCategoryIds = apiCat
    ? [apiCat.id, ...subcategories.map((c) => c.id)]
    : [];

  // Requêtes parallèles
  const productQueries = useQueries({
    queries: allCategoryIds.map((id) => ({
      queryKey: ["category-products", id],
      queryFn: () => productApi.getAll({ category_id: id, limit: 60, status: "ACTIVE" }),
      enabled: !!id,
      staleTime: 2 * 60 * 1000,
    })),
  });

  const isLoading = allCategoryIds.length === 0 || productQueries.some((q) => q.isLoading);

  // Map catId → produits
  const productsByCatId = {};
  allCategoryIds.forEach((id, i) => {
    const d = productQueries[i]?.data;
    productsByCatId[id] = Array.isArray(d) ? d : d?.data ?? [];
  });

  // Tous les produits fusionnés et dédupliqués
  const allProducts = Object.values(productsByCatId)
    .flat()
    .filter((p, i, arr) => arr.findIndex((x) => x.id === p.id) === i);

  // Produits selon l'onglet sélectionné
  const tabProducts = selectedSubcatId
    ? (productsByCatId[selectedSubcatId] ?? [])
    : allProducts;

  // ── Filtres attributs ─────────────────────────────────────────────────────

  const filterOptions = useMemo(() => {
    if (isLoading) return [];
    const opts = {};
    allProducts.forEach((p) => {
      if (!Array.isArray(p.attributes)) return;
      p.attributes.forEach(({ name, type, values }) => {
        if (!name || !Array.isArray(values)) return;
        if (!opts[name]) opts[name] = { values: new Set(), type: type || "other" };
        values.forEach((v) => opts[name].values.add(String(v)));
      });
    });
    return Object.entries(opts).map(([name, { values, type }]) => ({
      name, type, values: [...values].sort(),
    }));
  }, [isLoading, allProducts.length]); // eslint-disable-line

  const toggleFilter = (attrName, value) => {
    setActiveFilters((prev) => {
      const current = new Set(prev[attrName] ?? []);
      if (current.has(value)) current.delete(value);
      else current.add(value);
      return { ...prev, [attrName]: new Set(current) };
    });
  };

  const clearFilters = () => setActiveFilters({});
  const hasActiveFilters = Object.values(activeFilters).some((s) => s.size > 0);

  const filteredProducts = hasActiveFilters
    ? tabProducts.filter((p) =>
        Object.entries(activeFilters).every(([name, selectedValues]) => {
          if (!selectedValues.size) return true;
          if (!Array.isArray(p.attributes)) return false;
          const attr = p.attributes.find((a) => a.name === name);
          if (!attr || !Array.isArray(attr.values)) return false;
          return [...selectedValues].some((v) => attr.values.includes(v));
        })
      )
    : tabProducts;

  const showTabs = subcategories.length > 0;

  if (cats.length > 0 && !apiCat) return <Navigate to={ROUTES.HOME} replace />;

  return (
    <div className="min-h-screen bg-white">

      {/* ── Onglets sous-catégories (filtre client-side) ─────────────────── */}
      {showTabs && (
        <div className="sticky top-16 z-40 bg-white/95 backdrop-blur-sm border-b border-stone-100">
          <div className="max-w-7xl mx-auto px-6">
            <div
              className="flex items-center gap-1 overflow-x-auto"
              style={{ scrollbarWidth: "none" }}
            >
              {/* Tous */}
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

              {/* Une sous-catégorie par bouton */}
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
      <div className="max-w-7xl mx-auto px-6 py-12">

        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-xs text-stone-400 mb-8">
          <Link to={ROUTES.HOME} className="hover:text-stone-900 transition-colors">
            Accueil
          </Link>
          {parentCat && (
            <>
              <span>/</span>
              <Link
                to={ROUTES.CATEGORY(toSlug(parentCat.name))}
                className="hover:text-stone-900 transition-colors"
              >
                {parentCat.name}
              </Link>
            </>
          )}
          <span>/</span>
          <span className="text-stone-600">{apiCat?.name ?? slug}</span>
        </nav>

        {/* En-tête */}
        <div className="flex items-end justify-between border-b border-stone-100 pb-8 mb-12">
          <div>
            <p className="text-[11px] tracking-[0.3em] uppercase text-accent-500 mb-2">
              {parentCat ? parentCat.name : "Catalogue"}
            </p>
            <h1 className="text-5xl font-serif font-light text-stone-900 tracking-tight">
              {apiCat?.name ?? slug}
            </h1>
          </div>
          {!isLoading && (
            <p className="text-xs text-stone-400 mb-1">
              {filteredProducts.length} produit{filteredProducts.length !== 1 ? "s" : ""}
              {(selectedSubcatId || hasActiveFilters) && allProducts.length !== filteredProducts.length && (
                <span className="text-stone-300"> / {allProducts.length}</span>
              )}
            </p>
          )}
        </div>

        {/* Filtres attributs */}
        {!isLoading && (
          <FilterBar
            filterOptions={filterOptions}
            activeFilters={activeFilters}
            onToggle={toggleFilter}
            onClear={clearFilters}
          />
        )}

        {/* Grille produits */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-5 gap-y-10">
          {isLoading
            ? Array.from({ length: 12 }).map((_, i) => <ProductSkeleton key={i} />)
            : filteredProducts.length === 0
            ? (
              <div className="col-span-full flex flex-col items-center justify-center py-20 text-center">
                <Package size={36} strokeWidth={1} className="text-stone-200 mb-4" />
                <p className="text-sm font-medium text-stone-900 mb-1">
                  {hasActiveFilters
                    ? "Aucun produit ne correspond à ces filtres"
                    : "Aucun produit dans cette catégorie"}
                </p>
                {hasActiveFilters ? (
                  <button
                    onClick={clearFilters}
                    className="text-xs text-accent-500 hover:text-accent-600 transition-colors mt-2 underline underline-offset-2"
                  >
                    Réinitialiser les filtres
                  </button>
                ) : (
                  <p className="text-xs text-stone-400">
                    Revenez bientôt, le catalogue s'enrichit régulièrement.
                  </p>
                )}
              </div>
            )
            : filteredProducts.map((p) => <ProductCard key={p.id} product={p} />)
          }
        </div>
      </div>
    </div>
  );
}
