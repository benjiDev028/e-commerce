import { useState, useRef, useEffect } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { SizeGuideModal } from "../../../components/ui/SizeGuide";
import { toast } from "sonner";
import { Package, Minus, Plus, ShoppingBag, AlertTriangle, Truck, RefreshCw, ShieldCheck, ChevronRight, Loader2, Check } from "lucide-react";
import { productApi } from "../../../lib/api/product.api";
import { useAddToCart } from "../../../hooks/useCart";
import { formatPrice } from "../../../utils/formatPrice";
import { clientPrice } from "../../../utils/clientPrice";
import { resolveImageUrl } from "../../../utils/resolveImageUrl";
import { parseProductId, toSlug } from "../../../utils/toSlug";
import { ROUTES } from "../../../constants/routes";
import { cn } from "../../../utils/cn";
import WishlistButton from "../../../components/ui/WishlistButton";
import ShareButton from "../../../components/ui/ShareButton";
import RatingStars from "../../../components/ui/RatingStars";
import VariantSelector, { findVariant } from "../components/VariantSelector";
import { useRecentlyViewedStore } from "../../../store/recentlyViewedStore";
import ProductRail from "../../../components/ui/ProductRail";
import ProductReviews from "../../reviews/ProductReviews";
import { useFlyToCart } from "../../../hooks/useFlyToCart";
import Seo, { NoIndex } from "../../../components/common/Seo";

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
  const { productId: productSegment } = useParams();
  const productId = parseProductId(productSegment);
  const navigate = useNavigate();
  const location = useLocation();
  const addToCart = useAddToCart();
  const [qty, setQty] = useState(1);
  const [selectedAttrs, setSelectedAttrs] = useState({});
  const [selectedImage, setSelectedImage] = useState(null);
  const [showSizeGuide, setShowSizeGuide] = useState(false);
  const [stickyVisible, setStickyVisible] = useState(false);
  const [addedEffect, setAddedEffect] = useState(false); // animation confirmation panier
  const ctaRef = useRef(null);
  const imageContainerRef = useRef(null);
  const { flyToCart } = useFlyToCart();
  const addToRecentlyViewed = useRecentlyViewedStore((s) => s.addItem);

  const { data: product, isLoading, isError } = useQuery({
    queryKey: ["product", productId],
    queryFn: () => productApi.getById(productId),
    retry: 1,
  });

  // Recommandations : même boutique, puis même catégorie (le produit courant exclu)
  const { data: shopProducts, isLoading: shopLoading } = useQuery({
    queryKey: ["product-rail", "shop", product?.tenant_id],
    queryFn:  () => productApi.getAll({ tenant_id: product.tenant_id, limit: 9 }),
    enabled:  !!product?.tenant_id,
    staleTime: 1000 * 60 * 5,
  });
  const { data: categoryProducts, isLoading: categoryLoading } = useQuery({
    queryKey: ["product-rail", "category", product?.category?.id],
    queryFn:  () => productApi.getAll({ category_id: product.category.id, limit: 13 }),
    enabled:  !!product?.category?.id,
    staleTime: 1000 * 60 * 5,
  });
  const sameShop = (shopProducts?.data ?? []).filter((p) => p.id !== product?.id).slice(0, 4);
  const shownIds = new Set([product?.id, ...sameShop.map((p) => p.id)]);
  const similar  = (categoryProducts?.data ?? []).filter((p) => !shownIds.has(p.id)).slice(0, 4);

  // Couleur choisie → la galerie montre ses photos (+ les photos communes)
  const colorAttrName = product?.attributes?.find((a) => a.type === "color")?.name ?? null;
  const selectedColor = colorAttrName ? selectedAttrs[colorAttrName] : null;
  useEffect(() => {
    if (!selectedColor) return;
    const first = (product?.images ?? []).find((img) => img.option_value === selectedColor);
    if (first) setSelectedImage(first.url);
  }, [selectedColor, product?.images]);

  // Adresse lisible : /shops/12-mama-sarah/robe-wax-longue-<uuid> (anciennes adresses redirigées)
  useEffect(() => {
    if (!product?.id) return;
    const canonical = ROUTES.PRODUCT(product);
    if (location.pathname !== canonical) navigate(canonical + location.search, { replace: true });
  }, [product, location.pathname, location.search, navigate]);

  // Track recently viewed
  useEffect(() => {
    if (!product) return;
    addToRecentlyViewed({
      id:          product.id,
      title:       product.title,
      price:       product.price,
      client_price: product.client_price,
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
    if (!product || addToCart.isPending || addedEffect) return;
    addToCart.mutate({
      product_id: product.id,
      qty,
      ...(hasVariants ? { selected_attributes: selectedAttrs } : {}),
      ...(selectedVariant?.id ? { variant_id: selectedVariant.id } : {}),
    }, {
      onSuccess: () => {
        const optionLabel = hasVariants ? Object.values(selectedAttrs).filter(Boolean).join(" / ") : "";
        flyToCart(imageContainerRef.current, displayImage);
        setAddedEffect(true);
        setTimeout(() => setAddedEffect(false), 1800);
        toast.success(`${product.title}${optionLabel ? ` - ${optionLabel}` : ""} ajouté au panier`, {
          action: { label: "Voir le panier", onClick: () => navigate(ROUTES.CART) },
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
        <NoIndex />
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

  const basePrice = clientPrice(product);   // prix client (frais de service inclus)
  // Photos visibles : communes + celles de la couleur choisie (toutes si aucune couleur)
  const allImages = (product.images ?? []).filter(
    (img) => !selectedColor || !img.option_value || img.option_value === selectedColor
  );
  const currentImage = allImages.some((img) => img.url === selectedImage) ? selectedImage : allImages[0]?.url;
  const displayImage = resolveImageUrl(currentImage ?? product.main_image);
  const hasVariants = product.attributes?.length > 0 && product.variants?.length > 0;
  const selectedVariant = hasVariants ? findVariant(product.variants, selectedAttrs) : null;
  const allAttrsSelected = hasVariants ? product.attributes.every((a) => selectedAttrs[a.name]) : true;
  const missingAttr = hasVariants && !allAttrsSelected
    ? product.attributes.find((a) => !selectedAttrs[a.name])?.name
    : null;
  const effectivePrice = selectedVariant?.price != null ? clientPrice(selectedVariant) : basePrice;
  const variantStock = selectedVariant?.stock ?? null;
  const inStock = hasVariants
    ? (allAttrsSelected ? (variantStock ?? 0) > 0 : true)
    : product.stock > 0;
  const displayStock = hasVariants ? (variantStock ?? product.stock) : product.stock;
  const maxQty = Math.min(displayStock, 10);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
      <Seo
        title={`${product.title} | ${product.tenant_name}`}
        description={product.description || `${product.title} à ${formatPrice(basePrice, product.currency ?? "USD")} chez ${product.tenant_name}, sur Zariha.`}
        path={ROUTES.PRODUCT(product)}
      />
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
          <div ref={imageContainerRef} className="relative aspect-[3/4] bg-stone-50 overflow-hidden group">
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
                  {hasVariants && !selectedVariant ? "Combinaison indisponible" : "Rupture de stock"}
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
          {/* Boutique + partage */}
          <div className="flex items-center justify-between gap-4 mb-3">
            {product.tenant_name ? (
              <Link
                to={ROUTES.SHOP({ id: product.tenant_id, name: product.tenant_name })}
                className="text-[11px] uppercase tracking-widest text-stone-400 hover:text-stone-700 transition-colors"
              >
                {product.tenant_name}
              </Link>
            ) : <span />}
            <ShareButton
              path={ROUTES.PRODUCT(product)}
              title={product.title}
              text={`${product.title} — ${formatPrice(basePrice, product.currency ?? "USD")} sur Zariha`}
            />
          </div>

          {/* Titre */}
          <h1 className="text-3xl font-serif font-light text-stone-900 leading-snug mb-3">
            {product.title}
          </h1>

          {/* Avis — affichés seulement s'il y en a (pas d'étoiles vides) */}
          {product.review_count > 0 && (
            <a href="#avis" className="mb-4 inline-flex hover:opacity-70 transition-opacity">
              <RatingStars rating={Number(product.rating ?? 0)} count={product.review_count} />
            </a>
          )}

          {/* Prix + Badge stock */}
          <div className="flex items-center gap-3 mb-3">
            <span className="text-2xl font-medium text-stone-900">
              {formatPrice(effectivePrice, product.currency ?? "USD")}
            </span>
            {selectedVariant?.price != null && effectivePrice !== basePrice && (
              <span className="text-sm text-stone-400 line-through font-normal">
                {formatPrice(basePrice, product.currency ?? "USD")}
              </span>
            )}
            {allAttrsSelected && (
              inStock ? (
                <span className={cn(
                  "text-[10px] font-semibold px-2 py-0.5 tracking-wide flex items-center gap-1",
                  displayStock <= 3
                    ? "bg-red-50 text-red-600"
                    : displayStock <= 10
                    ? "bg-amber-50 text-amber-700"
                    : "bg-green-50 text-green-700"
                )}>
                  {displayStock <= 3
                    ? <><AlertTriangle size={9} strokeWidth={2} />{displayStock === 1 ? "Dernier exemplaire !" : `${displayStock} restants !`}</>
                    : displayStock <= 10
                    ? `Plus que ${displayStock} disponibles`
                    : "En stock"
                  }
                </span>
              ) : (
                <span className="text-[10px] font-semibold px-2 py-0.5 bg-red-50 text-red-600 tracking-wide flex items-center gap-1">
                  <AlertTriangle size={9} strokeWidth={2} /> Indisponible
                </span>
              )
            )}
          </div>
          <p className="-mt-2 mb-3 text-[11px] text-stone-400">
            Frais de service inclus · aucun frais ajouté au paiement
          </p>

          {/* Barre d'urgence stock (visible seulement si stock faible) */}
          {allAttrsSelected && inStock && displayStock <= 10 && (
            <div className="mb-5 space-y-1.5">
              <div className="h-1 bg-stone-100 rounded-full overflow-hidden">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-700",
                    displayStock <= 3 ? "bg-red-400" : "bg-amber-400"
                  )}
                  style={{ width: `${Math.min(100, (displayStock / 10) * 100)}%` }}
                />
              </div>
              <p className={cn(
                "text-[11px] font-medium",
                displayStock <= 3 ? "text-red-500" : "text-amber-600"
              )}>
                {displayStock <= 3
                  ? `⚡ Dépêchez-vous — seulement ${displayStock} article${displayStock > 1 ? "s" : ""} restant${displayStock > 1 ? "s" : ""}`
                  : `${displayStock} articles en stock — commandez avant épuisement`
                }
              </p>
            </div>
          )}

          {/* Séparateur — masqué si barre urgence visible (évite double espacement) */}
          {(!allAttrsSelected || !inStock || displayStock > 10) && (
            <div className="w-12 h-px bg-stone-200 mb-5" />
          )}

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
                onSizeGuide={product.size_guide ? () => setShowSizeGuide(true) : null}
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
              disabled={!inStock || (hasVariants && !allAttrsSelected) || addToCart.isPending}
              className={cn(
                "w-full flex items-center justify-center gap-2 py-4 text-xs font-medium tracking-[0.18em] uppercase transition-all duration-300",
                addedEffect
                  ? "bg-green-600 text-white scale-[1.01]"
                  : !inStock || (hasVariants && !allAttrsSelected)
                  ? "bg-stone-200 text-stone-400 cursor-not-allowed"
                  : addToCart.isPending
                  ? "bg-accent-400 text-white cursor-wait"
                  : "bg-accent-500 text-white hover:bg-accent-600 active:bg-accent-700 active:scale-[0.99]"
              )}
            >
              {addToCart.isPending ? (
                <><Loader2 size={14} strokeWidth={1.5} className="animate-spin" /> Ajout en cours…</>
              ) : addedEffect ? (
                <><Check size={14} strokeWidth={2.5} /> Ajouté au panier</>
              ) : !inStock ? (
                <><ShoppingBag size={14} strokeWidth={1.5} /> Indisponible</>
              ) : (
                <><ShoppingBag size={14} strokeWidth={1.5} /> Ajouter au panier</>
              )}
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
                { Icon: Truck,        label: "Livraison à Kinshasa",  sub: "Délai estimé 3–5 jours ouvrés" },
                { Icon: RefreshCw,   label: "Retours sous 30 jours", sub: "Contactez le support pour organiser le retour" },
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

      {/* ── Recommandations — la fiche n'est plus un cul-de-sac ── */}
      <div className="mt-16 sm:mt-24 space-y-16 sm:space-y-20">
        <ProductReviews productId={product.id} />
        <ProductRail
          eyebrow="Même boutique"
          title={`Plus de ${product.tenant_name}`}
          products={sameShop}
          isLoading={shopLoading}
          link={ROUTES.SHOP({ id: product.tenant_id, name: product.tenant_name })}
          linkLabel="Voir la boutique"
        />
        <ProductRail
          eyebrow="Dans la même catégorie"
          title="Vous aimerez aussi"
          products={similar}
          isLoading={categoryLoading}
          link={product.category?.name ? ROUTES.CATEGORY(toSlug(product.category.name)) : undefined}
        />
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
              {formatPrice(effectivePrice, product.currency ?? "USD")}
            </p>
          </div>
          <button
            onClick={handleAddToCart}
            disabled={!inStock || (hasVariants && !allAttrsSelected) || addToCart.isPending}
            className={cn(
              "shrink-0 flex items-center gap-2 px-6 py-2.5 text-[11px] font-medium tracking-[0.18em] uppercase transition-all duration-300",
              addedEffect
                ? "bg-green-600 text-white"
                : !inStock || (hasVariants && !allAttrsSelected)
                ? "bg-stone-200 text-stone-400 cursor-not-allowed"
                : addToCart.isPending
                ? "bg-accent-400 text-white cursor-wait"
                : "bg-accent-500 text-white hover:bg-accent-600 active:bg-accent-700 active:scale-95"
            )}
          >
            {addToCart.isPending ? (
              <><Loader2 size={13} strokeWidth={1.5} className="animate-spin" /> Ajout…</>
            ) : addedEffect ? (
              <><Check size={13} strokeWidth={2.5} /> Ajouté !</>
            ) : !inStock ? (
              <><ShoppingBag size={13} strokeWidth={1.5} /> Indisponible</>
            ) : (
              <><ShoppingBag size={13} strokeWidth={1.5} /> Ajouter au panier</>
            )}
          </button>
        </div>
      </div>
      {showSizeGuide && product.size_guide && (
        <SizeGuideModal
          guide={product.size_guide}
          highlight={selectedAttrs[product.attributes?.find((a) => a.type === "size")?.name]}
          onClose={() => setShowSizeGuide(false)}
        />
      )}
    </div>
  );
}
