import { useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Copy, Check, Package, MapPin, User, Store, Clock } from "lucide-react";
import { adminOrderApi } from "../../../lib/api/admin.api";
import { ROUTES } from "../../../constants/routes";
import InvoiceButton from "../../../components/ui/InvoiceButton";
import { formatPrice } from "../../../utils/formatPrice";
import OrderFeeRows from "../../../components/common/OrderFeeRows";
import { cn } from "../../../utils/cn";
import Modal from "../../../components/ui/Modal";
import StatusBadge from "../../../components/ui/StatusBadge";
import { apiErrorMessage } from "../../../utils/apiErrors";

// ─── Constants ────────────────────────────────────────────────────────────────

const STATUS_LABELS = {
  PENDING:   "En attente",
  CONFIRMED: "Confirmée",
  SHIPPED:   "Expédiée",
  DELIVERED: "Livrée",
  CANCELLED: "Annulée",
};

const ALL_STATUSES = ["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatFullDate(iso) {
  return new Date(iso).toLocaleString("fr-FR", {
    day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

function AddressBlock({ snapshot }) {
  if (!snapshot) return <p className="text-xs text-stone-400 italic">Non disponible</p>;
  const addr = snapshot;
  if (addr.number || addr.street) {
    return (
      <span className="text-sm text-stone-900">
        {addr.number} {addr.street}, {addr.commune ? `${addr.commune}, ` : ""}{addr.postal_code} {addr.city}{addr.province ? `, ${addr.province}` : ""}
      </span>
    );
  }
  if (addr.address_id) {
    return <span className="text-xs text-stone-500 font-mono">Réf : {addr.address_id}</span>;
  }
  return null;
}

// ─── Modale force statut ──────────────────────────────────────────────────────

function ForceStatusModal({ currentStatus, onConfirm, onCancel, isPending }) {
  const [selected, setSelected] = useState(currentStatus);
  const [reason, setReason]     = useState("");

  return (
    <Modal title="Forcer le statut de la commande" onClose={onCancel} size="sm">
      <div className="p-6">
        <h3 className="text-sm font-semibold text-stone-900 mb-4">Forcer le statut de la commande</h3>
        <div className="flex flex-col gap-3">
          <div>
            <label className="text-xs font-medium text-stone-600 mb-1.5 block">Nouveau statut</label>
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
              className="w-full border border-stone-200 px-3 py-2 text-sm text-stone-900 focus:outline-none focus:border-stone-400"
            >
              {ALL_STATUSES.map((s) => (
                <option key={s} value={s}>{STATUS_LABELS[s]}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-stone-600 mb-1.5 block">
              Motif <span className="text-stone-400 font-normal">(requis)</span>
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder="Expliquer le motif du changement…"
              className="w-full border border-stone-200 px-3 py-2 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-400 resize-none"
            />
          </div>
        </div>
        <div className="flex items-center gap-3 mt-5">
          <button
            onClick={() => onConfirm(selected, reason)}
            disabled={!reason.trim() || isPending}
            className="bg-stone-900 text-white text-xs px-4 py-2 hover:bg-stone-800 transition-colors disabled:opacity-40"
          >
            {isPending ? "En cours…" : "Confirmer"}
          </button>
          <button onClick={onCancel} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">
            Annuler
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Modale annulation ────────────────────────────────────────────────────────

function CancelModal({ onConfirm, onCancel, isPending }) {
  const [reason, setReason] = useState("");
  return (
    <Modal title="Annuler la commande" onClose={onCancel} size="sm">
      <div className="p-6">
        <h3 className="text-sm font-semibold text-stone-900">Annuler la commande</h3>
        <p className="text-xs text-stone-500 mt-2 leading-relaxed">
          Cette action est irréversible. Le customer sera notifié.
        </p>
        <div className="mt-4">
          <label className="text-xs font-medium text-stone-600 mb-1.5 block">
            Motif <span className="text-stone-400 font-normal">(requis)</span>
          </label>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Motif d'annulation…"
            className="w-full border border-stone-200 px-3 py-2 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-400"
          />
        </div>
        <div className="flex items-center gap-3 mt-5">
          <button
            onClick={() => onConfirm(reason)}
            disabled={!reason.trim() || isPending}
            className="bg-red-600 text-white text-xs px-4 py-2 hover:bg-red-700 transition-colors disabled:opacity-40"
          >
            {isPending ? "En cours…" : "Confirmer l'annulation"}
          </button>
          <button onClick={onCancel} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">
            Retour
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminOrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [copied, setCopied]         = useState(false);
  const [showForce, setShowForce]   = useState(false);
  const [showCancel, setShowCancel] = useState(false);

  const { data: order, isLoading, isError } = useQuery({
    queryKey: ["admin-order", id],
    queryFn: () => adminOrderApi.getById(id),
    retry: 1,
  });

  const { mutate: forceStatus, isPending: isForcingStatus } = useMutation({
    mutationFn: ({ status, reason }) =>
      adminOrderApi.updateStatus(id, { status, metadata: { reason } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-order", id] });
      queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      toast.success("Statut mis à jour");
      setShowForce(false);
    },
    onError: (err) => {
      toast.error(apiErrorMessage(err, "Erreur lors de la mise à jour"));
    },
  });

  const { mutate: cancelOrder, isPending: isCancelling } = useMutation({
    mutationFn: (reason) => adminOrderApi.cancel(id, { reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-order", id] });
      queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      toast.success("Commande annulée");
      setShowCancel(false);
    },
    onError: (err) => {
      toast.error(apiErrorMessage(err, "Erreur lors de l'annulation"));
    },
  });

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
          {Array.from({ length: 4 }).map((_, i) => (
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
          onClick={() => navigate(ROUTES.ADMIN_ORDERS)}
          className="text-xs text-stone-400 hover:text-stone-900 mt-2 transition-colors"
        >
          ← Retour aux commandes
        </button>
      </div>
    );
  }

  const items = order.items ?? [];
  const events = order.events ?? [];
  const canCancel = ["PENDING", "CONFIRMED", "SHIPPED"].includes(order.status);

  return (
    <div className="flex flex-col gap-6 max-w-3xl">

      {showForce && (
        <ForceStatusModal
          currentStatus={order.status}
          onConfirm={(status, reason) => forceStatus({ status, reason })}
          onCancel={() => setShowForce(false)}
          isPending={isForcingStatus}
        />
      )}
      {showCancel && (
        <CancelModal
          onConfirm={(reason) => cancelOrder(reason)}
          onCancel={() => setShowCancel(false)}
          isPending={isCancelling}
        />
      )}

      {/* Header */}
      <div className="flex items-start gap-4">
        <button
          onClick={() => navigate(ROUTES.ADMIN_ORDERS)}
          className="text-stone-400 hover:text-stone-900 transition-colors mt-1"
        >
          <ArrowLeft size={18} strokeWidth={1.5} />
        </button>
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl font-light text-stone-900 font-mono tracking-wider">
              #{order.order_code ?? order.id.slice(-12).toUpperCase()}
            </h1>
            <button onClick={handleCopy} className="text-stone-400 hover:text-stone-900 transition-colors" title="Copier l'ID">
              {copied
                ? <Check size={14} strokeWidth={2} className="text-green-500" />
                : <Copy size={14} strokeWidth={1.5} />}
            </button>
            <StatusBadge type="order" status={order.status} />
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

      {order.status === "CANCELLED" && order.payment_status === "PAID" && (
        <div className="bg-red-50 border border-red-100 px-4 py-3">
          <p className="text-xs font-medium text-red-800">Remboursement requis</p>
          <p className="text-[11px] text-red-700 mt-0.5 leading-relaxed">
            Cette commande est annulée mais le paiement a été encaissé. Le remboursement est
            dans la liste « À rembourser » : remboursez le client puis marquez-le remboursé.
          </p>
          <Link
            to={`${ROUTES.ADMIN_REFUNDS}?status=APPROVED`}
            className="inline-block mt-1.5 text-[11px] font-medium text-red-800 underline underline-offset-2"
          >
            Voir les remboursements à faire
          </Link>
        </div>
      )}

      {/* Infos admin — Boutique + Customer */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-white border border-stone-100 p-4 flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-[10px] text-stone-400 uppercase tracking-wide mb-1">
            <Store size={11} strokeWidth={1.5} /> Boutique
          </div>
          <Link to={ROUTES.ADMIN_TENANT_DETAIL(order.tenant_id)} className="text-sm font-medium text-stone-900 hover:underline">
            {order.tenant_name_snapshot ?? `#${order.tenant_id}`}
          </Link>
          <span className="text-xs text-stone-400">ID : {order.tenant_id}</span>
        </div>
        <div className="bg-white border border-stone-100 p-4 flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-[10px] text-stone-400 uppercase tracking-wide mb-1">
            <User size={11} strokeWidth={1.5} /> Customer
          </div>
          {(() => {
            const c = order.customer_snapshot || {};
            const name = [c.first_name, c.last_name].filter(Boolean).join(" ");
            return (
              <>
                {order.user_id ? (
                  <Link to={ROUTES.ADMIN_USER_DETAIL(order.user_id)} className="text-sm font-medium text-stone-900 hover:underline">
                    {name || order.user_id.slice(-8).toUpperCase()}
                  </Link>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-stone-900">{name || "—"}</span>
                    <span className="text-[10px] font-medium text-stone-600 bg-stone-100 px-1.5 py-0.5">Sans compte</span>
                  </div>
                )}
                {c.email && (
                  <a href={`mailto:${c.email}`} className="text-xs text-accent-500 hover:text-accent-600 break-all">
                    {c.email}
                  </a>
                )}
                {c.phone && <span className="text-xs text-stone-500">{c.phone}</span>}
                {order.user_id && <span className="text-xs text-stone-400">ID : {order.user_id}</span>}
              </>
            );
          })()}
        </div>
      </div>

      {/* Articles */}
      <div className="bg-white border border-stone-100">
        <div className="px-6 py-4 border-b border-stone-100">
          <h2 className="text-sm font-medium text-stone-900">Articles commandés</h2>
        </div>
        <table className="table-cards w-full">
          <thead>
            <tr className="border-b border-stone-50">
              {["", "Produit", "Qté", "Prix unitaire", "Sous-total"].map((h) => (
                <th key={h} className="text-left text-[10px] font-medium text-stone-400 uppercase tracking-wide px-6 py-3">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-b border-stone-50 last:border-0">
                <td className="px-6 py-3.5">
                  <div className="w-10 h-10 bg-stone-100 flex items-center justify-center">
                    <Package size={13} strokeWidth={1} className="text-stone-300" />
                  </div>
                </td>
                <td className="px-6 py-3.5 text-sm text-stone-900 font-medium">
                  <span className="line-clamp-2">{item.title_snapshot}</span>
                </td>
                <td className="px-6 py-3.5 text-sm text-stone-600">{item.qty}</td>
                <td className="px-6 py-3.5 text-sm text-stone-600">{formatPrice(item.unit_price_snapshot, order.currency)}</td>
                <td className="px-6 py-3.5 text-sm font-medium text-stone-900">
                  {formatPrice(item.line_total, order.currency)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-stone-100 bg-stone-50/50">
              <td colSpan={4} className="px-6 py-4 text-sm font-medium text-stone-900 text-right">Total</td>
              <td className="px-6 py-4 text-sm font-semibold text-stone-900">
                {formatPrice(order.total, order.currency)}
              </td>
            </tr>
            <OrderFeeRows order={order} colSpan={4} showSplit />
          </tfoot>
        </table>
      </div>

      {/* Adresse de livraison */}
      <div className="bg-white border border-stone-100">
        <div className="px-6 py-4 border-b border-stone-100 flex items-center gap-2">
          <MapPin size={14} strokeWidth={1.5} className="text-stone-400" />
          <h2 className="text-sm font-medium text-stone-900">Adresse de livraison</h2>
        </div>
        <div className="px-6 py-5 flex flex-col gap-0.5">
          <AddressBlock snapshot={order.address_snapshot} />
        </div>
      </div>

      {/* Historique des événements */}
      {events.length > 0 && (
        <div className="bg-white border border-stone-100">
          <div className="px-6 py-4 border-b border-stone-100 flex items-center gap-2">
            <Clock size={14} strokeWidth={1.5} className="text-stone-400" />
            <h2 className="text-sm font-medium text-stone-900">Historique</h2>
          </div>
          <div className="px-6 py-5 flex flex-col gap-3">
            {[...events].reverse().map((ev) => (
              <div key={ev.id} className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full shrink-0 bg-stone-400" />
                <StatusBadge type="order" status={ev.event_type} />
                <span className="text-xs text-stone-400">{formatFullDate(ev.created_at)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Actions admin */}
      <div className="bg-white border border-stone-100">
        <div className="px-6 py-4 border-b border-stone-100">
          <h2 className="text-sm font-medium text-stone-900">Actions admin</h2>
        </div>
        <div className="px-6 py-5 flex items-center gap-3 flex-wrap">
          <button
            onClick={() => setShowForce(true)}
            className="border border-stone-200 text-stone-700 px-4 py-2 text-xs font-medium hover:bg-stone-50 transition-colors"
          >
            Forcer le statut
          </button>
          {canCancel && (
            <button
              onClick={() => setShowCancel(true)}
              className={cn(
                "border px-4 py-2 text-xs font-medium transition-colors",
                order.status === "CANCELLED"
                  ? "border-stone-100 text-stone-300 cursor-not-allowed"
                  : "border-red-200 text-red-600 hover:bg-red-50"
              )}
            >
              Annuler la commande
            </button>
          )}
        </div>
      </div>

    </div>
  );
}
