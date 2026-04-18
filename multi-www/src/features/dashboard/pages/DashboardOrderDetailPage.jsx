import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowLeft, Copy, Check, Package, MapPin, AlertTriangle,
} from "lucide-react";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";
import { ORDER_STATUS } from "./DashboardOrdersPage";

// ─── Mock data ────────────────────────────────────────────────────────────────

const MOCK_ORDERS_DETAIL = {
  "ord-7f3a91bc": {
    id: "ord-7f3a91bc",
    date: "2026-04-17T09:14:00Z",
    status: "PENDING",
    status_updated_at: "2026-04-17T09:14:00Z",
    currency: "CAD",
    items: [
      { id: "1", title: "Vase en céramique artisanal", qty: 2, unit_price: 45.00, image: null },
      { id: "2", title: "Bougie parfumée — Lavande",   qty: 1, unit_price: 28.50, image: null },
      { id: "3", title: "Plateau en bois gravé",        qty: 1, unit_price: 69.00, image: null },
    ],
    shipping: {
      first_name: "Marie",
      last_name:  "Dupont",
      address:    "42 rue des Lilas",
      city:       "Montréal",
      postal_code: "H2X 1Y3",
      country:    "Canada",
      email:      "marie.dupont@gmail.com",
    },
  },
  "ord-2c8e04df": {
    id: "ord-2c8e04df",
    date: "2026-04-16T14:32:00Z",
    status: "CONFIRMED",
    status_updated_at: "2026-04-16T15:00:00Z",
    currency: "CAD",
    items: [
      { id: "4", title: "Carnet de voyage en cuir", qty: 1, unit_price: 64.00, image: null },
    ],
    shipping: {
      first_name: "Lucas",
      last_name:  "Martin",
      address:    "8 avenue du Parc",
      city:       "Québec",
      postal_code: "G1R 2K4",
      country:    "Canada",
      email:      "lucas.martin@outlook.com",
    },
  },
  "ord-5b1d72aa": {
    id: "ord-5b1d72aa",
    date: "2026-04-15T11:05:00Z",
    status: "SHIPPED",
    status_updated_at: "2026-04-15T16:30:00Z",
    tracking_number: "1Z999AA10123456784",
    currency: "CAD",
    items: [
      { id: "5", title: "Lampe de table design",      qty: 1, unit_price: 150.75, image: null },
      { id: "6", title: "Abat-jour en lin naturel",    qty: 1, unit_price: 60.00,  image: null },
    ],
    shipping: {
      first_name: "Sophie",
      last_name:  "Bernard",
      address:    "15 rue Saint-Denis",
      city:       "Toronto",
      postal_code: "M5B 1T3",
      country:    "Canada",
      email:      "sophie.bernard@gmail.com",
    },
  },
  "ord-9a0e38c1": {
    id: "ord-9a0e38c1",
    date: "2026-04-14T08:50:00Z",
    status: "DELIVERED",
    status_updated_at: "2026-04-16T10:00:00Z",
    currency: "CAD",
    items: [
      { id: "7", title: "Set de 4 tasses en grès",     qty: 1, unit_price: 88.00,  image: null },
      { id: "8", title: "Théière en fonte japonaise",  qty: 1, unit_price: 145.00, image: null },
      { id: "9", title: "Dessous de verre bambou x6",  qty: 2, unit_price: 28.00,  image: null },
      { id: "10", title: "Moulin à café manuel",       qty: 1, unit_price: 56.00,  image: null },
    ],
    shipping: {
      first_name: "Amélie",
      last_name:  "Fontaine",
      address:    "3 chemin des Érables",
      city:       "Ottawa",
      postal_code: "K1A 0A9",
      country:    "Canada",
      email:      "amelie.fontaine@hotmail.com",
    },
  },
  "ord-3d6f11e8": {
    id: "ord-3d6f11e8",
    date: "2026-04-13T16:20:00Z",
    status: "CANCELLED",
    status_updated_at: "2026-04-13T18:00:00Z",
    currency: "CAD",
    items: [
      { id: "11", title: "Panier tressé naturel", qty: 1, unit_price: 45.00, image: null },
    ],
    shipping: {
      first_name: "Paul",
      last_name:  "Leclerc",
      address:    "22 boulevard des Pins",
      city:       "Vancouver",
      postal_code: "V6B 1S5",
      country:    "Canada",
      email:      "paul.leclerc@gmail.com",
    },
  },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function maskEmail(email) {
  const [local, domain] = email.split("@");
  return `${local[0]}***@${domain}`;
}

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

// ─── Actions contextuelles ────────────────────────────────────────────────────

function ContextualActions({ order, onStatusChange }) {
  const [trackingNumber, setTrackingNumber] = useState(order.tracking_number ?? "");
  const [confirming, setConfirming] = useState(false);

  if (order.status === "CANCELLED") {
    return (
      <div className="text-xs text-stone-400 italic">Commande annulée — aucune action disponible.</div>
    );
  }

  if (order.status === "DELIVERED") {
    return (
      <button
        onClick={() => toast.info("Fonctionnalité remboursement disponible prochainement.")}
        className="border border-stone-200 text-stone-600 px-5 py-2.5 text-xs font-medium hover:bg-stone-50 transition-colors"
      >
        Initier un remboursement
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {order.status === "CONFIRMED" && (
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-medium text-stone-600">
            Numéro de suivi <span className="text-stone-400 font-normal">(optionnel)</span>
          </label>
          <input
            type="text"
            value={trackingNumber}
            onChange={(e) => setTrackingNumber(e.target.value)}
            placeholder="ex : 1Z999AA10123456784"
            className="border border-stone-200 px-4 py-2.5 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-500 transition-colors max-w-sm"
          />
        </div>
      )}

      <div className="flex items-center gap-3">
        {order.status === "PENDING" && (
          <>
            <button
              onClick={() => onStatusChange("CONFIRMED")}
              className="bg-stone-900 text-white px-5 py-2.5 text-xs font-medium tracking-[0.12em] uppercase hover:bg-stone-800 transition-colors"
            >
              Confirmer la commande
            </button>
            <button
              onClick={() => setConfirming(true)}
              className="border border-red-200 text-red-600 px-5 py-2.5 text-xs font-medium hover:bg-red-50 transition-colors"
            >
              Annuler
            </button>
          </>
        )}
        {order.status === "CONFIRMED" && (
          <button
            onClick={() => onStatusChange("SHIPPED", trackingNumber)}
            className="bg-stone-900 text-white px-5 py-2.5 text-xs font-medium tracking-[0.12em] uppercase hover:bg-stone-800 transition-colors"
          >
            Marquer comme expédiée
          </button>
        )}
        {order.status === "SHIPPED" && (
          <button
            onClick={() => onStatusChange("DELIVERED")}
            className="bg-stone-900 text-white px-5 py-2.5 text-xs font-medium tracking-[0.12em] uppercase hover:bg-stone-800 transition-colors"
          >
            Confirmer la livraison
          </button>
        )}
      </div>

      {/* Confirmation annulation */}
      {confirming && (
        <div className="flex items-start gap-3 bg-red-50 border border-red-100 p-4 max-w-sm">
          <AlertTriangle size={14} className="text-red-500 mt-0.5 shrink-0" strokeWidth={1.5} />
          <div className="flex flex-col gap-3">
            <p className="text-xs text-red-800">
              Êtes-vous sûr de vouloir annuler cette commande ? Le client sera notifié.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => { onStatusChange("CANCELLED"); setConfirming(false); }}
                className="bg-red-600 text-white px-4 py-1.5 text-xs font-medium hover:bg-red-700 transition-colors"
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
  const [copied, setCopied] = useState(false);
  const [order, setOrder] = useState(MOCK_ORDERS_DETAIL[id]);

  if (!order) {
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

  const total = order.items.reduce((sum, i) => sum + i.unit_price * i.qty, 0);

  const handleCopy = () => {
    navigator.clipboard.writeText(order.id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleStatusChange = (newStatus) => {
    // Sera wired à PATCH /orders/:id/status quand le service sera prêt
    setOrder((prev) => ({
      ...prev,
      status: newStatus,
      status_updated_at: new Date().toISOString(),
    }));
    toast.success(`Commande mise à jour : ${ORDER_STATUS[newStatus]?.label}`);
  };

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
              #{order.id.slice(-12).toUpperCase()}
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
          </div>
          <p className="text-xs text-stone-400 mt-1.5">
            Passée le {formatFullDate(order.date)}
            {order.status_updated_at !== order.date && (
              <> · Mise à jour le {formatFullDate(order.status_updated_at)}</>
            )}
          </p>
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
            {order.items.map((item) => (
              <tr key={item.id} className="border-b border-stone-50 last:border-0">
                <td className="px-6 py-3.5">
                  <div className="w-10 h-10 bg-stone-100 flex items-center justify-center shrink-0">
                    <Package size={13} strokeWidth={1} className="text-stone-300" />
                  </div>
                </td>
                <td className="px-6 py-3.5 text-sm text-stone-900 font-medium max-w-[200px]">
                  <span className="line-clamp-2">{item.title}</span>
                </td>
                <td className="px-6 py-3.5 text-sm text-stone-600">{item.qty}</td>
                <td className="px-6 py-3.5 text-sm text-stone-600">
                  {formatPrice(item.unit_price, order.currency)}
                </td>
                <td className="px-6 py-3.5 text-sm text-stone-900 font-medium">
                  {formatPrice(item.unit_price * item.qty, order.currency)}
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
            <span className="text-sm text-stone-900">
              {order.shipping.first_name} {order.shipping.last_name}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] text-stone-400 uppercase tracking-wide">Email</span>
            <span className="text-sm text-stone-500">{maskEmail(order.shipping.email)}</span>
          </div>
          <div className="flex flex-col gap-0.5 col-span-2">
            <span className="text-[10px] text-stone-400 uppercase tracking-wide">Adresse</span>
            <span className="text-sm text-stone-900">
              {order.shipping.address}, {order.shipping.city} {order.shipping.postal_code},{" "}
              {order.shipping.country}
            </span>
          </div>
          {order.tracking_number && (
            <div className="flex flex-col gap-0.5 col-span-2">
              <span className="text-[10px] text-stone-400 uppercase tracking-wide">Numéro de suivi</span>
              <span className="text-sm font-mono text-stone-700">{order.tracking_number}</span>
            </div>
          )}
        </div>
      </div>

      {/* Actions contextuelles */}
      <div className="bg-white border border-stone-100">
        <div className="px-6 py-4 border-b border-stone-100">
          <h2 className="text-sm font-medium text-stone-900">Actions</h2>
        </div>
        <div className="px-6 py-5">
          <ContextualActions order={order} onStatusChange={handleStatusChange} />
        </div>
      </div>

    </div>
  );
}
