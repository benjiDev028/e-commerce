import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { Search, PackageSearch } from "lucide-react";
import { orderApi } from "../../../lib/api/order.api";
import InvoiceButton from "../../../components/ui/InvoiceButton";
import RefundSection from "../components/RefundSection";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";

// ─── Statuts ──────────────────────────────────────────────────────────────────

const STATUS = {
  PENDING:   { label: "En attente",  cls: "bg-amber-50 text-amber-700" },
  CONFIRMED: { label: "Confirmée",   cls: "bg-blue-50 text-blue-700" },
  SHIPPED:   { label: "Expédiée",    cls: "bg-indigo-50 text-indigo-700" },
  DELIVERED: { label: "Livrée",      cls: "bg-green-50 text-green-700" },
  CANCELLED: { label: "Annulée",     cls: "bg-red-50 text-red-600" },
};

const PAYMENT_STATUS = {
  UNPAID:  { label: "Non payée",   cls: "bg-stone-100 text-stone-600" },
  PENDING: { label: "En attente de paiement", cls: "bg-amber-50 text-amber-700" },
  PAID:    { label: "Payée",       cls: "bg-green-50 text-green-700" },
  FAILED:  { label: "Paiement échoué", cls: "bg-red-50 text-red-600" },
  EXPIRED: { label: "Paiement expiré", cls: "bg-stone-100 text-stone-500" },
  REFUNDED:      { label: "Remboursée", cls: "bg-blue-50 text-blue-700" },
  PART_REFUNDED: { label: "Remboursée en partie", cls: "bg-blue-50 text-blue-700" },
};

function fmtDate(iso) {
  return new Date(iso).toLocaleDateString("fr-CA", {
    day: "2-digit", month: "short", year: "numeric",
  });
}

// ─── Suivi guest (F7) ─────────────────────────────────────────────────────────
// Un client en commande guest (sans compte) suit sa commande avec le
// order_code reçu au checkout + son email.

export default function GuestOrderTrackingPage() {
  const [searchParams] = useSearchParams();
  // ?code= (page de retour de paiement) et ?email= (liens des emails) : avec
  // les deux, la commande s'affiche directement, facture comprise.
  const [orderCode, setOrderCode] = useState(searchParams.get("code") ?? "");
  const [email, setEmail] = useState(searchParams.get("email") ?? "");
  const [searched, setSearched] = useState(
    () => (searchParams.get("code") ?? "").length >= 8 && (searchParams.get("email") ?? "").includes("@")
  );

  const { data: order, isLoading, isError } = useQuery({
    queryKey: ["guest-order", searched ? orderCode.toUpperCase() : "__none__", searched ? email : "__none__"],
    queryFn: () => orderApi.trackGuest({ order_code: orderCode.toUpperCase(), email }),
    enabled: searched && orderCode.trim().length >= 8 && email.includes("@"),
    retry: false,
  });

  const canSubmit = orderCode.trim().length >= 8 && email.includes("@");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (canSubmit) setSearched(true);
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      <div className="mb-8 text-center">
        <PackageSearch className="w-10 h-10 mx-auto mb-3 text-stone-400" />
        <h1 className="text-2xl font-semibold text-stone-800">Suivi de commande</h1>
        <p className="text-sm text-stone-500 mt-1">
          Entrez le numéro de commande reçu au checkout et l'email utilisé
          lors de la commande.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-stone-200 p-5 space-y-4">
        <div>
          <label className="block text-sm font-medium text-stone-700 mb-1">
            Numéro de commande
          </label>
          <input
            value={orderCode}
            onChange={(e) => { setOrderCode(e.target.value.toUpperCase()); setSearched(false); }}
            placeholder="ex : A1B2C3D4"
            maxLength={8}
            autoComplete="off"
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm uppercase tracking-widest focus:outline-none focus:ring-2 focus:ring-stone-400"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-stone-700 mb-1">
            Email de la commande
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => { setEmail(e.target.value); setSearched(false); }}
            placeholder="vous@exemple.com"
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-stone-400"
          />
        </div>
        <button
          type="submit"
          disabled={!canSubmit || isLoading}
          className="inline-flex items-center gap-2 w-full justify-center rounded-lg bg-stone-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Search className="w-4 h-4" />
          Suivre ma commande
        </button>
      </form>

      {searched && isLoading && (
        <div className="mt-6 bg-white rounded-xl border border-stone-200 p-5 animate-pulse">
          <div className="h-4 bg-stone-100 rounded w-1/2 mb-3" />
          <div className="h-4 bg-stone-100 rounded w-3/4" />
        </div>
      )}

      {searched && !isLoading && isError && (
        <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          Commande introuvable. Vérifiez le numéro et l'email, ou utilisez
          l'email reçu dans votre e-mail de confirmation.
        </div>
      )}

      {searched && !isLoading && order && (
        <div className="mt-6 bg-white rounded-xl border border-stone-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-100 flex items-center justify-between flex-wrap gap-2">
            <div>
              <p className="text-xs text-stone-400 uppercase tracking-wide">Commande</p>
              <p className="font-mono font-semibold text-stone-800">{order.order_code}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-stone-400 uppercase tracking-wide">Passée le</p>
              <p className="text-sm text-stone-600">{fmtDate(order.created_at)}</p>
              <InvoiceButton order={order} guest={{ email }} className="mt-2" />
            </div>
          </div>

          <div className="px-5 py-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-lg bg-stone-50 p-3">
              <p className="text-xs text-stone-500 mb-1">Statut</p>
              {(() => { const s = STATUS[order.status] ?? { label: order.status, cls: "bg-stone-100 text-stone-500" };
                return <span className={cn("inline-block rounded-full px-3 py-1 text-xs font-medium", s.cls)}>{s.label}</span>; })()}
            </div>
            <div className="rounded-lg bg-stone-50 p-3">
              <p className="text-xs text-stone-500 mb-1">Paiement</p>
              {(() => { const s = PAYMENT_STATUS[order.payment_status] ?? { label: order.payment_status, cls: "bg-stone-100 text-stone-500" };
                return <span className={cn("inline-block rounded-full px-3 py-1 text-xs font-medium", s.cls)}>{s.label}</span>; })()}
            </div>
          </div>

          {order.cancellation_reason && (
            <div className="mx-5 mb-4 rounded-lg border border-red-100 bg-red-50 p-3 text-xs text-red-700">
              {order.cancellation_reason}
            </div>
          )}

          <div className="px-5 pb-4">
            <p className="text-xs text-stone-400 uppercase tracking-wide mb-2">
              {(order.items ?? []).length} article(s)
            </p>
            <ul className="divide-y divide-stone-50">
              {(order.items ?? []).map((item) => (
                <li key={item.id ?? item.product_id} className="py-2 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-stone-700">{item.title_snapshot}</p>
                    <p className="text-xs text-stone-400">× {item.qty}</p>
                  </div>
                  <p className="text-sm text-stone-600">
                    {formatPrice(Number(item.line_total), order.currency)}
                  </p>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between pt-3 mt-2 border-t border-stone-100">
              <span className="text-sm text-stone-500">Total</span>
              <span className="font-semibold text-stone-800">
                {formatPrice(Number(order.total), order.currency)}
              </span>
            </div>
          </div>
          <RefundSection
            guest={{ order_code: order.order_code, email }}
            orderStatus={order.status}
            className="mx-5 mb-5"
          />
        </div>
      )}
    </div>
  );
}