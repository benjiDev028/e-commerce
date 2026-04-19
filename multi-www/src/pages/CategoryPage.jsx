import { Link, useParams, Navigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Package } from "lucide-react";
import { categoryApi } from "../lib/api/category.api";
import { productApi } from "../lib/api/product.api";
import { ROUTES } from "../constants/routes";
import { formatPrice } from "../utils/formatPrice";
import { toSlug } from "../utils/toSlug";
import { cn } from "../utils/cn";
import WishlistButton from "../components/ui/WishlistButton";

// ─── Product card ──────────────────────────────────────────────────────────────

function ProductCard({ product }) {
  const shopSlug = product.tenant_name ? toSlug(product.tenant_name) : "boutique";
  return (
    <Link to={ROUTES.PRODUCT(shopSlug, product.id)} className="group block">
      <div className="aspect-[3/4] overflow-hidden bg-stone-100 mb-3 relative">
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
        <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
          <WishlistButton product={product} />
        </div>
      </div>
      <p className="text-[11px] text-stone-400 uppercase tracking-widest mb-1">
        {product.tenant_name}
      </p>
      <p className="text-sm font-medium text-stone-900 truncate">{product.title}</p>
      <p className="text-sm text-stone-500 mt-0.5">
        {formatPrice(parseFloat(product.price), product.currency ?? "CAD")}
      </p>
    </Link>
  );
}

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

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function CategoryPage() {
  const { slug } = useParams();

  // Toujours appeler les hooks en premier
  const { data: apiCategories = [] } = useQuery({
    queryKey: ["nav-categories"],
    queryFn: categoryApi.getAll,
    staleTime: 10 * 60 * 1000,
  });

  const cats = Array.isArray(apiCategories) ? apiCategories : apiCategories?.data ?? [];
  const apiCat = cats.find((c) => toSlug(c.name) === slug);

  const { data: productsData, isLoading } = useQuery({
    queryKey: ["category-products", apiCat?.id],
    queryFn: () => productApi.getAll({ category_id: apiCat.id, limit: 60, status: "ACTIVE" }),
    enabled: !!apiCat?.id,
    staleTime: 2 * 60 * 1000,
  });

  // Redirection si catégorie introuvable (après chargement)
  if (cats.length > 0 && !apiCat) return <Navigate to={ROUTES.HOME} replace />;

  const products = Array.isArray(productsData) ? productsData : productsData?.data ?? [];

  // Sous-catégories directes de cette catégorie
  const subcategories = cats.filter((c) => c.parent_id === apiCat?.id);

  // Catégorie parente (si on est sur une sous-catégorie)
  const parentCat = apiCat?.parent_id
    ? cats.find((c) => c.id === apiCat.parent_id)
    : null;

  // Onglets à afficher :
  // — Si catégorie parente : afficher les frères + "Tout" vers le parent
  // — Si catégorie racine avec enfants : afficher "Tout" (actif) + enfants
  const isChild = !!apiCat?.parent_id;
  const tabParent = isChild ? parentCat : apiCat;
  const tabChildren = cats.filter((c) => c.parent_id === tabParent?.id);
  const showTabs = tabChildren.length > 0;

  return (
    <div>
      {/* ── Onglets sous-catégories sticky ──────────────────────────────── */}
      {showTabs && (
        <div className="sticky top-16 z-40 bg-white/95 backdrop-blur-sm border-b border-stone-100">
          <div className="max-w-6xl mx-auto px-6">
            <div
              className="flex items-center gap-1 overflow-x-auto py-3"
              style={{ scrollbarWidth: "none" }}
            >
              {/* "Tout" → catégorie parente */}
              <Link
                to={ROUTES.CATEGORY(toSlug(tabParent?.name ?? ""))}
                className={cn(
                  "shrink-0 px-4 py-1.5 text-xs font-medium transition-colors",
                  !isChild
                    ? "bg-stone-900 text-white"
                    : "text-stone-500 hover:text-stone-900 hover:bg-stone-50"
                )}
              >
                Tout
              </Link>

              {/* Enfants / frères */}
              {tabChildren.map((tab) => (
                <Link
                  key={tab.id}
                  to={ROUTES.CATEGORY(toSlug(tab.name))}
                  className={cn(
                    "shrink-0 px-4 py-1.5 text-xs font-medium transition-colors",
                    tab.id === apiCat?.id
                      ? "bg-stone-900 text-white"
                      : "text-stone-500 hover:text-stone-900 hover:bg-stone-50"
                  )}
                >
                  {tab.name}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Contenu ─────────────────────────────────────────────────────── */}
      <div className="max-w-6xl mx-auto px-6 py-12">

        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-xs text-stone-400 mb-4">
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

        <h1 className="text-3xl font-light text-stone-900 tracking-wide">
          {apiCat?.name ?? slug}
        </h1>
        {!isLoading && (
          <p className="text-xs text-stone-400 mt-2 mb-10">
            {products.length} produit{products.length !== 1 ? "s" : ""}
          </p>
        )}

        {/* Grille produits */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-5 gap-y-10">
          {isLoading || !apiCat
            ? Array.from({ length: 12 }).map((_, i) => <ProductSkeleton key={i} />)
            : products.length === 0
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
            : products.map((p) => <ProductCard key={p.id} product={p} />)
          }
        </div>
      </div>
    </div>
  );
}
