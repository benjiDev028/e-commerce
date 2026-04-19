import { Link, useNavigate } from "react-router-dom";
import { Minus, Plus, X, ShoppingBag } from "lucide-react";
import { useCartStore } from "../../../store/cartStore";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";

export default function CartPage() {
  const navigate = useNavigate();
  const { items, removeItem, updateQuantity } = useCartStore();
  const total = items.reduce((acc, i) => acc + i.product.price * i.quantity, 0);

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-40 text-center">
        <ShoppingBag size={48} strokeWidth={1} className="text-stone-200 mx-auto mb-4" />
        <h1 className="text-xl font-semibold text-stone-900 mb-2">Votre panier est vide</h1>
        <p className="text-sm text-stone-400 mb-8">Explorez nos boutiques pour trouver quelque chose.</p>
        <Link
          to={ROUTES.SHOPS}
          className="inline-block bg-stone-900 text-white px-6 py-3 text-xs font-medium tracking-widest uppercase hover:bg-stone-800 transition-colors"
        >
          Explorer les boutiques
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-6 py-16">
      <h1 className="text-2xl font-semibold text-stone-900 mb-10">
        Mon panier <span className="text-stone-400 font-normal text-base">({items.length})</span>
      </h1>

      <div className="space-y-3 mb-10">
        {items.map(({ product, shopSlug, quantity }) => {
          const variantId = product.variant?.id ?? null;
          const itemKey = product.id + (variantId ?? "");
          const stock = product.variant?.stock ?? product.stock ?? 0;

          return (
            <div key={itemKey} className="flex items-center gap-4 p-4 border border-stone-100 bg-white">
              {/* Image */}
              <div className="w-16 h-16 bg-stone-100 shrink-0 overflow-hidden">
                {product.main_image
                  ? <img src={product.main_image} alt={product.title} className="w-full h-full object-cover" />
                  : null
                }
              </div>

              {/* Infos */}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-stone-900 truncate">{product.title}</p>
                <p className="text-xs text-stone-400">{shopSlug}</p>
                {product.variant && (
                  <p className="text-xs text-stone-500 mt-0.5">
                    {Object.entries(product.variant.attrs).map(([k, v]) => `${k}: ${v}`).join(" · ")}
                  </p>
                )}
              </div>

              {/* Quantité */}
              <div className="flex items-center border border-stone-200">
                <button
                  onClick={() => updateQuantity(product.id, quantity - 1, variantId)}
                  className="w-8 h-8 flex items-center justify-center text-stone-500 hover:text-stone-900 disabled:opacity-30 transition-colors"
                  disabled={quantity <= 1}
                >
                  <Minus size={12} strokeWidth={1.5} />
                </button>
                <span className="w-8 text-center text-sm font-medium text-stone-900">{quantity}</span>
                <button
                  onClick={() => updateQuantity(product.id, quantity + 1, variantId)}
                  className="w-8 h-8 flex items-center justify-center text-stone-500 hover:text-stone-900 disabled:opacity-30 transition-colors"
                  disabled={quantity >= stock}
                >
                  <Plus size={12} strokeWidth={1.5} />
                </button>
              </div>

              {/* Prix */}
              <p className="w-20 text-right text-sm font-medium text-stone-900">
                {formatPrice(product.price * quantity, product.currency ?? "CAD")}
              </p>

              {/* Supprimer */}
              <button
                onClick={() => removeItem(product.id, variantId)}
                className="text-stone-300 hover:text-red-500 transition-colors"
              >
                <X size={14} strokeWidth={1.5} />
              </button>
            </div>
          );
        })}
      </div>

      {/* Total */}
      <div className="flex items-center justify-between py-5 border-t border-stone-100">
        <span className="text-sm text-stone-600">Total estimé</span>
        <span className="text-xl font-semibold text-stone-900">
          {formatPrice(total, items[0]?.product.currency ?? "CAD")}
        </span>
      </div>

      <button
        onClick={() => navigate(ROUTES.CHECKOUT)}
        className="w-full mt-4 py-3.5 bg-stone-900 text-white text-xs font-medium tracking-[0.15em] uppercase hover:bg-stone-800 transition-colors"
      >
        Passer la commande
      </button>
    </div>
  );
}
