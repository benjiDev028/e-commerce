import { useEffect, useRef } from "react";
import { X, ShoppingBag, Minus, Plus, Package, ArrowRight } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useCartDrawerStore } from "../../../store/cartDrawerStore";
import { useCartQuery, useAddToCart, useRemoveCartItem, useUpdateCartItemQty } from "../../../hooks/useCart";
import { formatPrice } from "../../../utils/formatPrice";
import { clientPrice } from "../../../utils/clientPrice";
import ServiceFeeLine from "./ServiceFeeLine";
import { ROUTES } from "../../../constants/routes";
import { cn } from "../../../utils/cn";
import { resolveImageUrl } from "../../../utils/resolveImageUrl";
import { useSuggestedProducts } from "../../../hooks/useSuggestedProducts";
import { setCheckoutShop } from "../../checkout/checkoutShop";

export default function CartDrawer() {
  const { isOpen, close } = useCartDrawerStore();
  const navigate   = useNavigate();
  const prevOpenRef = useRef(isOpen);
  const { data, isLoading, isError } = useCartQuery();

  // Retourner le focus sur le bouton panier quand le drawer se ferme
  useEffect(() => {
    if (prevOpenRef.current && !isOpen) {
      const trigger = document.querySelector("[data-cart-trigger]");
      trigger?.focus();
    }
    prevOpenRef.current = isOpen;
  }, [isOpen]);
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
  const shopCount = !isError ? (data?.tenants?.length ?? 0) : 0;
  // Suggestions chargées seulement quand le tiroir est ouvert et vide
  const suggested = useSuggestedProducts({ enabled: isOpen && !isLoading && allItems.length === 0 });
  const total    = !isError ? (data?.total ?? 0) : 0;
  const currency = data?.currency ?? "USD";
  // Bloque le checkout si un article a un stock inférieur à la quantité demandée
  const hasOutOfStock = allItems.some(
    (item) => item.stock !== null && item.stock !== undefined && item.stock < item.qty
  );

  return (
    <>
      {/* Overlay */}
      <div
        onClick={close}
        className={cn(
          "fixed inset-0 z-40 bg-black/40 transition-opacity duration-300",
          isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        )}
      />

      {/* Panel */}
      <div
        className={cn(
          "fixed right-0 top-[var(--qa-h)] bottom-0 z-50 w-full bg-white flex flex-col shadow-2xl transition-transform duration-300",
          // Garde 48px à gauche sur les petits écrans pour fermer par clic overlay
          "[max-width:min(400px,calc(100vw-48px))]",
          isOpen ? "translate-x-0" : "translate-x-full"
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 h-16 border-b border-stone-100">
          <div className="flex items-center gap-2">
            <ShoppingBag size={15} strokeWidth={1.5} className="text-stone-700" />
            <p className="text-xs font-semibold tracking-[0.2em] uppercase text-stone-900">
              Mon panier{allItems.length > 0 && ` (${allItems.length})`}
            </p>
          </div>
          <button
            onClick={close}
            className="text-stone-400 hover:text-stone-900 transition-colors w-11 h-11 flex items-center justify-center -mr-2"
            aria-label="Fermer le panier"
          >
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto">
          {isLoading ? (
            <div className="flex items-center justify-center h-32">
              <div className="w-5 h-5 border-2 border-stone-200 border-t-stone-600 rounded-full animate-spin" />
            </div>
          ) : allItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center min-h-full py-16 px-6 text-center">
              <ShoppingBag size={36} strokeWidth={1} className="text-stone-200 mb-4" />
              <p className="text-sm text-stone-900 font-medium mb-1">Votre panier est vide</p>
              <p className="text-xs text-stone-400 mb-6 leading-relaxed">
                Ajoutez des articles pour commencer.
              </p>
              <button
                onClick={() => { close(); navigate(ROUTES.SHOPS); }}
                className="text-xs tracking-[0.2em] uppercase text-stone-900 border border-stone-900 px-5 py-2.5 hover:bg-stone-900 hover:text-white transition-colors"
              >
                Découvrir les boutiques
              </button>

              {suggested.products.length > 0 && (
                <div className="w-full mt-12 text-left">
                  <p className="text-[11px] tracking-[0.3em] uppercase text-stone-400 mb-4">{suggested.title}</p>
                  <div className="divide-y divide-stone-50">
                    {suggested.products.slice(0, 4).map((p) => (
                      <Link
                        key={p.id}
                        to={ROUTES.PRODUCT(p)}
                        onClick={close}
                        className="flex items-center gap-3 py-3 group"
                      >
                        <div className="w-12 h-14 bg-stone-100 shrink-0 overflow-hidden">
                          {p.main_image ? (
                            <img src={resolveImageUrl(p.main_image)} alt={p.title} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <Package size={14} strokeWidth={1} className="text-stone-300" />
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-stone-900 line-clamp-2 group-hover:text-accent-600 transition-colors">{p.title}</p>
                          <p className="text-xs text-stone-500 mt-0.5">{formatPrice(clientPrice(p), p.currency)}</p>
                        </div>
                        <ArrowRight size={13} strokeWidth={1.5} className="text-stone-300 group-hover:text-stone-900 transition-colors shrink-0" />
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="divide-y divide-stone-50 px-5">
              {allItems.map((item) => (
                <div key={item.id} className="flex gap-4 py-4">
                  <div className="w-16 h-20 bg-stone-100 shrink-0 overflow-hidden">
                    {item.image_snapshot ? (
                      <img
                        src={resolveImageUrl(item.image_snapshot)}
                        alt={item.title_snapshot}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Package size={16} strokeWidth={1} className="text-stone-300" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col gap-1">
                    <div className="flex items-start gap-1.5">
                      <p className="text-xs font-medium text-stone-900 leading-snug line-clamp-2 flex-1">
                        {item.title_snapshot}
                      </p>
                      {item.stock !== null && item.stock !== undefined && item.stock === 0 && (
                        <span className="shrink-0 text-[10px] font-medium text-red-500 bg-red-50 px-1.5 py-0.5 leading-none">
                          Rupture
                        </span>
                      )}
                    </div>
                    {item.stock !== null && item.stock !== undefined && item.stock < item.qty && (
                      <p className="text-[11px] font-medium text-red-500">
                        {item.stock === 0
                          ? "Rupture de stock"
                          : `Plus que ${item.stock} disponible${item.stock > 1 ? "s" : ""}`}
                      </p>
                    )}
                    <p className="text-xs font-semibold text-stone-900">
                      {formatPrice(item.client_subtotal || item.unit_price_snapshot * item.qty, currency)}
                    </p>

                    <div className="flex items-center justify-between mt-auto">
                      <div className="flex items-center border border-stone-200">
                        <button
                          onClick={() => updateQty.mutate({ itemId: item.id, qty: item.qty - 1 })}
                          disabled={item.qty <= 1}
                          aria-label="Diminuer la quantité"
                          className="w-11 h-11 flex items-center justify-center text-stone-400 hover:text-stone-900 disabled:opacity-30 transition-colors active:bg-stone-50"
                        >
                          <Minus size={12} strokeWidth={1.5} />
                        </button>
                        <span className="w-8 text-center text-xs font-medium text-stone-900">
                          {item.qty}
                        </span>
                        <button
                          onClick={() => updateQty.mutate({ itemId: item.id, qty: item.qty + 1 })}
                          disabled={item.stock !== null && item.stock !== undefined && item.qty >= item.stock}
                          aria-label="Augmenter la quantité"
                          className="w-11 h-11 flex items-center justify-center text-stone-400 hover:text-stone-900 disabled:opacity-30 transition-colors active:bg-stone-50"
                        >
                          <Plus size={12} strokeWidth={1.5} />
                        </button>
                      </div>
                      <button
                        onClick={() => handleRemove(item)}
                        className="text-stone-300 hover:text-red-400 transition-colors w-11 h-11 flex items-center justify-center active:scale-95"
                        aria-label={`Supprimer ${item.title_snapshot}`}
                      >
                        <X size={14} strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        {allItems.length > 0 && (
          <div className="border-t border-stone-100 px-5 py-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-stone-600">Total estimé</span>
              <span className="text-lg font-semibold text-stone-900">
                {formatPrice(total, currency)}
              </span>
            </div>
            <ServiceFeeLine amount={!isError ? data?.service_fee : 0} fees={data?.fees} currency={currency} className="-mt-2" />

            {hasOutOfStock && (
              <p className="text-[11px] text-red-500 leading-relaxed bg-red-50 border border-red-100 px-3 py-2">
                Certains articles ne sont plus disponibles en quantité suffisante. Retirez-les pour continuer.
              </p>
            )}

            {shopCount > 1 ? (
              <>
                <p className="text-[11px] text-stone-500 leading-relaxed">
                  Vos articles viennent de {shopCount} boutiques : chacune se commande et se paie séparément.
                </p>
                <button
                  onClick={() => { close(); navigate(ROUTES.CART); }}
                  className="w-full bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.2em] uppercase hover:bg-stone-800 transition-colors flex items-center justify-center gap-2"
                >
                  Choisir la boutique <ArrowRight size={12} strokeWidth={1.5} />
                </button>
              </>
            ) : (
              <button
                onClick={() => {
                  const tenantId = data?.tenants?.[0]?.tenant_id;
                  setCheckoutShop(tenantId);
                  close();
                  navigate(ROUTES.CHECKOUT, { state: { tenantId } });
                }}
                disabled={hasOutOfStock}
                className="w-full bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.2em] uppercase hover:bg-stone-800 transition-colors flex items-center justify-center gap-2 disabled:bg-stone-300 disabled:cursor-not-allowed"
              >
                Commander <ArrowRight size={12} strokeWidth={1.5} />
              </button>
            )}
            <Link
              to={ROUTES.CART}
              onClick={close}
              className="text-center text-xs text-stone-400 hover:text-stone-900 transition-colors"
            >
              Voir le panier complet
            </Link>
          </div>
        )}
      </div>
    </>
  );
}
