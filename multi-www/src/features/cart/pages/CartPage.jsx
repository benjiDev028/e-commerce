import { Link, useNavigate } from "react-router-dom";
import { Minus, Plus, X, ShoppingBag, ArrowRight, Package } from "lucide-react";
import { toast } from "sonner";
import { useCartQuery, useAddToCart, useRemoveCartItem, useUpdateCartItemQty } from "../../../hooks/useCart";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import ServiceFeeLine from "../components/ServiceFeeLine";
import { resolveImageUrl } from "../../../utils/resolveImageUrl";
import { useSuggestedProducts } from "../../../hooks/useSuggestedProducts";
import ProductRail from "../../../components/ui/ProductRail";
import { cn } from "../../../utils/cn";
import { setCheckoutShop } from "../../checkout/checkoutShop";

export default function CartPage() {
  const navigate   = useNavigate();
  const { data, isLoading, isError } = useCartQuery();
  const addToCart  = useAddToCart();
  const removeItem = useRemoveCartItem();
  const updateQty  = useUpdateCartItemQty();
  const suggested  = useSuggestedProducts();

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
  const groups = !isError ? (data?.tenants ?? []) : [];
  // Comme le badge du panier : nombre d'articles (quantités), pas de lignes
  const itemCount = allItems.reduce((n, i) => n + i.qty, 0);
  // Un panier se commande boutique par boutique (une commande, un paiement chacune)
  const multiShop = groups.length > 1;
  const isOut = (item) => item.stock !== null && item.stock !== undefined && item.stock < item.qty;
  const groupOutOfStock = (g) => g.items.some(isOut);
  const goCheckout = (tenantId) => {
    setCheckoutShop(tenantId);
    navigate(ROUTES.CHECKOUT, { state: { tenantId } });
  };

  const renderItem = (item) => (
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
          {formatPrice(item.client_subtotal || item.unit_price_snapshot * item.qty, item.currency ?? currency)}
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
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-6 py-16">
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

        <ProductRail
          className="w-full max-w-7xl mx-auto mt-20 text-left"
          eyebrow={suggested.eyebrow}
          title={suggested.title}
          products={suggested.products}
          isLoading={suggested.isLoading}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white">

      {/* ── En-tête ──────────────────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 sm:pt-14 pb-6 sm:pb-8 border-b border-stone-100">
        <p className="text-[11px] tracking-[0.3em] uppercase text-accent-500 mb-2">Mon panier</p>
        <h1 className="text-3xl sm:text-4xl font-serif font-light text-stone-900">
          {itemCount} article{itemCount > 1 ? "s" : ""}
        </h1>
      </div>

      {/* ── Contenu 2 colonnes ───────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-12 grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 sm:gap-12 items-start">

        {/* ── Liste articles ───────────────────────────────────────────── */}
        <div className="flex flex-col gap-8">
          {groups.map((g) => (
            <section key={g.tenant_id} className={cn(multiShop && "border border-stone-100")}>
              {multiShop && (
                <div className="flex items-center justify-between gap-3 px-4 py-3 bg-stone-50 border-b border-stone-100">
                  <p className="text-xs font-medium text-stone-900 truncate">{g.tenant_name}</p>
                  <p className="text-xs text-stone-500 shrink-0">{formatPrice(g.total || g.subtotal, currency)}</p>
                </div>
              )}
              <div className={cn("divide-y divide-stone-100", multiShop && "px-4")}>
                {g.items.map(renderItem)}
              </div>
              {multiShop && (
                <div className="px-4 pb-4 pt-1">
                  <button
                    onClick={() => goCheckout(g.tenant_id)}
                    disabled={groupOutOfStock(g)}
                    className="w-full sm:w-auto bg-stone-900 text-white px-6 py-3 text-xs font-medium tracking-[0.15em] uppercase hover:bg-stone-800 transition-colors disabled:bg-stone-300 disabled:cursor-not-allowed"
                  >
                    Commander chez {g.tenant_name}
                  </button>
                </div>
              )}
            </section>
          ))}
        </div>

        {/* ── Résumé latéral ───────────────────────────────────────────── */}
        <div className="lg:sticky lg:top-[calc(6rem_+_var(--qa-h))] border border-stone-100 bg-stone-50 p-6 flex flex-col gap-5">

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
                  {formatPrice(item.client_subtotal || item.subtotal, item.currency ?? currency)}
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
          <ServiceFeeLine amount={!isError ? data?.service_fee : 0} fees={data?.fees} currency={currency} className="-mt-3" />

          <p className="text-[11px] text-stone-400 leading-relaxed">
            Livraison et taxes calculées à la commande.
          </p>

          {hasOutOfStock && (
            <p className="text-[11px] text-red-500 leading-relaxed">
              Certains articles ne sont plus disponibles. Retirez-les pour continuer.
            </p>
          )}
          {multiShop ? (
            <p className="text-[11px] text-stone-600 leading-relaxed bg-white border border-stone-200 px-3 py-2.5">
              Vos articles viennent de {groups.length} boutiques. Chaque boutique livre séparément :
              commandez-les une par une avec le bouton sous chaque boutique.
            </p>
          ) : (
            <button
              onClick={() => goCheckout(groups[0]?.tenant_id)}
              disabled={hasOutOfStock}
              className="w-full bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.2em] uppercase hover:bg-stone-800 active:bg-stone-700 active:scale-[0.99] transition-all disabled:bg-stone-300 disabled:cursor-not-allowed"
            >
              Commander
            </button>
          )}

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
