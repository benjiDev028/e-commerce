import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { MapPin, Package, CheckCircle, ShoppingBag } from "lucide-react";
import Stepper from "../../../components/ui/Stepper";
import { useCartQuery } from "../../../hooks/useCart";
import { useAuthStore } from "../../../store/authStore";
import { userApi } from "../../../lib/api/user.api";
import { orderApi } from "../../../lib/api/order.api";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";

const STEPS = ["Adresse", "Confirmation", "Succès"];

// ─── Step 0 — Sélection d'adresse ─────────────────────────────────────────────

function AddressStep({ userId, selected, onSelect, onNext }) {
  const { data: addresses = [], isLoading } = useQuery({
    queryKey: ["addresses", userId],
    queryFn: () => userApi.getAddresses(userId),
    enabled: !!userId,
  });

  if (isLoading) {
    return (
      <div className="space-y-3 animate-pulse">
        {[1, 2].map((k) => <div key={k} className="h-20 bg-stone-100" />)}
      </div>
    );
  }

  if (addresses.length === 0) {
    return (
      <div className="text-center py-10">
        <MapPin size={32} strokeWidth={1} className="text-stone-200 mx-auto mb-3" />
        <p className="text-sm text-stone-500 mb-4">Aucune adresse enregistrée.</p>
        <Link
          to={ROUTES.ACCOUNT_ADDRESSES}
          className="text-xs text-stone-900 border border-stone-900 px-4 py-2 hover:bg-stone-900 hover:text-white transition-colors"
        >
          Ajouter une adresse
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className="text-sm font-medium text-stone-900">Choisir une adresse de livraison</h2>
      <div className="space-y-3">
        {addresses.map((addr) => (
          <button
            key={addr.id}
            onClick={() => onSelect(addr)}
            className={cn(
              "w-full text-left border p-4 transition-colors",
              selected?.id === addr.id
                ? "border-accent-500 bg-accent-50"
                : "border-stone-200 hover:border-stone-400"
            )}
          >
            <div className="flex items-start justify-between">
              <div>
                {addr.label && (
                  <p className="text-xs font-medium text-stone-900 mb-1">{addr.label}</p>
                )}
                <p className="text-xs text-stone-600">{addr.number} {addr.street}</p>
                <p className="text-xs text-stone-500">{addr.postal_code} {addr.city}, {addr.province}</p>
              </div>
              {selected?.id === addr.id && (
                <CheckCircle size={16} strokeWidth={1.5} className="text-accent-500 shrink-0 mt-0.5" />
              )}
            </div>
          </button>
        ))}
      </div>

      <div className="flex items-center gap-3 pt-2">
        <button
          onClick={onNext}
          disabled={!selected}
          className="bg-stone-900 text-white text-xs px-6 py-3 font-medium tracking-[0.12em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Continuer →
        </button>
        <Link to={ROUTES.CART} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">
          ← Retour au panier
        </Link>
      </div>
    </div>
  );
}

// ─── Step 1 — Récap & confirmation ────────────────────────────────────────────

function ConfirmStep({ address, flatItems, total, currency, onBack, onConfirm, isPending }) {
  return (
    <div className="space-y-6">
      {/* Articles */}
      <div>
        <h2 className="text-sm font-medium text-stone-900 mb-3">
          Récapitulatif ({flatItems.length} article{flatItems.length > 1 ? "s" : ""})
        </h2>
        <div className="border border-stone-100 divide-y divide-stone-50">
          {flatItems.map((item) => (
            <div key={item.id} className="flex items-center gap-4 px-4 py-3">
              <div className="w-10 h-10 bg-stone-100 shrink-0 overflow-hidden">
                {item.image_snapshot ? (
                  <img src={item.image_snapshot} alt={item.title_snapshot} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Package size={14} strokeWidth={1} className="text-stone-300" />
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-stone-900 truncate">{item.title_snapshot}</p>
                <p className="text-xs text-stone-400">Qté : {item.qty}</p>
              </div>
              <p className="text-xs font-medium text-stone-900 shrink-0">
                {formatPrice(item.subtotal, item.currency ?? currency)}
              </p>
            </div>
          ))}
          <div className="flex justify-between items-center px-4 py-3 bg-stone-50">
            <span className="text-xs font-medium text-stone-700">Total</span>
            <span className="text-sm font-semibold text-stone-900">{formatPrice(total, currency)}</span>
          </div>
        </div>
      </div>

      {/* Adresse */}
      <div>
        <h2 className="text-sm font-medium text-stone-900 mb-3">Livraison à</h2>
        <div className="border border-stone-100 p-4 text-xs text-stone-600">
          {address.label && <p className="font-medium text-stone-900 mb-1">{address.label}</p>}
          <p>{address.number} {address.street}</p>
          <p>{address.postal_code} {address.city}, {address.province}</p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={onConfirm}
          disabled={isPending}
          className="bg-stone-900 text-white text-xs px-6 py-3 font-medium tracking-[0.12em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-50 flex items-center gap-2"
        >
          {isPending && <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
          {isPending ? "Traitement…" : "Passer la commande"}
        </button>
        <button onClick={onBack} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">
          ← Modifier l'adresse
        </button>
      </div>
    </div>
  );
}

// ─── Step 2 — Succès ───────────────────────────────────────────────────────────

function SuccessStep({ orderId }) {
  return (
    <div className="text-center py-10">
      <div className="w-14 h-14 bg-green-50 flex items-center justify-center mx-auto mb-5">
        <CheckCircle size={28} strokeWidth={1.5} className="text-green-600" />
      </div>
      <h2 className="text-lg font-light text-stone-900 tracking-wide mb-2">Commande confirmée !</h2>
      <p className="text-xs text-stone-500 mb-1">
        Merci pour votre achat. Vous allez recevoir un email de confirmation.
      </p>
      {orderId && (
        <p className="text-xs text-stone-400 font-mono mb-8">
          #{typeof orderId === "string" ? orderId.slice(-8).toUpperCase() : orderId}
        </p>
      )}
      <div className="flex items-center justify-center gap-3">
        <Link
          to={ROUTES.ACCOUNT_ORDERS}
          className="text-xs text-stone-900 border border-stone-900 px-5 py-2.5 hover:bg-stone-900 hover:text-white transition-colors"
        >
          Mes commandes
        </Link>
        <Link
          to={ROUTES.HOME}
          className="text-xs text-stone-500 hover:text-stone-900 transition-colors"
        >
          Continuer mes achats
        </Link>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function CheckoutPage() {
  const queryClient = useQueryClient();
  const { data: cart, isLoading } = useCartQuery();
  const user = useAuthStore((s) => s.user);
  const [step, setStep] = useState(0);
  const [address, setAddress] = useState(null);
  const [orderId, setOrderId] = useState(null);

  const flatItems = cart?.tenants?.flatMap((t) => t.items) ?? [];
  const total = cart?.total ?? 0;
  const currency = cart?.currency ?? "CAD";

  const { mutate: placeOrder, isPending } = useMutation({
    mutationFn: (data) => orderApi.create(data),
    onSuccess: (res) => {
      setOrderId(res?.id ?? res?.order_id ?? null);
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      setStep(2);
    },
    onError: (err) => {
      toast.error(err?.response?.data?.detail ?? "Erreur lors de la commande");
    },
  });

  // Panier vide → rediriger
  if (!isLoading && flatItems.length === 0 && step < 2) {
    return (
      <div className="min-h-screen bg-stone-50 flex flex-col items-center justify-center gap-4">
        <ShoppingBag size={40} strokeWidth={1} className="text-stone-300" />
        <p className="text-sm text-stone-500">Votre panier est vide.</p>
        <Link to={ROUTES.HOME} className="text-xs text-stone-900 border border-stone-900 px-5 py-2.5 hover:bg-stone-900 hover:text-white transition-colors">
          Explorer les produits
        </Link>
      </div>
    );
  }

  const handleConfirm = () => {
    placeOrder({
      address_id: address.id,
      items: flatItems.map((i) => ({ product_id: i.product_id, quantity: i.qty })),
    });
  };

  return (
    <div className="min-h-screen bg-stone-50">
      {/* Header */}
      <header className="bg-white border-b border-stone-100 px-6 h-16 flex items-center justify-between">
        <Link to={ROUTES.HOME} className="text-sm font-semibold tracking-[0.12em] uppercase text-stone-900">
          Multi
        </Link>
        <span className="text-xs text-stone-400">Paiement sécurisé</span>
      </header>

      {/* Stepper */}
      <div className="bg-white border-b border-stone-100 px-6 py-5 flex justify-center">
        <div className="w-full max-w-lg">
          <Stepper steps={STEPS} current={step} />
        </div>
      </div>

      {/* Contenu */}
      <div className="max-w-lg mx-auto px-6 py-12">
        <div className="bg-white border border-stone-100 p-8">
          {step === 0 && (
            <AddressStep
              userId={user?.id}
              selected={address}
              onSelect={setAddress}
              onNext={() => setStep(1)}
            />
          )}
          {step === 1 && (
            <ConfirmStep
              address={address}
              flatItems={flatItems}
              total={total}
              currency={currency}
              onBack={() => setStep(0)}
              onConfirm={handleConfirm}
              isPending={isPending}
            />
          )}
          {step === 2 && <SuccessStep orderId={orderId} />}
        </div>
      </div>
    </div>
  );
}
