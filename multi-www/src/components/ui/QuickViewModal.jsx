import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { X, ShoppingBag, Package, ArrowRight, Minus, Plus } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { productApi } from "../../lib/api/product.api";
import { useAddToCart } from "../../hooks/useCart";
import { useQuickViewStore } from "../../store/quickViewStore";
import { formatPrice } from "../../utils/formatPrice";
import { clientPrice, clientMinVariantPrice } from "../../utils/clientPrice";
import { resolveImageUrl } from "../../utils/resolveImageUrl";
import { ROUTES } from "../../constants/routes";

export default function QuickViewModal() {
  const { productId, close } = useQuickViewStore();
  const navigate  = useNavigate();
  const addToCart = useAddToCart();
  const [qty, setQty] = useState(1);

  const { data: product, isLoading } = useQuery({
    queryKey: ["product", productId],
    queryFn:  () => productApi.getById(productId),
    enabled:  !!productId,
  });

  useEffect(() => { setQty(1); }, [productId]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [close]);

  useEffect(() => {
    if (!productId) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [productId]);

  if (!productId) return null;

  const inStock  = product ? (product.stock ?? 0) > 0 : false;
  const maxQty   = Math.min(product?.stock ?? 1, 10);
  const hasVariants = product?.attributes?.length > 0 && product?.variants?.length > 0;

  const handleAdd = () => {
    if (!product) return;
    if (hasVariants) {
      navigate(ROUTES.PRODUCT(product));
      close();
      return;
    }
    addToCart.mutate({ product_id: product.id, qty }, {
      onSuccess: () => {
        toast.success(`${product.title} ajouté au panier`, {
          action: { label: "Voir le panier", onClick: () => navigate(ROUTES.CART) },
        });
        close();
      },
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Overlay */}
      <div
        onClick={close}
        className="absolute inset-0 bg-black/50 animate-fade-in"
      />

      {/* Modal */}
      <div className="relative bg-white w-full max-w-3xl max-h-[90vh] max-h-[90dvh] overflow-y-auto overscroll-contain sm:overflow-hidden animate-scale-in">
        <button
          onClick={close}
          className="absolute top-4 right-4 z-10 text-stone-400 hover:text-stone-900 transition-colors p-1"
          aria-label="Fermer"
        >
          <X size={18} strokeWidth={1.5} />
        </button>

        {isLoading || !product ? (
          <div className="flex items-center justify-center h-72">
            <div className="w-6 h-6 border-2 border-stone-200 border-t-stone-600 rounded-full animate-spin" />
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row">
            {/* Image */}
            <div className="sm:w-2/5 aspect-[4/3] sm:aspect-[3/4] bg-stone-50 shrink-0">
              {product.main_image ? (
                <img
                  src={resolveImageUrl(product.main_image)}
                  alt={product.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <Package size={32} strokeWidth={1} className="text-stone-300" />
                </div>
              )}
            </div>

            {/* Info */}
            <div className="flex-1 p-6 flex flex-col overflow-y-auto">
              {product.tenant_name && (
                <p className="text-[10px] uppercase tracking-widest text-accent-500 mb-2">
                  {product.tenant_name}
                </p>
              )}
              <h2 className="text-xl font-serif font-light text-stone-900 leading-snug mb-3">
                {product.title}
              </h2>
              {clientMinVariantPrice(product) ? (
                <div className="flex items-baseline gap-2 mb-4">
                  <p className="text-lg font-semibold text-stone-900">
                    {formatPrice(clientMinVariantPrice(product), product.currency ?? "USD")}
                  </p>
                  <p className="text-sm text-stone-400 line-through">
                    {formatPrice(clientPrice(product), product.currency ?? "USD")}
                  </p>
                </div>
              ) : (
                <p className="text-lg font-semibold text-stone-900 mb-4">
                  {formatPrice(clientPrice(product), product.currency ?? "USD")}
                </p>
              )}
              {product.description && (
                <p className="text-sm text-stone-500 leading-relaxed mb-6 line-clamp-4">
                  {product.description}
                </p>
              )}

              <div className="mt-auto space-y-3">
                {inStock ? (
                  <>
                    <div className="flex items-center border border-stone-200 w-fit">
                      <button
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        disabled={qty <= 1}
                        className="w-9 h-9 flex items-center justify-center text-stone-500 hover:text-stone-900 disabled:opacity-30 transition-colors"
                      >
                        <Minus size={11} strokeWidth={1.5} />
                      </button>
                      <span className="w-9 text-center text-sm font-medium text-stone-900">{qty}</span>
                      <button
                        onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
                        disabled={qty >= maxQty}
                        className="w-9 h-9 flex items-center justify-center text-stone-500 hover:text-stone-900 disabled:opacity-30 transition-colors"
                      >
                        <Plus size={11} strokeWidth={1.5} />
                      </button>
                    </div>
                    <button
                      onClick={handleAdd}
                      className="w-full flex items-center justify-center gap-2 bg-stone-900 text-white py-3.5 text-xs font-medium tracking-[0.18em] uppercase hover:bg-stone-800 transition-colors"
                    >
                      <ShoppingBag size={13} strokeWidth={1.5} />
                      {hasVariants ? "Choisir les options" : "Ajouter au panier"}
                    </button>
                  </>
                ) : (
                  <p className="text-xs text-stone-400 py-2">Produit indisponible</p>
                )}

                <Link
                  to={ROUTES.PRODUCT(product)}
                  onClick={close}
                  className="flex items-center justify-center gap-1.5 text-xs text-stone-500 hover:text-stone-900 transition-colors"
                >
                  Voir tous les détails <ArrowRight size={11} strokeWidth={1.5} />
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
