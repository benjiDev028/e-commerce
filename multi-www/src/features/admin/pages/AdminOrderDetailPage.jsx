import { useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, Copy, Check, Package, MapPin, User, Store, Clock, CreditCard } from "lucide-react";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";

// ─── Mock data ────────────────────────────────────────────────────────────────

const MOCK_ORDERS = {
  "ord-7f3a91bc": {
    id: "ord-7f3a91bc",
    date: "2026-04-18T09:14:00Z",
    status: "PENDING",
    status_updated_at: "2026-04-18T09:14:00Z",
    currency: "CAD",
    tenant_id: 4,
    tenant_name: "UrbanWear MTL",
    customer_id: "user-001",
    customer_email: "alexandre.tremblay@gmail.com",
    customer_name: "Alexandre Tremblay",
    payment_id: "pay_abc123",
    payment_status: "CAPTURED",
    payment_date: "2026-04-18T09:15:00Z",
    settlement_id: null,
    settlement_net: null,
    settlement_commission_rate: null,
    refund_id: null,
    status_history: [
      { status: "PENDING", date: "2026-04-18T09:14:00Z" },
    ],
    items: [
      { id: "1", title: "Veste en laine mérinos", qty: 2, unit_price: 65.00, image: null },
      { id: "2", title: "Écharpe tissée main",    qty: 1, unit_price: 57.50, image: null },
    ],
    shipping: {
      first_name: "Alexandre", last_name: "Tremblay",
      address: "42 rue des Lilas", city: "Montréal", postal_code: "H2X 1Y3", country: "Canada",
      email: "alexandre.tremblay@gmail.com",
    },
  },
  "ord-2c8e04df": {
    id: "ord-2c8e04df",
    date: "2026-04-17T14:32:00Z",
    status: "CONFIRMED",
    status_updated_at: "2026-04-17T15:00:00Z",
    currency: "CAD",
    tenant_id: 5,
    tenant_name: "Épicerie Sauvage",
    customer_id: "user-002",
    customer_email: "marie.fortin@hotmail.com",
    customer_name: "Marie Fortin",
    payment_id: "pay_def456",
    payment_status: "CAPTURED",
    payment_date: "2026-04-17T14:33:00Z",
    settlement_id: null,
    settlement_net: null,
    settlement_commission_rate: null,
    refund_id: null,
    status_history: [
      { status: "PENDING",   date: "2026-04-17T14:32:00Z" },
      { status: "CONFIRMED", date: "2026-04-17T15:00:00Z" },
    ],
    items: [
      { id: "3", title: "Panier de légumes bio (hebdo)", qty: 1, unit_price: 64.00, image: null },
    ],
    shipping: {
      first_name: "Marie", last_name: "Fortin",
      address: "8 avenue du Parc", city: "Québec", postal_code: "G1R 2K4", country: "Canada",
      email: "marie.fortin@hotmail.com",
    },
  },
  "ord-9a0e38c1": {
    id: "ord-9a0e38c1",
    date: "2026-04-15T08:50:00Z",
    status: "DELIVERED",
    status_updated_at: "2026-04-17T10:00:00Z",
    currency: "CAD",
    tenant_id: 5,
    tenant_name: "Épicerie Sauvage",
    customer_id: "user-003",
    customer_email: "sophie.gagnon@outlook.com",
    customer_name: "Sophie Gagnon",
    payment_id: "pay_ghi789",
    payment_status: "CAPTURED",
    payment_date: "2026-04-15T08:51:00Z",
    settlement_id: "set_001",
    settlement_net: 317.40,
    settlement_commission_rate: 8,
    refund_id: null,
    status_history: [
      { status: "PENDING",   date: "2026-04-15T08:50:00Z" },
      { status: "CONFIRMED", date: "2026-04-15T10:00:00Z" },
      { status: "SHIPPED",   date: "2026-04-16T09:00:00Z" },
      { status: "DELIVERED", date: "2026-04-17T10:00:00Z" },
    ],
    items: [
      { id: "7", title: "Panier garni — Spécial fête",  qty: 1, unit_price: 185.00, image: null },
      { id: "8", title: "Confiture artisanale x6",       qty: 2, unit_price: 45.00,  image: null },
      { id: "9", title: "Miel de forêt 500g",            qty: 1, unit_price: 25.00,  image: null },
    ],
    shipping: {
      first_name: "Sophie", last_name: "Gagnon",
      address: "3 chemin des Érables", city: "Ottawa", postal_code: "K1A 0A9", country: "Canada",
      email: "sophie.gagnon@outlook.com",
    },
  },
};

// ─── Constants ────────────────────────────────────────────────────────────────

const STATUS_CONFIG = {
  PENDING:   { label: "En attente",  bg: "#FAEEDA", color: "#633806" },
  CONFIRMED: { label: "Confirmée",   bg: "#E6F1FB", color: "#0C447C" },
  SHIPPED:   { label: "Expédiée",    bg: "#EEEDFE", color: "#3C3489" },
  DELIVERED: { label: "Livrée",      bg: "#E1F5EE", color: "#085041" },
  CANCELLED: { label: "Annulée",     bg: "#FCEBEB", color: "#791F1F" },
};

const ALL_STATUSES = ["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatFullDate(iso) {
  return new Date(iso).toLocaleString("fr-FR", {
    day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

function StatusPill({ status }) {
  const cfg = STATUS_CONFIG[status];
  if (!cfg) return <span className="text-xs text-stone-400">{status}</span>;
  return (
    <span className="text-[10px] font-medium px-2 py-0.5" style={{ backgroundColor: cfg.bg, color: cfg.color }}>
      {cfg.label}
    </span>
  );
}

// ─── Modale force statut ──────────────────────────────────────────────────────

function ForceStatusModal({ currentStatus, onConfirm, onCancel }) {
  const [selected, setSelected] = useState(currentStatus);
  const [reason, setReason]     = useState("");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white w-full max-w-sm mx-4 p-6 shadow-xl">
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
                <option key={s} value={s}>{STATUS_CONFIG[s]?.label}</option>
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
            disabled={!reason.trim()}
            className="bg-stone-900 text-white text-xs px-4 py-2 hover:bg-stone-800 transition-colors disabled:opacity-40"
          >
            Confirmer
          </button>
          <button onClick={onCancel} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">
            Annuler
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Modale annulation ────────────────────────────────────────────────────────

function CancelModal({ onConfirm, onCancel }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white w-full max-w-sm mx-4 p-6 shadow-xl">
        <h3 className="text-sm font-semibold text-stone-900">Annuler la commande</h3>
        <p className="text-xs text-stone-500 mt-2 leading-relaxed">
          Cette action est irréversible. Le customer sera notifié.
        </p>
        <div className="flex items-center gap-3 mt-5">
          <button onClick={onConfirm} className="bg-red-600 text-white text-xs px-4 py-2 hover:bg-red-700 transition-colors">
            Confirmer l'annulation
          </button>
          <button onClick={onCancel} className="text-xs text-stone-400 hover:text-stone-900 transition-colors">
            Retour
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminOrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [copied, setCopied]         = useState(false);
  const [order, setOrder]           = useState(MOCK_ORDERS[id]);
  const [showForce, setShowForce]   = useState(false);
  const [showCancel, setShowCancel] = useState(false);

  if (!order) {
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

  const total = order.items.reduce((sum, i) => sum + i.unit_price * i.qty, 0);

  const handleCopy = () => {
    navigator.clipboard.writeText(order.id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleForceStatus = (newStatus, reason) => {
    // Mock — câbler sur PATCH /admin/orders/:id/status quand prêt
    setOrder((prev) => ({
      ...prev,
      status: newStatus,
      status_updated_at: new Date().toISOString(),
      status_history: [...prev.status_history, { status: newStatus, date: new Date().toISOString() }],
    }));
    toast.success(`Statut forcé : ${STATUS_CONFIG[newStatus]?.label}`);
    setShowForce(false);
  };

  const handleCancel = () => {
    // Mock — câbler sur PATCH /admin/orders/:id/status quand prêt
    setOrder((prev) => ({
      ...prev,
      status: "CANCELLED",
      status_updated_at: new Date().toISOString(),
      status_history: [...prev.status_history, { status: "CANCELLED", date: new Date().toISOString() }],
    }));
    toast.success("Commande annulée");
    setShowCancel(false);
  };

  const canCancel = ["PENDING", "CONFIRMED", "SHIPPED"].includes(order.status);

  return (
    <div className="flex flex-col gap-6 max-w-3xl">

      {showForce && (
        <ForceStatusModal
          currentStatus={order.status}
          onConfirm={handleForceStatus}
          onCancel={() => setShowForce(false)}
        />
      )}
      {showCancel && (
        <CancelModal onConfirm={handleCancel} onCancel={() => setShowCancel(false)} />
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
              #{order.id.slice(-12).toUpperCase()}
            </h1>
            <button onClick={handleCopy} className="text-stone-400 hover:text-stone-900 transition-colors" title="Copier l'ID">
              {copied
                ? <Check size={14} strokeWidth={2} className="text-green-500" />
                : <Copy size={14} strokeWidth={1.5} />}
            </button>
            <StatusPill status={order.status} />
          </div>
          <p className="text-xs text-stone-400 mt-1.5">
            Passée le {formatFullDate(order.date)}
            {order.status_updated_at !== order.date && (
              <> · Mise à jour le {formatFullDate(order.status_updated_at)}</>
            )}
          </p>
        </div>
      </div>

      {/* Infos admin — Boutique + Customer */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-white border border-stone-100 p-4 flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-[10px] text-stone-400 uppercase tracking-wide mb-1">
            <Store size={11} strokeWidth={1.5} /> Boutique
          </div>
          <Link to={ROUTES.ADMIN_TENANT_DETAIL(order.tenant_id)} className="text-sm font-medium text-stone-900 hover:underline">
            {order.tenant_name}
          </Link>
          <span className="text-xs text-stone-400">ID : {order.tenant_id}</span>
        </div>
        <div className="bg-white border border-stone-100 p-4 flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-[10px] text-stone-400 uppercase tracking-wide mb-1">
            <User size={11} strokeWidth={1.5} /> Customer
          </div>
          <Link to={ROUTES.ADMIN_USER_DETAIL(order.customer_id)} className="text-sm font-medium text-stone-900 hover:underline">
            {order.customer_name}
          </Link>
          <span className="text-xs text-stone-500">{order.customer_email}</span>
        </div>
      </div>

      {/* Articles */}
      <div className="bg-white border border-stone-100">
        <div className="px-6 py-4 border-b border-stone-100">
          <h2 className="text-sm font-medium text-stone-900">Articles commandés</h2>
        </div>
        <table className="w-full">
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
            {order.items.map((item) => (
              <tr key={item.id} className="border-b border-stone-50 last:border-0">
                <td className="px-6 py-3.5">
                  <div className="w-10 h-10 bg-stone-100 flex items-center justify-center">
                    <Package size={13} strokeWidth={1} className="text-stone-300" />
                  </div>
                </td>
                <td className="px-6 py-3.5 text-sm text-stone-900 font-medium">
                  <span className="line-clamp-2">{item.title}</span>
                </td>
                <td className="px-6 py-3.5 text-sm text-stone-600">{item.qty}</td>
                <td className="px-6 py-3.5 text-sm text-stone-600">{formatPrice(item.unit_price, order.currency)}</td>
                <td className="px-6 py-3.5 text-sm font-medium text-stone-900">
                  {formatPrice(item.unit_price * item.qty, order.currency)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-stone-100 bg-stone-50/50">
              <td colSpan={4} className="px-6 py-4 text-sm font-medium text-stone-900 text-right">Total</td>
              <td className="px-6 py-4 text-sm font-semibold text-stone-900">
                {formatPrice(total, order.currency)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Adresse de livraison */}
      <div className="bg-white border border-stone-100">
        <div className="px-6 py-4 border-b border-stone-100 flex items-center gap-2">
          <MapPin size={14} strokeWidth={1.5} className="text-stone-400" />
          <h2 className="text-sm font-medium text-stone-900">Adresse de livraison</h2>
        </div>
        <div className="px-6 py-5 grid grid-cols-2 gap-x-8 gap-y-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] text-stone-400 uppercase tracking-wide">Nom</span>
            <span className="text-sm text-stone-900">{order.shipping.first_name} {order.shipping.last_name}</span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] text-stone-400 uppercase tracking-wide">Email</span>
            {/* Admin voit l'email complet */}
            <span className="text-sm text-stone-900">{order.shipping.email}</span>
          </div>
          <div className="flex flex-col gap-0.5 col-span-2">
            <span className="text-[10px] text-stone-400 uppercase tracking-wide">Adresse</span>
            <span className="text-sm text-stone-900">
              {order.shipping.address}, {order.shipping.city} {order.shipping.postal_code}, {order.shipping.country}
            </span>
          </div>
        </div>
      </div>

      {/* Paiement + Settlement */}
      <div className="bg-white border border-stone-100">
        <div className="px-6 py-4 border-b border-stone-100 flex items-center gap-2">
          <CreditCard size={14} strokeWidth={1.5} className="text-stone-400" />
          <h2 className="text-sm font-medium text-stone-900">Paiement</h2>
        </div>
        <div className="px-6 py-5 grid grid-cols-2 gap-x-8 gap-y-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] text-stone-400 uppercase tracking-wide">ID Paiement</span>
            <span className="text-xs font-mono text-stone-700">{order.payment_id}</span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] text-stone-400 uppercase tracking-wide">Statut paiement</span>
            <span className="text-sm text-stone-900">{order.payment_status}</span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] text-stone-400 uppercase tracking-wide">Date paiement</span>
            <span className="text-sm text-stone-600">{formatFullDate(order.payment_date)}</span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] text-stone-400 uppercase tracking-wide">Montant</span>
            <span className="text-sm font-medium text-stone-900">{formatPrice(total, order.currency)}</span>
          </div>
          {order.settlement_id && (
            <>
              <div className="flex flex-col gap-0.5 col-span-2 pt-2 border-t border-stone-50">
                <span className="text-[10px] text-stone-400 uppercase tracking-wide">Settlement</span>
                <span className="text-xs font-mono text-stone-700">{order.settlement_id}</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[10px] text-stone-400 uppercase tracking-wide">Taux commission</span>
                <span className="text-sm text-stone-900">{order.settlement_commission_rate}%</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[10px] text-stone-400 uppercase tracking-wide">Montant net (owner)</span>
                <span className="text-sm font-medium text-green-700">{formatPrice(order.settlement_net, order.currency)}</span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Historique des statuts */}
      <div className="bg-white border border-stone-100">
        <div className="px-6 py-4 border-b border-stone-100 flex items-center gap-2">
          <Clock size={14} strokeWidth={1.5} className="text-stone-400" />
          <h2 className="text-sm font-medium text-stone-900">Historique des statuts</h2>
        </div>
        <div className="px-6 py-5 flex flex-col gap-3">
          {[...order.status_history].reverse().map((h, i) => (
            <div key={i} className="flex items-center gap-3">
              <div
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: STATUS_CONFIG[h.status]?.color ?? "#aaa" }}
              />
              <StatusPill status={h.status} />
              <span className="text-xs text-stone-400">{formatFullDate(h.date)}</span>
            </div>
          ))}
        </div>
      </div>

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
          {order.refund_id && (
            <Link
              to={ROUTES.ADMIN_REFUND_DETAIL(order.refund_id)}
              className="text-xs text-blue-600 hover:underline"
            >
              Voir le remboursement →
            </Link>
          )}
        </div>
      </div>

    </div>
  );
}
