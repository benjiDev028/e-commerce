import { useEffect } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Store, Package, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { shopApi } from "../../../lib/api/shop.api";
import { ROUTES } from "../../../constants/routes";
import { parseShopId, shopSegment, toSlug } from "../../../utils/toSlug";
import { formatPrice } from "../../../utils/formatPrice";
import { resolveTenantImageUrl, thumbnailProps } from "../../../utils/resolveImageUrl";
import { useAddToCart } from "../../../hooks/useCart";
import WishlistButton from "../../../components/ui/WishlistButton";
import Seo from "../../../components/common/Seo";

// ─── Product card ──────────────────────────────────────────────────────────────

function ProductCard({ product }) {
  const navigate = useNavigate();
  const addToCart = useAddToCart();
  const productUrl = ROUTES.PRODUCT(product);
  const isLowStock = product.stock > 0 && product.stock <= 5;
  const isNew = product.created_at
    ? (Date.now() - new Date(product.created_at).getTime()) < 30 * 24 * 60 * 60 * 1000
    : false;
  const hasVariants = product.attributes?.length > 0;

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
      {/* Image */}
      <div className="relative aspect-[3/4] bg-stone-100 overflow-hidden mb-3">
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

        {/* Badges */}
        <div className="absolute top-2 left-2 flex flex-col gap-1 pointer-events-none">
          {isNew && (
            <span className="bg-accent-500 text-white text-[9px] tracking-[0.2em] uppercase px-2 py-0.5 font-semibold">
              Nouveau
            </span>
          )}
          {isLowStock && (
            <span className="bg-stone-900 text-white text-[9px] tracking-[0.15em] uppercase px-2 py-0.5 font-semibold">
              Dernières pièces
            </span>
          )}
        </div>

        {/* Wishlist */}
        <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          <WishlistButton product={product} />
        </div>

        {/* Quick-add — slide du bas */}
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

      {/* Infos */}
      <p className="text-[10px] text-accent-500 uppercase tracking-widest mb-1">
        {product.category?.name}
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
      <div className="h-2.5 bg-stone-100 rounded w-1/4 mb-2" />
      <div className="h-4 bg-stone-100 rounded w-3/4 mb-1.5" />
      <div className="h-3 bg-stone-100 rounded w-1/3" />
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ShopPage() {
  const { shopSlug } = useParams();
  const navigate = useNavigate();
  const idInUrl = parseShopId(shopSlug);

  // Ancienne adresse par nom (/shops/mama-sarah) : on retrouve la boutique dans la liste publique
  const { data: shopsByName } = useQuery({
    queryKey: ["shops-public"],
    queryFn: shopApi.getAll,
    enabled: Number.isNaN(idInUrl),
  });
  const tenantId = Number.isNaN(idInUrl)
    ? (shopsByName?.data ?? shopsByName ?? []).find?.((s) => toSlug(s.name) === shopSlug)?.id
    : idInUrl;

  const { data: shop, isLoading: shopLoading } = useQuery({
    queryKey: ["shop", tenantId],
    queryFn: () => shopApi.getById(tenantId),
    enabled: tenantId != null,
    retry: 1,
  });

  const { data: productsData, isLoading: productsLoading } = useQuery({
    queryKey: ["shop-products", tenantId],
    queryFn: () => shopApi.getProducts(tenantId, { limit: 50 }),
    enabled: tenantId != null,
    retry: 1,
  });

  const products = Array.isArray(productsData)
    ? productsData
    : productsData?.data ?? [];

  const shopName = shop?.name ?? shop?.tenant_name ?? shopSlug;

  // Adresse lisible : /shops/12 ou /shops/mama-sarah → /shops/12-mama-sarah
  useEffect(() => {
    if (shop?.id && shopSegment(shop.id, shopName) !== shopSlug) {
      navigate(ROUTES.SHOP({ id: shop.id, name: shopName }), { replace: true });
    }
  }, [shop?.id, shopName, shopSlug, navigate]);

  return (
    <div className="min-h-screen bg-white">
      {shop?.id && (
        <Seo
          title={shopName}
          description={shop.description || `${shopName} : découvrez tous les articles de la boutique sur Zariha.`}
          path={ROUTES.SHOP({ id: shop.id, name: shopName })}
        />
      )}

      {/* ── Bandeau éditorial boutique ───────────────────────────────────── */}
      <div className="relative bg-stone-100 overflow-hidden">
        {shop?.banner_url || shop?.banner_image || shop?.cover_image ? (
          <img
            src={resolveTenantImageUrl(shop.banner_url ?? shop.banner_image ?? shop.cover_image)}
            alt={shopName}
            className="w-full h-56 md:h-72 object-cover"
          />
        ) : (
          <div className="h-40 md:h-56 bg-stone-100" />
        )}
        <div className="absolute inset-0 bg-black/20" />
      </div>

      {/* ── Identité boutique ────────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="border-b border-stone-100 py-6 sm:py-8 flex items-end gap-4 sm:gap-6">
          {/* Avatar */}
          <div className="w-14 h-14 bg-white border border-stone-200 flex items-center justify-center shrink-0 -mt-7 shadow-sm overflow-hidden">
            {shopLoading ? (
              <div className="w-14 h-14 bg-stone-100 animate-pulse" />
            ) : shop?.logo_url ? (
              <img src={resolveTenantImageUrl(shop.logo_url)} alt={shopName} className="w-full h-full object-cover" />
            ) : (
              <Store size={18} strokeWidth={1.5} className="text-stone-400" />
            )}
          </div>

          {/* Infos */}
          <div className="flex-1 min-w-0 pb-1">
            {shopLoading ? (
              <div className="animate-pulse space-y-2">
                <div className="h-6 bg-stone-100 w-48" />
                <div className="h-3 bg-stone-100 w-72" />
              </div>
            ) : (
              <>
                <h1 className="text-3xl font-serif font-light text-stone-900">{shopName}</h1>
                {shop?.description && (
                  <p className="text-xs text-stone-400 mt-1.5 max-w-lg leading-relaxed">
                    {shop.description}
                  </p>
                )}
                {shop?.categories?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {shop.categories.map((cat) => (
                      <span key={cat} className="text-[10px] tracking-[0.15em] uppercase bg-stone-100 text-stone-600 px-2 py-0.5">
                        {cat}
                      </span>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Compteur */}
          {!productsLoading && (
            <p className="text-xs text-stone-400 shrink-0 pb-1">
              {products.length} produit{products.length !== 1 ? "s" : ""}
            </p>
          )}
        </div>
      </div>

      {/* ── Grille produits ──────────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-3 sm:gap-x-5 gap-y-8 sm:gap-y-10">
          {productsLoading
            ? Array.from({ length: 8 }).map((_, i) => <ProductSkeleton key={i} />)
            : products.length === 0
            ? (
              <div className="col-span-full flex flex-col items-center justify-center py-24 text-center">
                <Package size={36} strokeWidth={1} className="text-stone-200 mb-4" />
                <p className="text-sm font-medium text-stone-900 mb-1">Aucun produit pour l'instant</p>
                <p className="text-xs text-stone-400">Cette boutique n'a pas encore de produits.</p>
              </div>
            )
            : products.map((p) => (
              <ProductCard key={p.id} product={{ tenant_id: tenantId, tenant_name: shopName, ...p }} />
            ))
          }
        </div>
      </div>
    </div>
  );
}
