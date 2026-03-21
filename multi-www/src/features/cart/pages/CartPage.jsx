import { Link } from "react-router-dom";
import { useCartStore } from "../../../store/cartStore";
import { Button } from "../../../components/ui/Button";
import { ROUTES } from "../../../constants/routes";

export default function CartPage() {
  const { items, removeItem, updateQuantity } = useCartStore();
  const total = items.reduce((acc, i) => acc + i.product.price * i.quantity, 0);

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-40 text-center">
        <p className="text-5xl mb-6">🛒</p>
        <h1 className="text-2xl font-semibold text-gray-900 mb-2">Votre panier est vide</h1>
        <p className="text-gray-500 mb-8">Explorez nos boutiques pour trouver quelque chose.</p>
        <Button>
          <Link to={ROUTES.SHOPS}>Explorer les boutiques</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-6 py-16">
      <h1 className="text-3xl font-semibold text-gray-900 mb-10">Mon panier</h1>

      <div className="flex flex-col gap-4 mb-10">
        {items.map(({ product, shopSlug, quantity }) => (
          <div
            key={product.id}
            className="flex items-center gap-5 p-5 rounded-2xl border border-gray-100 bg-white"
          >
            <div className="w-20 h-20 rounded-xl bg-gray-50 shrink-0" />
            <div className="flex-1">
              <p className="font-medium text-gray-900">{product.name || "Produit"}</p>
              <p className="text-sm text-gray-400">{shopSlug}</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => updateQuantity(product.id, quantity - 1)}
                className="w-8 h-8 rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors"
              >
                −
              </button>
              <span className="w-5 text-center text-sm font-medium">{quantity}</span>
              <button
                onClick={() => updateQuantity(product.id, quantity + 1)}
                className="w-8 h-8 rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors"
              >
                +
              </button>
            </div>
            <p className="w-20 text-right font-medium text-gray-900">
              {(product.price * quantity).toFixed(2)} €
            </p>
            <button
              onClick={() => removeItem(product.id)}
              className="text-gray-300 hover:text-red-400 transition-colors ml-2"
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      {/* Total */}
      <div className="flex items-center justify-between py-6 border-t border-gray-100">
        <span className="text-lg text-gray-600">Total</span>
        <span className="text-2xl font-semibold text-gray-900">{total.toFixed(2)} €</span>
      </div>

      <Button size="lg" className="w-full mt-4">
        <Link to={ROUTES.CHECKOUT}>Passer la commande</Link>
      </Button>
    </div>
  );
}
