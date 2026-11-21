import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft, Copy, Check, Package, MapPin, AlertTriangle, User,
} from "lucide-react";
import { orderApi } from "../../../lib/api/order.api";
import { ROUTES } from "../../../constants/routes";
import InvoiceButton from "../../../components/ui/InvoiceButton";
import { formatPrice } from "../../../utils/formatPrice";
import OrderFeeRows from "../../../components/common/OrderFeeRows";
import { cn } from "../../../utils/cn";
import { ORDER_STATUS } from "./DashboardOrdersPage";
import { apiErrorMessage } from "../../../utils/apiErrors";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatFullDate(iso) {
  return new Date(iso).toLocaleString("fr-FR", {
    day: "numeric", month: "long", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

function StatusPill({ status }) {
  const cfg = ORDER_STATUS[status] ?? { label: status, cls: "bg-stone-100 text-stone-500" };
  return (
    <span className={cn("text-xs px-2.5 py-1 font-medium", cfg.cls)}>{cfg.label}</span>
  );
}

function AddressBlock({ snapshot }) {
  if (!snapshot) return <p className="text-xs text-stone-400 italic">Aucune adresse enregistrée</p>;
  const addr = snapshot;
  if (addr.number || addr.street) {
    return (
      <>
        <span className="text-sm text-stone-900">
          {addr.number} {addr.street}
        </span>
        <span className="text-xs text-stone-500 mt-0.5">
          {addr.commune ? `${addr.commune}, ` : ""}{addr.postal_code} {addr.city}{addr.province ? `, ${addr.province}` : ""}
        </span>
      </>
    );
  }
  if (addr.address_id) {
    return <span className="text-xs text-stone-500 font-mono">Réf : {addr.address_id}</span>;
  }
  return null;
}

// ─── Actions contextuelles ────────────────────────────────────────────────────

function ContextualActions({ order, onStatusChange, isMutating }) {
  const [confirming, setConfirming] = useState(false);

  if (order.status === "CANCELLED") {
    return (
      <div className="text-xs text-stone-400 italic">Commande annulée — aucune action disponible.</div>
    );
  }

  if (order.status === "DELIVERED") {
    return (
      <p className="text-xs text-stone-500 leading-relaxed">
        Commande livrée. Le client peut signaler un problème pendant 7 jours : les réclamations
        apparaissent dans{" "}
        <Link to={ROUTES.DASHBOARD_REFUNDS} className="underline underline-offset-2 text-stone-800">Remboursements</Link>.
      </p>
    );
  }

  // « Payer maintenant » non payé : le backend refuse de traiter la commande.
  const awaitingPayment = order.payment_timing === "PAY_NOW" && order.payment_status !== "PAID";

  return (
    <div className="flex flex-col gap-4">
      {awaitingPayment && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-4 py-3">
          En attente du paiement du client. Ne préparez pas la commande : vous pourrez la
          confirmer dès que le paiement aboutit.
        </p>
      )}
      {order.status === "PENDING" && order.payment_status === "PAID" && (
        <p className="text-xs text-green-800 bg-green-50 border border-green-200 px-4 py-3">
          Paiement reçu. Confirmez la commande pour la préparer, ou annulez-la si vous ne pouvez pas
          la servir : le client sera remboursé.
        </p>
      )}
      <div className="flex items-center gap-3">
        {order.status === "PENDING" && (
          <>
            <button
              onClick={() => onStatusChange("CONFIRM")}
              disabled={isMutating || awaitingPayment}
              className="bg-stone-900 text-white px-5 py-2.5 text-xs font-medium tracking-[0.12em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-50"
            >
              {isMutating ? "En cours…" : "Confirmer la commande"}
            </button>
            <button
              onClick={() => setConfirming(true)}
              disabled={isMutating}
              className="border border-red-200 text-red-600 px-5 py-2.5 text-xs font-medium hover:bg-red-50 transition-colors disabled:opacity-50"
            >
              Annuler
            </button>
          </>
        )}
        {order.status === "CONFIRMED" && (
          <button
            onClick={() => onStatusChange("SHIP")}
            disabled={isMutating || awaitingPayment}
            className="bg-stone-900 text-white px-5 py-2.5 text-xs font-medium tracking-[0.12em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-50"
          >
            {isMutating ? "En cours…" : "Marquer comme expédiée"}
          </button>
        )}
        {order.status === "SHIPPED" && (
          <button
            onClick={() => onStatusChange("DELIVER")}
            disabled={isMutating || awaitingPayment}
            className="bg-stone-900 text-white px-5 py-2.5 text-xs font-medium tracking-[0.12em] uppercase hover:bg-stone-800 transition-colors disabled:opacity-50"
          >
            {isMutating ? "En cours…" : "Confirmer la livraison"}
          </button>
        )}
      </div>

      {confirming && (
        <div className="flex items-start gap-3 bg-red-50 border border-red-100 p-4 max-w-sm">
          <AlertTriangle size={14} className="text-red-500 mt-0.5 shrink-0" strokeWidth={1.5} />
          <div className="flex flex-col gap-3">
            <p className="text-xs text-red-800">
              Êtes-vous sûr de vouloir annuler cette commande ? Le client sera notifié.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => { onStatusChange("CANCEL"); setConfirming(false); }}
                disabled={isMutating}
                className="bg-red-600 text-white px-4 py-1.5 text-xs font-medium hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                Confirmer l'annulation
              </button>
              <button
                onClick={() => setConfirming(false)}
                className="text-stone-500 px-3 py-1.5 text-xs hover:text-stone-900 transition-colors"
              >
                Retour
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DashboardOrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [copied, setCopied] = useState(false);

  const { data: order, isLoading, isError } = useQuery({
    queryKey: ["tenant-order", id],
    queryFn: () => orderApi.getById(id),
    retry: 1,
  });

  const { mutate: transition, isPending: isTransitioning } = useMutation({
    mutationFn: (action) => orderApi.transition(id, { action }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tenant-order", id] });
      queryClient.invalidateQueries({ queryKey: ["tenant-orders"] });
      toast.success("Commande mise à jour");
    },
    onError: (err) => {
      toast.error(apiErrorMessage(err, "Erreur lors de la mise à jour"));
    },
  });

  const { mutate: cancelOrder, isPending: isCancelling } = useMutation({
    mutationFn: () => orderApi.cancel(id, { reason: "Annulation par le propriétaire de la boutique" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tenant-order", id] });
      queryClient.invalidateQueries({ queryKey: ["tenant-orders"] });
      toast.success("Commande annulée");
    },
    onError: (err) => {
      toast.error(apiErrorMessage(err, "Erreur lors de l'annulation"));
    },
  });

  const isMutating = isTransitioning || isCancelling;

  const handleStatusChange = (action) => {
    if (action === "CANCEL") {
      cancelOrder();
    } else {
      transition(action);
    }
  };

  const handleCopy = () => {
    if (!order) return;
    navigator.clipboard.writeText(order.id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6 max-w-3xl animate-pulse">
        <div className="h-6 bg-stone-100 rounded w-48" />
        <div className="bg-white border border-stone-100 p-6 space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-4 bg-stone-100 rounded" />
          ))}
        </div>
      </div>
    );
  }

  if (isError || !order) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-center">
        <p className="text-sm font-medium text-stone-900 mb-1">Commande introuvable</p>
        <button
          onClick={() => navigate(ROUTES.DASHBOARD_ORDERS)}
          className="text-xs text-stone-400 hover:text-stone-900 mt-2 transition-colors"
        >
          ← Retour aux commandes
        </button>
      </div>
    );
  }

  const items = order.items ?? [];

  return (
    <div className="flex flex-col gap-6 max-w-3xl">

      {/* Header */}
      <div className="flex items-start gap-4">
        <button
          onClick={() => navigate(ROUTES.DASHBOARD_ORDERS)}
          className="text-stone-400 hover:text-stone-900 transition-colors mt-1"
        >
          <ArrowLeft size={18} strokeWidth={1.5} />
        </button>
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl font-light text-stone-900 font-mono tracking-wider">
              #{order.order_code ?? order.id.slice(-12).toUpperCase()}
            </h1>
            <button
              onClick={handleCopy}
              className="text-stone-400 hover:text-stone-900 transition-colors"
              title="Copier l'ID"
            >
              {copied
                ? <Check size={14} strokeWidth={2} className="text-green-500" />
                : <Copy size={14} strokeWidth={1.5} />
              }
            </button>
            <StatusPill status={order.status} />
            <InvoiceButton order={order} className="ml-auto" />
          </div>
          <p className="text-xs text-stone-400 mt-1.5">
            Passée le {formatFullDate(order.created_at)}
            {order.updated_at !== order.created_at && (
              <> · Mise à jour le {formatFullDate(order.updated_at)}</>
            )}
          </p>
        </div>
      </div>

      {/* Client */}
      {(order.customer_snapshot || order.address_snapshot) && (
        <div className="bg-white border border-stone-100">
          <div className="px-6 py-4 border-b border-stone-100 flex items-center gap-2">
            <User size={14} strokeWidth={1.5} className="text-accent-500" />
            <h2 className="text-sm font-medium text-stone-900">Informations client</h2>
          </div>
          <div className="px-6 py-5 grid grid-cols-1 sm:grid-cols-2 gap-6">
            {/* Identité */}
            {order.customer_snapshot && (
              <div>
                <p className="text-[10px] font-medium text-stone-400 uppercase tracking-wider mb-2">Contact</p>
                <p className="text-sm font-medium text-stone-900">
                  {[order.customer_snapshot.first_name, order.customer_snapshot.last_name].filter(Boolean).join(" ") || "—"}
                </p>
                {order.customer_snapshot.email && (
                  <a
                    href={`mailto:${order.customer_snapshot.email}`}
                    className="text-xs text-accent-500 hover:text-accent-600 transition-colors mt-0.5 block"
                  >
                    {order.customer_snapshot.email}
                  </a>
                )}
              </div>
            )}
            {/* Adresse */}
            {order.address_snapshot && (
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <MapPin size={11} strokeWidth={1.5} className="text-stone-400" />
                  <p className="text-[10px] font-medium text-stone-400 uppercase tracking-wider">Livraison</p>
                </div>
                {order.address_snapshot.label && (
                  <p className="text-xs font-medium text-stone-700 mb-0.5">{order.address_snapshot.label}</p>
                )}
                <div className="flex flex-col gap-0.5">
                  <AddressBlock snapshot={order.address_snapshot} />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Articles */}
      <div className="bg-white border border-stone-100">
        <div className="px-6 py-4 border-b border-stone-100">
          <h2 className="text-sm font-medium text-stone-900">Articles commandés</h2>
        </div>
        <table className="table-cards w-full">
          <thead>
            <tr className="border-b border-stone-50">
              {["", "Produit", "Qté", "Prix unitaire", "Sous-total"].map((h) => (
                <th
                  key={h}
                  className="text-left text-[10px] font-medium text-stone-400 uppercase tracking-wide px-6 py-3"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-b border-stone-50 last:border-0">
                <td className="px-6 py-3.5">
                  <div className="w-10 h-10 bg-stone-50 shrink-0 overflow-hidden">
                    {item.image_snapshot ? (
                      <img src={item.image_snapshot} alt={item.title_snapshot} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Package size={13} strokeWidth={1} className="text-stone-300" />
                      </div>
                    )}
                  </div>
                </td>
                <td className="px-6 py-3.5 text-sm text-stone-900 font-medium max-w-[200px]">
                  <span className="line-clamp-2">{item.title_snapshot}</span>
                </td>
                <td className="px-6 py-3.5 text-sm text-stone-600">{item.qty}</td>
                <td className="px-6 py-3.5 text-sm text-stone-600">
                  {formatPrice(item.unit_price_snapshot, order.currency)}
                </td>
                <td className="px-6 py-3.5 text-sm text-stone-900 font-medium">
                  {formatPrice(item.line_total, order.currency)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-stone-100 bg-stone-50/50">
              <td colSpan={4} className="px-6 py-4 text-sm font-medium text-stone-900 text-right">
                Total
              </td>
              <td className="px-6 py-4 text-sm font-semibold text-stone-900">
                {formatPrice(order.total, order.currency)}
              </td>
            </tr>
            <OrderFeeRows order={order} colSpan={4} />
          </tfoot>
        </table>
      </div>

      {/* Historique */}
      {order.events?.length > 0 && (
        <div className="bg-white border border-stone-100">
          <div className="px-6 py-4 border-b border-stone-100">
            <h2 className="text-sm font-medium text-stone-900">Historique</h2>
          </div>
          <div className="px-6 py-5 flex flex-col gap-3">
            {[...order.events].reverse().map((ev) => {
              const label = {
                CREATED: "Commande reçue", PAID: "Paiement reçu", CONFIRMED: "Commande confirmée",
                SHIPPED: "Colis expédié", DELIVERED: "Livraison confirmée",
                CANCELLED: "Commande annulée",
              }[ev.event_type] ?? ev.event_type;
              return (
                <div key={ev.id} className="flex items-center gap-3">
                  <div className="w-2 h-2 rounded-full shrink-0 bg-accent-400" />
                  <span className="text-xs font-medium text-stone-700">{label}</span>
                  <span className="text-xs text-stone-400">{formatFullDate(ev.created_at)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Actions contextuelles */}
      <div className="bg-white border border-stone-100">
        <div className="px-6 py-4 border-b border-stone-100">
          <h2 className="text-sm font-medium text-stone-900">Actions</h2>
        </div>
        <div className="px-6 py-5">
          <ContextualActions order={order} onStatusChange={handleStatusChange} isMutating={isMutating} />
        </div>
      </div>

    </div>
  );
}
