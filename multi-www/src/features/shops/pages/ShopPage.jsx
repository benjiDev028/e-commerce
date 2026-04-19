import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Store, Package } from "lucide-react";
import { shopApi } from "../../../lib/api/shop.api";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { toSlug } from "../../../utils/toSlug";
import { cn } from "../../../utils/cn";
import WishlistButton from "../../../components/ui/WishlistButton";

// ─── Product card ──────────────────────────────────────────────────────────────

function ProductCard({ product, shopSlug }) {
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
        {product.category?.name}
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

export default function ShopPage() {
  const { shopSlug } = useParams();

  const { data: shop, isLoading: shopLoading } = useQuery({
    queryKey: ["shop", shopSlug],
    queryFn: () => shopApi.getBySlug(shopSlug),
    retry: 1,
  });

  const { data: productsData, isLoading: productsLoading } = useQuery({
    queryKey: ["shop-products", shopSlug],
    queryFn: () => shopApi.getProducts(shopSlug, { limit: 50 }),
    retry: 1,
  });

  const products = Array.isArray(productsData)
    ? productsData
    : productsData?.data ?? [];

  const shopName = shop?.name ?? shop?.tenant_name ?? shopSlug;

  return (
    <div className="max-w-6xl mx-auto px-6 py-12">
      {/* Header boutique */}
      <div className="flex items-center gap-5 mb-12 pb-10 border-b border-stone-100">
        <div className="w-16 h-16 bg-stone-100 flex items-center justify-center shrink-0">
          {shopLoading ? (
            <div className="w-16 h-16 bg-stone-100 animate-pulse" />
          ) : (
            <Store size={22} strokeWidth={1.5} className="text-stone-400" />
          )}
        </div>
        <div>
          {shopLoading ? (
            <div className="animate-pulse space-y-2">
              <div className="h-6 bg-stone-100 rounded w-40" />
              <div className="h-3 bg-stone-100 rounded w-60" />
            </div>
          ) : (
            <>
              <h1 className="text-xl font-light text-stone-900 tracking-wide">{shopName}</h1>
              {shop?.description && (
                <p className="text-xs text-stone-400 mt-1 max-w-lg leading-relaxed">{shop.description}</p>
              )}
              <p className="text-xs text-stone-400 mt-1">
                {products.length} produit{products.length > 1 ? "s" : ""}
              </p>
            </>
          )}
        </div>
      </div>

      {/* Grille produits */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-5 gap-y-10">
        {productsLoading
          ? Array.from({ length: 8 }).map((_, i) => <ProductSkeleton key={i} />)
          : products.length === 0
          ? (
            <div className="col-span-full flex flex-col items-center justify-center py-20 text-center">
              <Package size={36} strokeWidth={1} className="text-stone-200 mb-4" />
              <p className="text-sm font-medium text-stone-900 mb-1">Aucun produit pour l'instant</p>
              <p className="text-xs text-stone-400">Cette boutique n'a pas encore de produits.</p>
            </div>
          )
          : products.map((p) => (
            <ProductCard key={p.id} product={p} shopSlug={shopSlug} />
          ))
        }
      </div>
    </div>
  );
}
