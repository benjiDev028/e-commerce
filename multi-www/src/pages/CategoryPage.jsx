import { useState, useEffect } from "react";
import { Link, useParams, Navigate, useNavigate } from "react-router-dom";
import { useQuery, useQueries } from "@tanstack/react-query";
import { Package, ShoppingBag, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { categoryApi } from "../lib/api/category.api";
import { productApi } from "../lib/api/product.api";
import { useAddToCart } from "../hooks/useCart";
import { ROUTES } from "../constants/routes";
import { formatPrice } from "../utils/formatPrice";
import { toSlug } from "../utils/toSlug";
import { cn } from "../utils/cn";
import { thumbnailProps } from "../utils/resolveImageUrl";
import WishlistButton from "../components/ui/WishlistButton";

import imgMode    from "../assets/images/categories/Mode.png";
import imgMaison  from "../assets/images/categories/Maison.png";
import imgElec    from "../assets/images/categories/Electronique.png";
import imgBeaute  from "../assets/images/categories/Beaute.png";
import imgSport   from "../assets/images/categories/Sport.png";
import imgLivre   from "../assets/images/categories/Livre.png";
import imgAlim    from "../assets/images/categories/Alimentation.png";
import imgJouet   from "../assets/images/categories/Jouet.png";
import Seo from "../components/common/Seo";

const CATEGORY_IMAGES = {
  mode: imgMode, maison: imgMaison, electronique: imgElec,
  beaute: imgBeaute, sport: imgSport, livres: imgLivre,
  alimentation: imgAlim, jouets: imgJouet,
};

// ─── Product card ──────────────────────────────────────────────────────────────

function ProductCard({ product }) {
  const navigate = useNavigate();
  const addToCart = useAddToCart();
  const productUrl = ROUTES.PRODUCT(product);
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
      <div className="relative aspect-[3/4] bg-stone-100 overflow-hidden mb-3 rounded-2xl shadow-sm transition-shadow duration-300 group-hover:shadow-lg group-hover:shadow-black/5">
        <Link to={productUrl} className="block w-full h-full">
          {product.main_image ? (
            <img
              {...thumbnailProps(product.main_image)}
              alt={product.title}
              loading="lazy"
              decoding="async"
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
            <span className="rounded-full bg-stone-900/85 backdrop-blur-sm text-white text-[9px] tracking-[0.15em] uppercase px-3 py-1 font-semibold shadow-sm">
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
        {formatPrice(parseFloat(product.price), product.currency ?? "USD")}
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

  const showTabs = subcategories.length > 0;

  if (cats.length > 0 && !apiCat) return <Navigate to={ROUTES.HOME} replace />;

  const categoryImage = CATEGORY_IMAGES[slug] ?? null;
  const parentSlug = parentCat ? toSlug(parentCat.name) : null;

  return (
    <div className="min-h-screen bg-white">
      {apiCat && (
        <Seo
          title={parentCat ? `${apiCat.name} — ${parentCat.name}` : apiCat.name}
          description={`${apiCat.name} : découvrez les articles des boutiques indépendantes sur Zariha. Paiement Mobile Money ou à la livraison.`}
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
                {tabProducts.length} produit{tabProducts.length !== 1 ? "s" : ""}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ── Onglets sous-catégories (filtre client-side) ─────────────────── */}
      {showTabs && (
        <div className="sticky top-24 z-40 bg-white/95 backdrop-blur-sm border-b border-stone-100">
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
      </div>
    </div>
  );
}
