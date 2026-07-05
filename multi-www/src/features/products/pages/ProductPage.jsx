import { useState, useRef, useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Package, Minus, Plus, ShoppingBag, AlertTriangle, Truck, RefreshCw, ShieldCheck, ChevronRight } from "lucide-react";
import { productApi } from "../../../lib/api/product.api";
import { useAddToCart } from "../../../hooks/useCart";
import { formatPrice } from "../../../utils/formatPrice";
import { resolveImageUrl } from "../../../utils/resolveImageUrl";
import { toSlug } from "../../../utils/toSlug";
import { ROUTES } from "../../../constants/routes";
import { cn } from "../../../utils/cn";
import WishlistButton from "../../../components/ui/WishlistButton";
import RatingStars from "../../../components/ui/RatingStars";
import VariantSelector, { findVariant } from "../components/VariantSelector";
import { useRecentlyViewedStore } from "../../../store/recentlyViewedStore";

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
  const addToCart = useAddToCart();
  const [qty, setQty] = useState(1);
  const [selectedAttrs, setSelectedAttrs] = useState({});
  const [selectedImage, setSelectedImage] = useState(null);
  const [stickyVisible, setStickyVisible] = useState(false);
  const ctaRef = useRef(null);
  const addToRecentlyViewed = useRecentlyViewedStore((s) => s.addItem);

  const { data: product, isLoading, isError } = useQuery({
    queryKey: ["product", productId],
    queryFn: () => productApi.getById(productId),
    retry: 1,
  });

  // Document title
  useEffect(() => {
    if (product?.title) document.title = `${product.title} — MultiShop`;
    return () => { document.title = "MultiShop"; };
  }, [product?.title]);

  // Track recently viewed
  useEffect(() => {
    if (!product) return;
    addToRecentlyViewed({
      id:          product.id,
      title:       product.title,
      price:       product.price,
      currency:    product.currency,
      main_image:  product.main_image,
      tenant_name: product.tenant_name,
      category:    product.category,
      stock:       product.stock,
    });
  }, [product, addToRecentlyViewed]);

  // Sticky CTA observer
  useEffect(() => {
    const el = ctaRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => setStickyVisible(!entry.isIntersecting),
      { threshold: 0 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [product]);

  const handleAddToCart = () => {
    if (!product) return;
    addToCart.mutate({
      product_id: product.id,
      qty,
      ...(hasVariants ? { selected_attributes: selectedAttrs } : {}),
      ...(selectedVariant?.id ? { variant_id: selectedVariant.id } : {}),
    }, {
      onSuccess: () => {
        const optionLabel = hasVariants ? Object.values(selectedAttrs).filter(Boolean).join(" / ") : "";
        toast.success(`${product.title}${optionLabel ? ` - ${optionLabel}` : ""} ajouté au panier`, {
          action: {
            label: "Voir le panier",
            onClick: () => navigate(ROUTES.CART),
          },
        });
      },
    });
  };

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
        <ProductSkeleton />
      </div>
    );
  }

  if (isError || !product) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-24 text-center">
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
  const displayImage = resolveImageUrl(selectedImage ?? product.main_image);
  const hasVariants = product.attributes?.length > 0 && product.variants?.length > 0;
  const selectedVariant = hasVariants ? findVariant(product.variants, selectedAttrs) : null;
  const allAttrsSelected = hasVariants ? product.attributes.every((a) => selectedAttrs[a.name]) : true;
  const missingAttr = hasVariants && !allAttrsSelected
    ? product.attributes.find((a) => !selectedAttrs[a.name])?.name
    : null;
  const effectivePrice = selectedVariant?.price ?? basePrice;
  const variantStock = selectedVariant?.stock ?? null;
  const inStock = hasVariants
    ? (allAttrsSelected ? (variantStock ?? 0) > 0 : true)
    : product.stock > 0;
  const displayStock = hasVariants ? (variantStock ?? product.stock) : product.stock;
  const maxQty = Math.min(displayStock, 10);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-1 text-[11px] text-stone-400 mb-10 flex-wrap">
        <Link to={ROUTES.HOME} className="hover:text-stone-900 transition-colors">Accueil</Link>
        <ChevronRight size={10} strokeWidth={2} />
        {product.category?.name && (
          <>
            <Link to={ROUTES.CATEGORY(toSlug(product.category.name))} className="hover:text-stone-900 transition-colors">
              {product.category.name}
            </Link>
            <ChevronRight size={10} strokeWidth={2} />
          </>
        )}
        <span className="text-stone-600 truncate max-w-[200px]">{product.title}</span>
      </nav>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-12 lg:gap-16">
        {/* ── Galerie images ── */}
        <div className="flex flex-col gap-3">
          {/* Image principale */}
          <div className="relative aspect-[3/4] bg-stone-50 overflow-hidden group">
            {displayImage ? (
              <img
                src={displayImage}
                alt={product.title}
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <Package size={48} strokeWidth={1} className="text-stone-300" />
              </div>
            )}
            {/* Badge rupture */}
            {!inStock && allAttrsSelected && (
              <div className="absolute inset-0 bg-white/60 flex items-center justify-center">
                <span className="bg-stone-900 text-white text-[10px] tracking-[0.2em] uppercase px-3 py-1.5 font-semibold">
                  Rupture de stock
                </span>
              </div>
            )}
            <div className="absolute top-3 right-3">
              <WishlistButton product={product} />
            </div>
          </div>

          {/* Thumbnails */}
          {allImages.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: "none" }}>
              {allImages.map((img, i) => (
                <button
                  key={img.id ?? img.url}
                  onClick={() => setSelectedImage(img.url)}
                  aria-label={`Image ${i + 1}`}
                  aria-pressed={displayImage === resolveImageUrl(img.url)}
                  className={cn(
                    "w-16 h-16 bg-stone-100 overflow-hidden border-2 transition-colors shrink-0",
                    displayImage === resolveImageUrl(img.url)
                      ? "border-accent-500"
                      : "border-transparent hover:border-stone-300"
                  )}
                >
                  <img src={resolveImageUrl(img.url)} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ── Infos produit ── */}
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
          <h1 className="text-3xl font-serif font-light text-stone-900 leading-snug mb-3">
            {product.title}
          </h1>

          {/* Avis */}
          <div className="mb-4">
            <RatingStars rating={product.rating ?? 0} count={product.review_count ?? 0} />
          </div>

          {/* Prix + Stock */}
          <div className="flex items-center gap-3 mb-5">
            <span className="text-2xl font-medium text-stone-900">
              {formatPrice(effectivePrice, product.currency ?? "CAD")}
            </span>
            {selectedVariant?.price && selectedVariant.price !== basePrice && (
              <span className="text-sm text-stone-400 line-through font-normal">
                {formatPrice(basePrice, product.currency ?? "CAD")}
              </span>
            )}
            {allAttrsSelected && (
              inStock ? (
                <span className={cn(
                  "text-[10px] font-semibold px-2 py-0.5 tracking-wide",
                  displayStock <= 5
                    ? "bg-amber-50 text-amber-700"
                    : "bg-green-50 text-green-700"
                )}>
                  {displayStock <= 5 ? `Plus que ${displayStock}` : "En stock"}
                </span>
              ) : (
                <span className="text-[10px] font-semibold px-2 py-0.5 bg-red-50 text-red-600 tracking-wide flex items-center gap-1">
                  <AlertTriangle size={9} strokeWidth={2} /> Indisponible
                </span>
              )
            )}
          </div>

          <div className="w-12 h-px bg-stone-200 mb-5" />

          {/* Description */}
          {product.description && (
            <p className="text-sm text-stone-500 leading-relaxed mb-6">
              {product.description}
            </p>
          )}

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

          {/* Quantité + Panier */}
          <div className="space-y-3">
            {inStock && (
              <div className="flex items-center gap-3">
                <div className="flex items-center border border-stone-200">
                  <button
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    disabled={qty <= 1}
                    aria-label="Diminuer la quantité"
                    className="w-10 h-10 flex items-center justify-center text-stone-500 hover:text-stone-900 disabled:opacity-30 transition-colors"
                  >
                    <Minus size={13} strokeWidth={1.5} />
                  </button>
                  <span className="w-10 text-center text-sm font-medium text-stone-900" aria-live="polite" aria-label={`Quantité : ${qty}`}>{qty}</span>
                  <button
                    onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
                    disabled={qty >= maxQty}
                    aria-label="Augmenter la quantité"
                    className="w-10 h-10 flex items-center justify-center text-stone-500 hover:text-stone-900 disabled:opacity-30 transition-colors"
                  >
                    <Plus size={13} strokeWidth={1.5} />
                  </button>
                </div>
                <span className="text-xs text-stone-400">Quantité max : {maxQty}</span>
              </div>
            )}

            <button
              ref={ctaRef}
              onClick={handleAddToCart}
              disabled={!inStock || (hasVariants && !allAttrsSelected)}
              className="w-full flex items-center justify-center gap-2 bg-accent-500 text-white py-4 text-xs font-medium tracking-[0.18em] uppercase hover:bg-accent-600 active:bg-accent-700 active:scale-[0.99] transition-all disabled:bg-stone-200 disabled:text-stone-400 disabled:cursor-not-allowed"
            >
              <ShoppingBag size={14} strokeWidth={1.5} />
              {!inStock ? "Indisponible" : "Ajouter au panier"}
            </button>

            {/* Hint si variante manquante */}
            {hasVariants && !allAttrsSelected && inStock && (
              <p className="text-[11px] text-amber-600 text-center -mt-1">
                {missingAttr
                  ? `Veuillez sélectionner : ${missingAttr}`
                  : "Veuillez sélectionner toutes les options"}
              </p>
            )}

            {/* Réassurance */}
            <div className="border border-stone-100 divide-y divide-stone-50 mt-2">
              {[
                { Icon: Truck,        label: "Livraison a Kinshasa", sub: "Délai estimé 3–5 jours ouvrés" },
                { Icon: RefreshCw,   label: "Retours gratuits",    sub: "Sous 30 jours, sans question" },
                { Icon: ShieldCheck, label: "Paiement sécurisé",   sub: "Vos données sont protégées SSL" },
              ].map(({ Icon, label, sub }) => (
                <div key={label} className="flex items-center gap-3 px-4 py-3">
                  <Icon size={14} strokeWidth={1.5} className="text-accent-500 shrink-0" />
                  <div>
                    <p className="text-xs font-medium text-stone-800">{label}</p>
                    <p className="text-[10px] text-stone-400">{sub}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>

      {/* ── Sticky CTA bar ── */}
      <div
        className={cn(
          "fixed bottom-0 inset-x-0 z-30 bg-white border-t border-stone-100 shadow-lg transition-all duration-300",
          stickyVisible
            ? "translate-y-0 opacity-100"
            : "translate-y-full opacity-0 pointer-events-none"
        )}
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-4">
          {product.main_image && (
            <img
              src={resolveImageUrl(product.main_image)}
              alt={product.title}
              className="w-10 h-10 object-cover shrink-0 hidden sm:block"
            />
          )}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-stone-900 truncate">{product.title}</p>
            <p className="text-xs text-stone-500">
              {formatPrice(effectivePrice, product.currency ?? "CAD")}
            </p>
          </div>
          <button
            onClick={handleAddToCart}
            disabled={!inStock || (hasVariants && !allAttrsSelected)}
            className="shrink-0 flex items-center gap-2 bg-accent-500 text-white px-6 py-2.5 text-[11px] font-medium tracking-[0.18em] uppercase hover:bg-accent-600 active:bg-accent-700 active:scale-95 transition-all disabled:bg-stone-200 disabled:text-stone-400 disabled:cursor-not-allowed"
          >
            <ShoppingBag size={13} strokeWidth={1.5} />
            {!inStock ? "Indisponible" : "Ajouter au panier"}
          </button>
        </div>
      </div>
    </div>
  );
}
