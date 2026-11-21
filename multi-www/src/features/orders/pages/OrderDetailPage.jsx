import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft, Package, MapPin, CheckCircle, Clock,
  Truck, XCircle, Store, AlertCircle, Star,
} from "lucide-react";
import { orderApi } from "../../../lib/api/order.api";
import { paymentApi } from "../../../lib/api/payment.api";
import { ROUTES } from "../../../constants/routes";
import InvoiceButton from "../../../components/ui/InvoiceButton";
import { formatPrice } from "../../../utils/formatPrice";
import { resolveImageUrl } from "../../../utils/resolveImageUrl";
import { cn } from "../../../utils/cn";
import ReviewModal from "../../reviews/ReviewModal";
import RefundSection from "../components/RefundSection";
import { apiErrorMessage } from "../../../utils/apiErrors";

// ─── Statuts ──────────────────────────────────────────────────────────────────

const STATUS = {
  PENDING:   { label: "En attente de confirmation", cls: "bg-amber-50 text-amber-700 border-amber-200",   Icon: Clock,         step: 0 },
  CONFIRMED: { label: "Confirmée",                  cls: "bg-blue-50 text-blue-700 border-blue-200",      Icon: CheckCircle,   step: 1 },
  SHIPPED:   { label: "Expédiée",                   cls: "bg-indigo-50 text-indigo-700 border-indigo-200",Icon: Truck,         step: 2 },
  DELIVERED: { label: "Livrée",                     cls: "bg-green-50 text-green-700 border-green-200",   Icon: CheckCircle,   step: 3 },
  CANCELLED: { label: "Annulée",                    cls: "bg-red-50 text-red-600 border-red-200",         Icon: XCircle,       step: -1 },
};

const EVENT_LABEL = {
  CREATED:   { label: "Commande passée",     Icon: Clock },
  PAID:      { label: "Paiement reçu",       Icon: CheckCircle },
  CONFIRMED: { label: "Commande confirmée",  Icon: CheckCircle },
  SHIPPED:   { label: "Colis expédié",       Icon: Truck },
  DELIVERED: { label: "Commande livrée",     Icon: CheckCircle },
  CANCELLED: { label: "Commande annulée",    Icon: XCircle },
};

function fmtDate(iso) {
  return new Date(iso).toLocaleDateString("fr-CA", {
    day: "2-digit", month: "long", year: "numeric",
  });
}
function fmtDateTime(iso) {
  return new Date(iso).toLocaleString("fr-CA", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

// ─── Timeline steps ───────────────────────────────────────────────────────────

const STEPS = ["Commandé", "Confirmé", "Expédié", "Livré"];

function Timeline({ currentStep }) {
  return (
    <div className="flex items-center gap-0 w-full">
      {STEPS.map((label, i) => {
        const done = i <= currentStep;
        const active = i === currentStep;
        return (
          <div key={label} className="flex items-center flex-1 last:flex-none">
            <div className="flex flex-col items-center gap-1.5 shrink-0">
              <div className={cn(
                "w-7 h-7 rounded-full flex items-center justify-center border-2 transition-colors",
                done ? "bg-stone-900 border-stone-900" : "bg-white border-stone-200",
                active && "ring-2 ring-stone-900 ring-offset-2"
              )}>
                {done ? (
                  <CheckCircle size={14} strokeWidth={2} className="text-white" />
                ) : (
                  <span className="text-[10px] text-stone-400 font-medium">{i + 1}</span>
                )}
              </div>
              <span className={cn(
                "text-[10px] whitespace-nowrap font-medium",
                done ? "text-stone-900" : "text-stone-400"
              )}>{label}</span>
            </div>
            {i < STEPS.length - 1 && (
              <div className={cn(
                "flex-1 h-0.5 mx-2 mb-5 transition-colors",
                i < currentStep ? "bg-stone-900" : "bg-stone-100"
              )} />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function OrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [reviewing, setReviewing] = useState(null); // article en cours de notation

  const { data: order, isLoading, isError } = useQuery({
    queryKey: ["my-order", id],
    queryFn: () => orderApi.getById(id),
    retry: 1,
  });

  const { mutate: cancelOrder, isPending: cancelling } = useMutation({
    mutationFn: () => orderApi.cancel(id, { reason: "Annulation demandée par le client" }),
    onSuccess: () => {
      toast.success("Commande annulée");
      queryClient.invalidateQueries({ queryKey: ["my-order", id] });
      queryClient.invalidateQueries({ queryKey: ["my-orders"] });
    },
    onError: () => toast.error("Impossible d'annuler cette commande"),
  });

  // « Payer maintenant » non abouti : nouvelle tentative (carte → page MaishaPay,
  // Mobile Money → nouvelle demande de validation sur le téléphone).
  const { mutate: retryPayment, isPending: retrying } = useMutation({
    mutationFn: () => paymentApi.retryByOrder(id),
    onSuccess: (res) => {
      if (res.payment_page_url) {
        window.location.href = res.payment_page_url;
        return;
      }
      toast.success(res.status === "PAID" ? "Paiement confirmé" : "Validez le paiement sur votre téléphone");
      queryClient.invalidateQueries({ queryKey: ["my-order", id] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, "Nouvelle tentative impossible")),
  });

  if (isLoading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-4 bg-stone-100 rounded w-32" />
        <div className="h-24 bg-stone-100 rounded" />
        <div className="h-40 bg-stone-100 rounded" />
      </div>
    );
  }

  if (isError || !order) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <AlertCircle size={36} strokeWidth={1} className="text-stone-200 mb-4" />
        <p className="text-sm font-medium text-stone-900 mb-1">Commande introuvable</p>
        <p className="text-xs text-stone-400 mb-6">Cette commande n'existe pas ou vous n'y avez pas accès.</p>
        <Link to={ROUTES.ACCOUNT_ORDERS} className="text-xs text-stone-900 border border-stone-900 px-4 py-2 hover:bg-stone-900 hover:text-white transition-colors">
          Mes commandes
        </Link>
      </div>
    );
  }

  const s = STATUS[order.status] ?? { label: order.status, cls: "bg-stone-100 text-stone-500 border-stone-200", Icon: Clock, step: 0 };
  const StatusIcon = s.Icon;
  const items = order.items ?? [];
  const addr = order.address_snapshot ?? {};
  const events = [...(order.events ?? [])].reverse();
  const isCancelled = order.status === "CANCELLED";
  // Déjà payée : l'annulation passe par refund@ (remboursement manuel)
  const paidAwaitingShop = order.status === "PENDING" && order.payment_status === "PAID";
  const canCancel = order.status === "PENDING" && !paidAwaitingShop;
  const awaitingPayment =
    order.status === "PENDING" && order.payment_timing === "PAY_NOW" && order.payment_status !== "PAID";

  return (
    <div className="space-y-6 max-w-2xl">
      {/* Back */}
      <button
        onClick={() => navigate(ROUTES.ACCOUNT_ORDERS)}
        className="inline-flex items-center gap-1.5 text-xs text-stone-400 hover:text-stone-900 transition-colors"
      >
        <ArrowLeft size={13} strokeWidth={1.5} /> Retour aux commandes
      </button>

      {/* Header */}
      <div className="bg-white border border-stone-100 p-6">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <p className="text-[10px] text-stone-400 uppercase tracking-widest mb-1">Commande</p>
            <h2 className="text-lg font-light text-stone-900 tracking-wide font-mono">
              #{order.order_code ?? (typeof id === "string" ? id.slice(-8).toUpperCase() : id)}
            </h2>
            {order.created_at && (
              <p className="text-xs text-stone-400 mt-1">Passée le {fmtDate(order.created_at)}</p>
            )}
            <InvoiceButton order={order} className="mt-3" />
          </div>
          <div className={cn("flex items-center gap-1.5 text-xs px-3 py-1.5 border font-medium shrink-0", s.cls)}>
            <StatusIcon size={12} strokeWidth={2} />
            {s.label}
          </div>
        </div>

        {awaitingPayment && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 bg-amber-50 border border-amber-200 px-4 py-3">
            <p className="text-xs text-amber-800">
              Paiement non confirmé. Sans paiement, la commande est annulée automatiquement au bout d'une heure.
            </p>
            <button
              onClick={() => retryPayment()}
              disabled={retrying}
              className="text-xs text-white bg-stone-900 px-4 py-2 hover:bg-stone-800 transition-colors disabled:opacity-50"
            >
              {retrying ? "Envoi…" : "Payer la commande"}
            </button>
          </div>
        )}

        {/* Progress bar — not shown if cancelled */}
        {!isCancelled && (
          <Timeline currentStep={s.step} />
        )}
        {isCancelled && order.cancellation_reason && (
          <div className="mt-4 bg-red-50 border border-red-100 px-4 py-3">
            <p className="text-xs text-red-700">
              <span className="font-medium">Motif d'annulation : </span>
              {order.cancellation_reason}
            </p>
          </div>
        )}
      </div>

      {/* Vendeur */}
      {order.tenant_name_snapshot && (
        <div className="bg-white border border-stone-100 px-5 py-4 flex items-center gap-3">
          <Store size={14} strokeWidth={1.5} className="text-stone-400 shrink-0" />
          <div>
            <p className="text-[10px] text-stone-400 uppercase tracking-wider">Vendu par</p>
            <p className="text-sm font-medium text-stone-800">{order.tenant_name_snapshot}</p>
          </div>
        </div>
      )}

      {/* Articles */}
      <div className="bg-white border border-stone-100">
        <div className="px-5 py-3.5 border-b border-stone-100 flex items-center justify-between">
          <p className="text-xs font-medium text-stone-700">
            Articles ({items.length})
          </p>
          <p className="text-xs text-stone-400">
            {formatPrice(order.total ?? 0, order.currency ?? "USD")}
          </p>
        </div>
        <div className="divide-y divide-stone-50">
          {items.map((item) => (
            <div key={item.id} className="flex items-center gap-4 px-5 py-4">
              <div className="w-14 h-14 bg-stone-50 shrink-0 overflow-hidden">
                {item.image_snapshot ? (
                  <img src={resolveImageUrl(item.image_snapshot)} alt={item.title_snapshot} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Package size={16} strokeWidth={1} className="text-stone-300" />
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-stone-900 truncate">{item.title_snapshot}</p>
                <p className="text-xs text-stone-400 mt-0.5">
                  {formatPrice(item.unit_price_snapshot ?? 0, order.currency ?? "USD")}
                  {" × "}{item.qty ?? 1}
                </p>
                {order.status === "DELIVERED" && item.product_id && (
                  <button
                    onClick={() => setReviewing({ id: item.product_id, title: item.title_snapshot })}
                    className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-accent-600 hover:text-accent-700"
                  >
                    <Star size={12} strokeWidth={1.8} /> Donner mon avis
                  </button>
                )}
              </div>
              <p className="text-sm font-medium text-stone-900 shrink-0">
                {formatPrice(item.line_total ?? (item.unit_price_snapshot ?? 0) * (item.qty ?? 1), order.currency ?? "USD")}
              </p>
            </div>
          ))}
        </div>

        {/* Totaux */}
        <div className="border-t border-stone-100 px-5 py-4 space-y-2">
          <div className="flex justify-between text-xs text-stone-500">
            <span>Sous-total</span>
            <span>{formatPrice(order.subtotal ?? order.total ?? 0, order.currency ?? "USD")}</span>
          </div>
          <div className="flex justify-between text-xs text-stone-500">
            <span>Livraison</span>
            <span>{(order.delivery_fee ?? 0) > 0 ? formatPrice(order.delivery_fee, order.currency ?? "USD") : "Gratuite"}</span>
          </div>
          <div className="flex justify-between text-sm font-semibold text-stone-900 pt-2 border-t border-stone-100">
            <span>Total</span>
            <span>{formatPrice(order.total ?? 0, order.currency ?? "USD")}</span>
          </div>
          {Number(order.service_fee_amount) > 0 && (
            <div className="flex justify-between text-[11px] text-stone-400">
              <span>dont frais de service (paiement et plateforme)</span>
              <span>{formatPrice(Number(order.service_fee_amount), order.currency ?? "USD")}</span>
            </div>
          )}
        </div>
      </div>

      {/* Adresse */}
      {order.address_snapshot && (
        <div className="bg-white border border-stone-100 px-5 py-4">
          <div className="flex items-center gap-2 mb-3">
            <MapPin size={13} strokeWidth={1.5} className="text-stone-400" />
            <p className="text-xs font-medium text-stone-700">Adresse de livraison</p>
          </div>
          {addr.label && <p className="text-xs font-medium text-stone-800 mb-1">{addr.label}</p>}
          {addr.number || addr.street ? (
            <>
              <p className="text-sm text-stone-700">{addr.number} {addr.street}</p>
              <p className="text-xs text-stone-500 mt-0.5">
                {addr.commune ? `${addr.commune}, ` : ""}{addr.postal_code} {addr.city}{addr.province ? `, ${addr.province}` : ""}
              </p>
            </>
          ) : addr.address_id ? (
            <p className="text-xs text-stone-500">Adresse enregistrée dans votre profil</p>
          ) : null}
        </div>
      )}

      {/* Historique des événements */}
      {events.length > 0 && (
        <div className="bg-white border border-stone-100 px-5 py-4">
          <p className="text-xs font-medium text-stone-700 mb-4">Historique</p>
          <div className="space-y-3">
            {events.map((evt, i) => {
              const e = EVENT_LABEL[evt.event_type] ?? { label: evt.event_type, Icon: Clock };
              const EIcon = e.Icon;
              return (
                <div key={evt.id ?? i} className="flex items-start gap-3">
                  <div className="w-6 h-6 bg-stone-50 flex items-center justify-center shrink-0 mt-0.5">
                    <EIcon size={11} strokeWidth={1.5} className="text-stone-500" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-stone-800">{e.label}</p>
                    {evt.created_at && (
                      <p className="text-[10px] text-stone-400 mt-0.5">{fmtDateTime(evt.created_at)}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <RefundSection orderId={order.id} orderStatus={order.status} />

      {paidAwaitingShop && (
        <p className="text-xs text-green-800 bg-green-50 border border-green-200 px-4 py-3 leading-relaxed">
          Paiement reçu. La boutique doit maintenant confirmer votre commande : vous serez prévenu
          par e-mail. Pour l'annuler, écrivez à{" "}
          <a href="mailto:refund@zariha.com" className="underline">refund@zariha.com</a>.
        </p>
      )}

      {/* Actions */}
      {canCancel && (
        <div className="flex items-center gap-3">
          <button
            onClick={() => cancelOrder()}
            disabled={cancelling}
            className="text-xs text-red-600 border border-red-200 px-4 py-2 hover:bg-red-50 transition-colors disabled:opacity-50 flex items-center gap-1.5"
          >
            {cancelling && <div className="w-3 h-3 border border-red-400/40 border-t-red-600 rounded-full animate-spin" />}
            Annuler la commande
          </button>
        </div>
      )}
      {reviewing && <ReviewModal product={reviewing} onClose={() => setReviewing(null)} />}
    </div>
  );
}
