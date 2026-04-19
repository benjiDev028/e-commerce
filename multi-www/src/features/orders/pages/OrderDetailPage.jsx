import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Package, MapPin, CheckCircle, Clock, Truck, XCircle } from "lucide-react";
import { orderApi } from "../../../lib/api/order.api";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";

// ─── Statuts ──────────────────────────────────────────────────────────────────

const STATUS = {
  PENDING:   { label: "En attente",  cls: "bg-amber-50 text-amber-700",   Icon: Clock },
  CONFIRMED: { label: "Confirmée",   cls: "bg-blue-50 text-blue-700",     Icon: CheckCircle },
  SHIPPED:   { label: "Expédiée",    cls: "bg-indigo-50 text-indigo-700", Icon: Truck },
  DELIVERED: { label: "Livrée",      cls: "bg-green-50 text-green-700",   Icon: CheckCircle },
  CANCELLED: { label: "Annulée",     cls: "bg-red-50 text-red-600",       Icon: XCircle },
  REFUNDED:  { label: "Remboursée",  cls: "bg-stone-100 text-stone-500",  Icon: XCircle },
};

function fmtDate(iso) {
  return new Date(iso).toLocaleDateString("fr-CA", {
    day: "2-digit", month: "long", year: "numeric",
  });
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function OrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const { data: order, isLoading, isError } = useQuery({
    queryKey: ["my-order", id],
    queryFn: () => orderApi.getById(id),
    retry: 1,
  });

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-4 bg-stone-100 rounded w-32" />
        <div className="h-6 bg-stone-100 rounded w-48" />
        <div className="bg-white border border-stone-100 p-6 space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex gap-3">
              <div className="w-12 h-12 bg-stone-100 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3 bg-stone-100 rounded w-3/4" />
                <div className="h-3 bg-stone-100 rounded w-1/4" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (isError || !order) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <Package size={36} strokeWidth={1} className="text-stone-200 mb-4" />
        <p className="text-sm font-medium text-stone-900 mb-1">Commande introuvable</p>
        <p className="text-xs text-stone-400 mb-6">Cette commande n'existe pas ou vous n'y avez pas accès.</p>
        <Link to={ROUTES.ACCOUNT_ORDERS} className="text-xs text-stone-900 border border-stone-900 px-4 py-2 hover:bg-stone-900 hover:text-white transition-colors">
          Mes commandes
        </Link>
      </div>
    );
  }

  const s = STATUS[order.status] ?? { label: order.status, cls: "bg-stone-100 text-stone-500", Icon: Clock };
  const items = order.items ?? [];
  const subtotal = items.reduce((acc, i) => acc + (i.unit_price ?? 0) * (i.qty ?? 1), 0);
  const date = order.created_at ?? order.date;

  return (
    <div className="space-y-6">
      {/* Back */}
      <button
        onClick={() => navigate(ROUTES.ACCOUNT_ORDERS)}
        className="inline-flex items-center gap-1.5 text-xs text-stone-400 hover:text-stone-900 transition-colors"
      >
        <ArrowLeft size={13} strokeWidth={1.5} /> Retour aux commandes
      </button>

      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-base font-medium text-stone-900">
            Commande #{typeof id === "string" ? id.slice(-8).toUpperCase() : id}
          </h2>
          {date && (
            <p className="text-xs text-stone-400 mt-0.5">Passée le {fmtDate(date)}</p>
          )}
        </div>
        <span className={cn("text-xs px-2.5 py-1 font-medium", s.cls)}>{s.label}</span>
      </div>

      {/* Articles */}
      <div className="bg-white border border-stone-100">
        <div className="px-5 py-3.5 border-b border-stone-100">
          <p className="text-xs font-medium text-stone-700">Articles ({items.length})</p>
        </div>
        <div className="divide-y divide-stone-50">
          {items.length === 0 ? (
            <p className="px-5 py-8 text-xs text-stone-400 text-center">Aucun article</p>
          ) : (
            items.map((item) => (
              <div key={item.id} className="flex items-center gap-4 px-5 py-4">
                <div className="w-12 h-12 bg-stone-100 shrink-0 flex items-center justify-center">
                  {item.image ? (
                    <img src={item.image} alt={item.title} className="w-full h-full object-cover" />
                  ) : (
                    <Package size={16} strokeWidth={1} className="text-stone-300" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-stone-900 truncate">{item.title}</p>
                  <p className="text-xs text-stone-400 mt-0.5">Qté : {item.qty ?? 1}</p>
                </div>
                <p className="text-sm font-medium text-stone-900 shrink-0">
                  {formatPrice((item.unit_price ?? 0) * (item.qty ?? 1), order.currency ?? "CAD")}
                </p>
              </div>
            ))
          )}
        </div>

        {/* Total */}
        <div className="px-5 py-4 border-t border-stone-100 flex justify-between items-center">
          <span className="text-xs text-stone-500">Total</span>
          <span className="text-sm font-semibold text-stone-900">
            {formatPrice(subtotal, order.currency ?? "CAD")}
          </span>
        </div>
      </div>

      {/* Livraison */}
      {order.shipping && (
        <div className="bg-white border border-stone-100 p-5">
          <div className="flex items-center gap-2 mb-3">
            <MapPin size={13} strokeWidth={1.5} className="text-stone-400" />
            <p className="text-xs font-medium text-stone-700">Adresse de livraison</p>
          </div>
          <p className="text-sm text-stone-700">
            {order.shipping.first_name} {order.shipping.last_name}
          </p>
          <p className="text-xs text-stone-500 mt-0.5">{order.shipping.address}</p>
          <p className="text-xs text-stone-500">
            {order.shipping.postal_code} {order.shipping.city}, {order.shipping.country}
          </p>
          {order.shipping.email && (
            <p className="text-xs text-stone-400 mt-1">{order.shipping.email}</p>
          )}
        </div>
      )}

      {/* Numéro de suivi */}
      {order.tracking_number && (
        <div className="bg-indigo-50 border border-indigo-100 px-5 py-4 flex items-center gap-3">
          <Truck size={16} strokeWidth={1.5} className="text-indigo-500 shrink-0" />
          <div>
            <p className="text-xs font-medium text-indigo-800">Numéro de suivi</p>
            <p className="text-xs font-mono text-indigo-600 mt-0.5">{order.tracking_number}</p>
          </div>
        </div>
      )}
    </div>
  );
}
