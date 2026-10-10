import { Link, useNavigate } from "react-router-dom";
import { Minus, Plus, X, ShoppingBag, ArrowRight, Package } from "lucide-react";
import { toast } from "sonner";
import { useCartQuery, useAddToCart, useRemoveCartItem, useUpdateCartItemQty } from "../../../hooks/useCart";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { resolveImageUrl } from "../../../utils/resolveImageUrl";

export default function CartPage() {
  const navigate   = useNavigate();
  const { data, isLoading, isError } = useCartQuery();
  const addToCart  = useAddToCart();
  const removeItem = useRemoveCartItem();
  const updateQty  = useUpdateCartItemQty();

  const handleRemove = (item) => {
    removeItem.mutate(item.id, {
      onSuccess: () => {
        toast(`"${item.title_snapshot}" supprimé`, {
          duration: 5000,
          action: {
            label: "Annuler",
            onClick: () => {
              if (item.product_id) {
                addToCart.mutate({
                  product_id: item.product_id,
                  qty: item.qty,
                  ...(item.selected_attributes ? { selected_attributes: item.selected_attributes } : {}),
                  ...(item.variant_id ? { variant_id: item.variant_id } : {}),
                });
              }
            },
          },
        });
      },
    });
  };

  const allItems = !isError ? (data?.tenants?.flatMap((t) => t.items) ?? []) : [];
  const total = !isError ? (data?.total ?? 0) : 0;
  const currency = data?.currency ?? "USD";
  const hasOutOfStock = allItems.some(
    (item) => item.stock !== null && item.stock !== undefined && item.stock < item.qty
  );

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-stone-200 border-t-stone-600 rounded-full animate-spin" />
      </div>
    );
  }

  if (allItems.length === 0) {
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
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 sm:pt-14 pb-6 sm:pb-8 border-b border-stone-100">
        <p className="text-[11px] tracking-[0.3em] uppercase text-accent-500 mb-2">Mon panier</p>
        <h1 className="text-3xl sm:text-4xl font-serif font-light text-stone-900">
          {allItems.length} article{allItems.length > 1 ? "s" : ""}
        </h1>
      </div>

      {/* ── Contenu 2 colonnes ───────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-12 grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 sm:gap-12 items-start">

        {/* ── Liste articles ───────────────────────────────────────────── */}
        <div className="divide-y divide-stone-100">
          {allItems.map((item) => (
            <div key={item.id} className="flex gap-5 py-6">

              {/* Image produit */}
              <div className="w-24 h-32 bg-stone-100 shrink-0 overflow-hidden">
                {item.image_snapshot ? (
                  <img
                    src={resolveImageUrl(item.image_snapshot)}
                    alt={item.title_snapshot}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Package size={20} strokeWidth={1} className="text-stone-300" />
                  </div>
                )}
              </div>

              {/* Infos */}
              <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                <p className="text-sm font-medium text-stone-900 truncate">{item.title_snapshot}</p>
                {item.stock !== null && item.stock !== undefined && item.stock < item.qty && (
                  <p className="text-[11px] font-medium text-red-500">
                    {item.stock === 0 ? "Rupture de stock" : `Plus que ${item.stock} disponible${item.stock > 1 ? "s" : ""}`}
                  </p>
                )}
                <p className="text-sm font-medium text-stone-900 mt-auto">
                  {formatPrice(item.unit_price_snapshot * item.qty, item.currency ?? currency)}
                </p>
              </div>

              {/* Contrôles */}
              <div className="flex flex-col items-end justify-between shrink-0">
                <button
                  onClick={() => handleRemove(item)}
                  className="w-11 h-11 flex items-center justify-center text-stone-300 hover:text-red-400 active:scale-95 transition-all"
                  aria-label={`Supprimer ${item.title_snapshot}`}
                >
                  <X size={14} strokeWidth={1.5} />
                </button>

                <div className="flex items-center border border-stone-200">
                  <button
                    onClick={() => updateQty.mutate({ itemId: item.id, qty: item.qty - 1 })}
                    disabled={item.qty <= 1}
                    aria-label="Diminuer la quantité"
                    className="w-11 h-11 flex items-center justify-center text-stone-400 hover:text-stone-900 disabled:opacity-30 active:bg-stone-50 transition-colors"
                  >
                    <Minus size={11} strokeWidth={1.5} />
                  </button>
                  <span className="w-8 text-center text-xs font-medium text-stone-900">{item.qty}</span>
                  <button
                    onClick={() => updateQty.mutate({ itemId: item.id, qty: item.qty + 1 })}
                    disabled={item.stock !== null && item.stock !== undefined && item.qty >= item.stock}
                    aria-label="Augmenter la quantité"
                    className="w-11 h-11 flex items-center justify-center text-stone-400 hover:text-stone-900 disabled:opacity-30 active:bg-stone-50 transition-colors"
                  >
                    <Plus size={11} strokeWidth={1.5} />
                  </button>
                </div>
              </div>

            </div>
          ))}
        </div>

        {/* ── Résumé latéral ───────────────────────────────────────────── */}
        <div className="lg:sticky lg:top-[calc(6rem_+_var(--qa-h))] border border-stone-100 bg-stone-50 p-6 flex flex-col gap-5">

          {/* Barre livraison gratuite */}
          {(() => {
            const FREE = 75;
            const remaining = Math.max(0, FREE - total);
            const progress  = Math.min(100, (total / FREE) * 100);
            return (
              <div className="border border-stone-200 bg-white p-4">
                {remaining > 0 ? (
                  <p className="text-[11px] text-stone-600 mb-2">
                    Plus que{" "}
                    <span className="font-semibold text-stone-900">
                      {formatPrice(remaining, currency)}
                    </span>{" "}
                    pour la livraison gratuite
                  </p>
                ) : (
                  <p className="text-[11px] font-medium text-green-700 mb-2">
                    ✓ Livraison gratuite débloquée !
                  </p>
                )}
                <div className="h-1.5 bg-stone-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-stone-900 rounded-full transition-all duration-700"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <div className="flex justify-between mt-1.5">
                  <span className="text-[10px] text-stone-400">0 $</span>
                  <span className="text-[10px] text-stone-400">75 $ — Livraison offerte</span>
                </div>
              </div>
            );
          })()}

          <p className="text-[11px] tracking-[0.3em] uppercase text-stone-400">Récapitulatif</p>

          {/* Ligne articles */}
          <div className="flex flex-col gap-3">
            {allItems.map((item) => (
              <div key={item.id} className="flex justify-between items-start gap-4">
                <span className="text-xs text-stone-600 truncate flex-1">
                  {item.title_snapshot}
                  <span className="text-stone-400 ml-1">×{item.qty}</span>
                </span>
                <span className="text-xs font-medium text-stone-900 shrink-0">
                  {formatPrice(item.subtotal, item.currency ?? currency)}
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

          {hasOutOfStock && (
            <p className="text-[11px] text-red-500 leading-relaxed">
              Certains articles ne sont plus disponibles. Retirez-les pour continuer.
            </p>
          )}
          <button
            onClick={() => navigate(ROUTES.CHECKOUT)}
            disabled={hasOutOfStock}
            className="w-full bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.2em] uppercase hover:bg-stone-800 active:bg-stone-700 active:scale-[0.99] transition-all disabled:bg-stone-300 disabled:cursor-not-allowed"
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
