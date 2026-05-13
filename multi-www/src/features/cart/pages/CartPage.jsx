import { Link, useNavigate } from "react-router-dom";
import { Minus, Plus, X, ShoppingBag, ArrowRight } from "lucide-react";
import { useCartStore } from "../../../store/cartStore";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";

export default function CartPage() {
  const navigate = useNavigate();
  const { items, removeItem, updateQuantity } = useCartStore();
  const total = items.reduce((acc, i) => acc + i.product.price * i.quantity, 0);
  const currency = items[0]?.product.currency ?? "CAD";

  if (items.length === 0) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-6">
        <ShoppingBag size={44} strokeWidth={1} className="text-stone-200 mb-6" />
        <p className="text-[11px] tracking-[0.3em] uppercase text-stone-400 mb-3">Panier vide</p>
        <h1 className="text-2xl font-light text-stone-900 mb-2">Votre sélection est vide</h1>
        <p className="text-sm text-stone-400 mb-10 max-w-xs leading-relaxed">
          Explorez nos boutiques et ajoutez les articles qui vous inspirent.
        </p>
        <Link
          to={ROUTES.SHOPS}
          className="inline-flex items-center gap-3 bg-stone-900 text-white px-8 py-3.5 text-xs font-medium tracking-[0.2em] uppercase hover:bg-stone-800 transition-colors"
        >
          Découvrir les boutiques
          <ArrowRight size={13} strokeWidth={1.5} />
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white">

      {/* ── En-tête ──────────────────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-6 pt-14 pb-8 border-b border-stone-100">
        <p className="text-[11px] tracking-[0.3em] uppercase text-accent-500 mb-2">Mon panier</p>
        <h1 className="text-4xl font-serif font-light text-stone-900">
          {items.length} article{items.length > 1 ? "s" : ""}
        </h1>
      </div>

      {/* ── Contenu 2 colonnes ───────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-6 py-12 grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-12 items-start">

        {/* ── Liste articles ───────────────────────────────────────────── */}
        <div className="divide-y divide-stone-100">
          {items.map(({ product, shopSlug, quantity }) => {
            const variantId = product.variant?.id ?? null;
            const stock = product.variant?.stock ?? product.stock ?? 0;

            return (
              <div key={product.id + (variantId ?? "")} className="flex gap-5 py-6">

                {/* Image */}
                <Link to={ROUTES.PRODUCT(shopSlug, product.id)} className="shrink-0">
                  <div className="w-24 h-32 bg-stone-100 overflow-hidden">
                    {product.main_image ? (
                      <img
                        src={product.main_image}
                        alt={product.title}
                        className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                      />
                    ) : null}
                  </div>
                </Link>

                {/* Infos */}
                <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                  <p className="text-[10px] tracking-[0.25em] uppercase text-stone-400">{shopSlug}</p>
                  <Link
                    to={ROUTES.PRODUCT(shopSlug, product.id)}
                    className="text-sm font-medium text-stone-900 hover:underline underline-offset-2 truncate"
                  >
                    {product.title}
                  </Link>
                  {product.variant && (
                    <p className="text-xs text-stone-400">
                      {Object.entries(product.variant.attrs).map(([k, v]) => `${k} : ${v}`).join(" · ")}
                    </p>
                  )}
                  <p className="text-sm font-medium text-stone-900 mt-auto">
                    {formatPrice(product.price * quantity, product.currency ?? "CAD")}
                  </p>
                </div>

                {/* Contrôles */}
                <div className="flex flex-col items-end justify-between shrink-0">
                  <button
                    onClick={() => removeItem(product.id, variantId)}
                    className="text-stone-300 hover:text-stone-700 transition-colors"
                    aria-label="Supprimer"
                  >
                    <X size={14} strokeWidth={1.5} />
                  </button>

                  <div className="flex items-center border border-stone-200">
                    <button
                      onClick={() => updateQuantity(product.id, quantity - 1, variantId)}
                      disabled={quantity <= 1}
                      className="w-8 h-8 flex items-center justify-center text-stone-400 hover:text-stone-900 disabled:opacity-30 transition-colors"
                    >
                      <Minus size={11} strokeWidth={1.5} />
                    </button>
                    <span className="w-8 text-center text-xs font-medium text-stone-900">{quantity}</span>
                    <button
                      onClick={() => updateQuantity(product.id, quantity + 1, variantId)}
                      disabled={quantity >= stock}
                      className="w-8 h-8 flex items-center justify-center text-stone-400 hover:text-stone-900 disabled:opacity-30 transition-colors"
                    >
                      <Plus size={11} strokeWidth={1.5} />
                    </button>
                  </div>
                </div>

              </div>
            );
          })}
        </div>

        {/* ── Résumé latéral ───────────────────────────────────────────── */}
        <div className="lg:sticky lg:top-24 border border-stone-100 bg-stone-50 p-6 flex flex-col gap-5">
          <p className="text-[11px] tracking-[0.3em] uppercase text-stone-400">Récapitulatif</p>

          {/* Ligne articles */}
          <div className="flex flex-col gap-3">
            {items.map(({ product, quantity }) => (
              <div key={product.id} className="flex justify-between items-start gap-4">
                <span className="text-xs text-stone-600 truncate flex-1">
                  {product.title}
                  <span className="text-stone-400 ml-1">×{quantity}</span>
                </span>
                <span className="text-xs font-medium text-stone-900 shrink-0">
                  {formatPrice(product.price * quantity, product.currency ?? "CAD")}
                </span>
              </div>
            ))}
          </div>

          <div className="h-px bg-stone-200" />

          {/* Total */}
          <div className="flex items-center justify-between">
            <span className="text-sm text-stone-700">Total estimé</span>
            <span className="text-xl font-light text-stone-900">{formatPrice(total, currency)}</span>
          </div>

          <p className="text-[11px] text-stone-400 leading-relaxed">
            Livraison et taxes calculées à la commande.
          </p>

          <button
            onClick={() => navigate(ROUTES.CHECKOUT)}
            className="w-full bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.2em] uppercase hover:bg-stone-800 transition-colors"
          >
            Commander
          </button>

          <Link
            to={ROUTES.SHOPS}
            className="text-center text-xs text-stone-400 hover:text-stone-900 transition-colors"
          >
            ← Continuer mes achats
          </Link>
        </div>

      </div>
    </div>
  );
}
