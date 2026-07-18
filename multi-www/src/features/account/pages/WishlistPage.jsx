import { Link, useNavigate } from "react-router-dom";
import { Heart, Package, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { useWishlistStore } from "../../../store/wishlistStore";
import { useAddToCart } from "../../../hooks/useCart";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { resolveImageUrl } from "../../../utils/resolveImageUrl";
import { toSlug } from "../../../utils/toSlug";
import WishlistButton from "../../../components/ui/WishlistButton";

export default function WishlistPage() {
  const navigate = useNavigate();
  const addToCart = useAddToCart();
  const { items } = useWishlistStore();

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <Heart size={40} strokeWidth={1} className="text-stone-200 mb-4" />
        <p className="text-sm font-medium text-stone-900 mb-1">Aucun favori pour l'instant</p>
        <p className="text-xs text-stone-400 mb-6">
          Cliquez sur le cœur d'un produit pour l'ajouter à vos favoris.
        </p>
        <Link
          to={ROUTES.HOME}
          className="text-xs text-stone-900 border border-stone-900 px-5 py-2.5 hover:bg-stone-900 hover:text-white transition-colors"
        >
          Explorer les produits
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-light text-stone-900 tracking-wide">Mes favoris</h2>
        <p className="text-xs text-stone-400 mt-1">
          {items.length} produit{items.length > 1 ? "s" : ""}
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-5">
        {items.map((product) => {
          const shopSlug = product.tenant_name ? toSlug(product.tenant_name) : "boutique";
          const productUrl = ROUTES.PRODUCT(shopSlug, product.id);
          const isLowStock = product.stock > 0 && product.stock <= 5;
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
            <div key={product.id} className="group">
              <div className="relative aspect-[3/4] bg-stone-100 overflow-hidden mb-3">
                <Link to={productUrl} className="block w-full h-full">
                  {product.main_image ? (
                    <img
                      src={resolveImageUrl(product.main_image)}
                      alt={product.title}
                      className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Package size={24} strokeWidth={1} className="text-stone-300" />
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
                <div className="absolute top-2 right-2">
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
                {product.category?.name}
              </p>
              <Link to={productUrl} className="block">
                <p className="text-sm font-medium text-stone-900 truncate hover:underline underline-offset-2">
                  {product.title}
                </p>
              </Link>
              <p className="text-sm text-stone-500 mt-0.5">
                {formatPrice(product.price, product.currency)}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
