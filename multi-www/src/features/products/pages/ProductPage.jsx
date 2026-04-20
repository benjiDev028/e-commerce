import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Package, Minus, Plus, ShoppingBag, AlertTriangle } from "lucide-react";
import { productApi } from "../../../lib/api/product.api";
import { useCartStore } from "../../../store/cartStore";
import { formatPrice } from "../../../utils/formatPrice";
import { toSlug } from "../../../utils/toSlug";
import { ROUTES } from "../../../constants/routes";
import { cn } from "../../../utils/cn";
import WishlistButton from "../../../components/ui/WishlistButton";
import VariantSelector, { findVariant } from "../components/VariantSelector";

// ─── Skeleton ──────────────────────────────────────────────────────────────────

function ProductSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-12 animate-pulse">
      <div className="aspect-[3/4] bg-stone-100" />
      <div className="space-y-4 py-4">
        <div className="h-3 bg-stone-100 rounded w-1/4" />
        <div className="h-7 bg-stone-100 rounded w-3/4" />
        <div className="h-6 bg-stone-100 rounded w-1/4" />
        <div className="space-y-2 mt-6">
          <div className="h-3 bg-stone-100 rounded w-full" />
          <div className="h-3 bg-stone-100 rounded w-5/6" />
          <div className="h-3 bg-stone-100 rounded w-4/6" />
        </div>
        <div className="h-12 bg-stone-100 rounded mt-8" />
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ProductPage() {
  const { shopSlug, productId } = useParams();
  const navigate = useNavigate();
  const addItem = useCartStore((s) => s.addItem);
  const [qty, setQty] = useState(1);
  const [selectedAttrs, setSelectedAttrs] = useState({});
  const [selectedImage, setSelectedImage] = useState(null);

  const { data: product, isLoading, isError } = useQuery({
    queryKey: ["product", productId],
    queryFn: () => productApi.getById(productId),
    retry: 1,
  });

  const handleAddToCart = () => {
    if (!product) return;
    const _hasVariants = product.attributes?.length > 0 && product.variants?.length > 0;
    const _variant = _hasVariants ? findVariant(product.variants, selectedAttrs) : null;
    const basePrice = parseFloat(product.price);
    const effectivePrice = _variant?.price ?? basePrice;
    addItem(
      { ...product, price: effectivePrice, variant: _variant ?? undefined },
      shopSlug,
      qty
    );
    toast.success(`${product.title} ajouté au panier`, {
      action: {
        label: "Voir le panier",
        onClick: () => navigate(ROUTES.CART),
      },
    });
  };

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-6 py-12">
        <ProductSkeleton />
      </div>
    );
  }

  if (isError || !product) {
    return (
      <div className="max-w-5xl mx-auto px-6 py-24 text-center">
        <Package size={40} strokeWidth={1} className="text-stone-200 mx-auto mb-4" />
        <p className="text-sm font-medium text-stone-900 mb-1">Produit introuvable</p>
        <p className="text-xs text-stone-400 mb-6">Ce produit n'existe pas ou n'est plus disponible.</p>
        <button
          onClick={() => navigate(-1)}
          className="text-xs text-stone-900 border border-stone-900 px-5 py-2.5 hover:bg-stone-900 hover:text-white transition-colors"
        >
          ← Retour
        </button>
      </div>
    );
  }

  const basePrice = parseFloat(product.price);
  const allImages = product.images ?? [];
  const displayImage = selectedImage ?? product.main_image;
  const hasVariants = product.attributes?.length > 0 && product.variants?.length > 0;
  const selectedVariant = hasVariants ? findVariant(product.variants, selectedAttrs) : null;
  const allAttrsSelected = hasVariants ? product.attributes.every((a) => selectedAttrs[a.name]) : true;
  const effectivePrice = selectedVariant?.price ?? basePrice;
  const variantStock = selectedVariant?.stock ?? null;
  const inStock = hasVariants
    ? (allAttrsSelected ? (variantStock ?? 0) > 0 : true)
    : product.stock > 0;
  const displayStock = hasVariants ? (variantStock ?? product.stock) : product.stock;
  const maxQty = Math.min(displayStock, 10);

  return (
    <div className="max-w-5xl mx-auto px-6 py-12">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-xs text-stone-400 mb-10">
        <Link to={ROUTES.HOME} className="hover:text-stone-900 transition-colors">Accueil</Link>
        <span>/</span>
        {product.category?.name && (
          <>
            <Link to={ROUTES.CATEGORY(toSlug(product.category.name))} className="hover:text-stone-900 transition-colors">
              {product.category.name}
            </Link>
            <span>/</span>
          </>
        )}
        <span className="text-stone-600 truncate max-w-[200px]">{product.title}</span>
      </nav>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
        {/* Galerie images */}
        <div className="flex flex-col gap-3">
          {/* Image principale */}
          <div className="relative aspect-[3/4] bg-stone-100 overflow-hidden">
            {displayImage ? (
              <img
                src={displayImage}
                alt={product.title}
                className="w-full h-full object-cover transition-opacity duration-200"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <Package size={48} strokeWidth={1} className="text-stone-300" />
              </div>
            )}
            <div className="absolute top-3 right-3">
              <WishlistButton product={product} />
            </div>
          </div>

          {/* Thumbnails */}
          {allImages.length > 1 && (
            <div className="flex gap-2 flex-wrap">
              {allImages.map((img) => (
                <button
                  key={img.id ?? img.url}
                  onClick={() => setSelectedImage(img.url)}
                  className={cn(
                    "w-16 h-16 bg-stone-100 overflow-hidden border-2 transition-colors shrink-0",
                    displayImage === img.url
                      ? "border-stone-900"
                      : "border-transparent hover:border-stone-300"
                  )}
                >
                  <img src={img.url} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Infos */}
        <div className="flex flex-col py-2">
          {/* Boutique */}
          {product.tenant_name && (
            <Link
              to={ROUTES.SHOP(shopSlug)}
              className="text-[11px] uppercase tracking-widest text-stone-400 hover:text-stone-700 transition-colors mb-3"
            >
              {product.tenant_name}
            </Link>
          )}

          {/* Titre */}
          <h1 className="text-2xl font-light text-stone-900 tracking-wide leading-snug mb-4">
            {product.title}
          </h1>

          {/* Prix */}
          <p className="text-xl font-medium text-stone-900 mb-2">
            {formatPrice(effectivePrice, product.currency ?? "CAD")}
            {selectedVariant?.price && selectedVariant.price !== basePrice && (
              <span className="ml-2 text-sm text-stone-400 line-through font-normal">
                {formatPrice(basePrice, product.currency ?? "CAD")}
              </span>
            )}
          </p>

          {/* Stock */}
          <div className="mb-4">
            {allAttrsSelected ? (
              inStock ? (
                <p className={cn("text-xs", displayStock <= 5 ? "text-amber-600" : "text-green-600")}>
                  {displayStock <= 5 ? `Plus que ${displayStock} en stock` : "En stock"}
                </p>
              ) : (
                <p className="text-xs text-red-500 flex items-center gap-1">
                  <AlertTriangle size={11} strokeWidth={1.5} /> Rupture de stock
                </p>
              )
            ) : null}
          </div>

          {/* Sélecteur de variantes */}
          {hasVariants && (
            <div className="mb-6">
              <VariantSelector
                attributes={product.attributes}
                variants={product.variants}
                selected={selectedAttrs}
                onChange={setSelectedAttrs}
              />
            </div>
          )}

          {/* Description */}
          {product.description && (
            <p className="text-sm text-stone-500 leading-relaxed mb-8">
              {product.description}
            </p>
          )}

          {/* Quantité + Panier */}
          <div className="mt-auto space-y-3">
            {inStock && (
              <div className="flex items-center gap-3">
                <div className="flex items-center border border-stone-200">
                  <button
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    disabled={qty <= 1}
                    className="w-9 h-9 flex items-center justify-center text-stone-500 hover:text-stone-900 disabled:opacity-30 transition-colors"
                  >
                    <Minus size={13} strokeWidth={1.5} />
                  </button>
                  <span className="w-8 text-center text-sm font-medium text-stone-900">{qty}</span>
                  <button
                    onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
                    disabled={qty >= maxQty}
                    className="w-9 h-9 flex items-center justify-center text-stone-500 hover:text-stone-900 disabled:opacity-30 transition-colors"
                  >
                    <Plus size={13} strokeWidth={1.5} />
                  </button>
                </div>
                <span className="text-xs text-stone-400">Max {maxQty}</span>
              </div>
            )}

            <button
              onClick={handleAddToCart}
              disabled={!inStock || (hasVariants && !allAttrsSelected)}
              className="w-full flex items-center justify-center gap-2 bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.15em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ShoppingBag size={14} strokeWidth={1.5} />
              {!inStock
                ? "Indisponible"
                : hasVariants && !allAttrsSelected
                ? "Sélectionnez vos options"
                : "Ajouter au panier"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
