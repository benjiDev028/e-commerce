import { Link } from "react-router-dom";
import { Heart, Package } from "lucide-react";
import { useWishlistStore } from "../../../store/wishlistStore";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { toSlug } from "../../../utils/toSlug";
import WishlistButton from "../../../components/ui/WishlistButton";

export default function WishlistPage() {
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
          return (
            <div key={product.id} className="group relative">
              <Link to={ROUTES.PRODUCT(shopSlug, product.id)} className="block">
                <div className="aspect-[3/4] overflow-hidden bg-stone-100 mb-3 relative">
                  {product.main_image ? (
                    <img
                      src={product.main_image}
                      alt={product.title}
                      className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Package size={24} strokeWidth={1} className="text-stone-300" />
                    </div>
                  )}
                  <div className="absolute top-2 right-2">
                    <WishlistButton product={product} />
                  </div>
                </div>
                <p className="text-[11px] text-stone-400 uppercase tracking-widest mb-1">
                  {product.category?.name}
                </p>
                <p className="text-sm font-medium text-stone-900 truncate">{product.title}</p>
                <p className="text-sm text-stone-500 mt-0.5">
                  {formatPrice(product.price, product.currency)}
                </p>
              </Link>
            </div>
          );
        })}
      </div>
    </div>
  );
}
