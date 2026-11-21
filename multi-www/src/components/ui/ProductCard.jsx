import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { cn } from "../../utils/cn";
import { ROUTES } from "../../constants/routes";
import { formatPrice } from "../../utils/formatPrice";
import { clientPrice } from "../../utils/clientPrice";
import { thumbnailProps } from "../../utils/resolveImageUrl";
import { useInView } from "../../hooks/useInView";
import { useAddToCart } from "../../hooks/useCart";
import { useQuickViewStore } from "../../store/quickViewStore";
import WishlistButton from "./WishlistButton";
import RatingStars from "./RatingStars";

// Badge « Top vente » : à partir de 10 unités commandées (commandes non annulées)
const TOP_SELLER_MIN_SALES = 10;

export default function ProductCard({ product, isNew = false, index = 0, animate = true }) {
  const [ref, inView] = useInView();
  const [hovered, setHovered] = useState(false);
  const navigate   = useNavigate();
  const addToCart  = useAddToCart();
  const openQV     = useQuickViewStore((s) => s.open);

  const productUrl  = ROUTES.PRODUCT(product);
  const isLowStock  = product.stock > 0 && product.stock <= 5;
  const isOutOfStock = product.stock === 0;
  const hasVariants = product.attributes?.length > 0;
  const isTopSeller = !isOutOfStock && (product.sold_count ?? 0) >= TOP_SELLER_MIN_SALES;

  // Second image for hover cross-fade
  const images = product.images ?? [];
  const mainImage = product.main_image ? thumbnailProps(product.main_image) : null;
  const hoverUrl = images.length > 0
    ? (images[0]?.url !== product.main_image ? images[0]?.url : images[1]?.url ?? null)
    : null;
  const hoverImage = hoverUrl ? thumbnailProps(hoverUrl) : null;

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

  const handleQuickView = (e) => {
    e.preventDefault();
    e.stopPropagation();
    openQV(product.id);
  };

  return (
    <div
      ref={animate ? ref : null}
      className={cn(
        "group",
        animate ? (inView ? "animate-fade-in-up" : "opacity-0") : ""
      )}
      style={animate && index ? { animationDelay: `${Math.min(index, 7) * 80}ms` } : undefined}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* ── Image ── */}
      <div className="relative aspect-[3/4] bg-stone-50 overflow-hidden mb-4">
        <Link to={productUrl} className="block w-full h-full">
          {mainImage ? (
            <>
              {/* Main image */}
              <img
                {...mainImage}
                alt={product.title}
                loading="lazy"
                decoding="async"
                className={cn(
                  "absolute inset-0 w-full h-full object-cover transition-all duration-700 ease-out group-hover:scale-[1.04]",
                  hoverImage ? "transition-opacity duration-500" : "",
                  hoverImage && hovered ? "opacity-0" : "opacity-100"
                )}
              />
              {/* Hover image (second image cross-fade) */}
              {hoverImage && (
                <img
                  {...hoverImage}
                  alt={`${product.title} — vue alternative`}
                  loading="lazy"
                  decoding="async"
                  aria-hidden="true"
                  className={cn(
                    "absolute inset-0 w-full h-full object-cover transition-opacity duration-500 group-hover:scale-[1.04]",
                    hovered ? "opacity-100" : "opacity-0"
                  )}
                />
              )}
            </>
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-stone-50">
              <ShoppingBag size={22} strokeWidth={1} className="text-stone-200" />
            </div>
          )}
        </Link>

        {/* Gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

        {/* Badges */}
        <div className="absolute top-3 left-3 flex flex-col gap-1.5 pointer-events-none">
          {isTopSeller && (
            <span className="rounded-full bg-white/90 text-stone-900 text-[9px] tracking-[0.15em] uppercase px-3 py-1 font-semibold shadow-sm ring-1 ring-stone-900/5">
              Top vente
            </span>
          )}
          {isNew && !isOutOfStock && (
            <span className="rounded-full bg-accent-500 text-white text-[9px] tracking-[0.2em] uppercase px-3 py-1 font-semibold shadow-sm">
              Nouveau
            </span>
          )}
          {isLowStock && (
            <span className="rounded-full bg-stone-900/85 backdrop-blur-sm text-white text-[9px] tracking-[0.15em] uppercase px-3 py-1 font-semibold shadow-sm">
              Dernières pièces
            </span>
          )}
          {isOutOfStock && (
            <span className="rounded-full bg-stone-400 text-white text-[9px] tracking-[0.15em] uppercase px-3 py-1 font-semibold shadow-sm">
              Épuisé
            </span>
          )}
        </div>

        {/* Wishlist — toujours visible sur mobile, hover sur desktop */}
        <div className="absolute top-3 right-3 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity duration-200">
          <WishlistButton product={product} />
        </div>

        {/* Bottom actions — toujours visible sur mobile, hover sur desktop */}
        {!isOutOfStock && (
          <div className="absolute inset-x-0 bottom-0 sm:translate-y-full sm:group-hover:translate-y-0 transition-transform duration-300 ease-out">
            <div className="flex">
              <button
                onClick={handleQuickView}
                className="flex-1 flex items-center justify-center bg-white/95 py-3 text-[10px] tracking-[0.2em] uppercase font-semibold text-stone-700 hover:bg-stone-900 hover:text-white active:bg-stone-900 active:text-white transition-colors duration-200 border-r border-stone-200"
              >
                Aperçu
              </button>
              <button
                onClick={handleQuickAdd}
                className="flex-1 flex items-center justify-center gap-1.5 bg-accent-500 py-3 text-[10px] tracking-[0.22em] uppercase font-semibold text-white hover:bg-accent-600 active:bg-accent-700 transition-colors duration-200"
              >
                <ShoppingBag size={11} strokeWidth={1.5} />
                {hasVariants ? "Options" : "Ajouter"}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Caption ── */}
      <div className="space-y-0.5">
        {product.tenant_name && (
          <p className="text-[10px] text-accent-500 uppercase tracking-[0.22em] font-medium truncate">
            {product.tenant_name}
          </p>
        )}
        <Link to={productUrl} className="block">
          <p className="text-sm font-medium text-stone-900 leading-snug line-clamp-2 hover:text-accent-600 transition-colors duration-150">
            {product.title}
          </p>
        </Link>
        {product.category?.name && (
          <p className="text-[10px] text-stone-400 uppercase tracking-wider">
            {product.category.name}
          </p>
        )}
        {product.review_count > 0 && (
          <RatingStars rating={Number(product.rating ?? 0)} count={product.review_count} className="pt-0.5" />
        )}
        <p className="text-sm font-semibold text-stone-900 pt-1.5 tracking-wide">
          {formatPrice(clientPrice(product), product.currency)}
        </p>
      </div>
    </div>
  );
}
