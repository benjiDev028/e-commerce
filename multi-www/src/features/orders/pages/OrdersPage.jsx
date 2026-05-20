import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Package, ChevronRight } from "lucide-react";
import { orderApi } from "../../../lib/api/order.api";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";

// ─── Statuts ──────────────────────────────────────────────────────────────────

const STATUS = {
  PENDING:   { label: "En attente",  cls: "bg-amber-50 text-amber-700" },
  CONFIRMED: { label: "Confirmée",   cls: "bg-blue-50 text-blue-700" },
  SHIPPED:   { label: "Expédiée",    cls: "bg-indigo-50 text-indigo-700" },
  DELIVERED: { label: "Livrée",      cls: "bg-green-50 text-green-700" },
  CANCELLED: { label: "Annulée",     cls: "bg-red-50 text-red-600" },
  REFUNDED:  { label: "Remboursée",  cls: "bg-stone-100 text-stone-500" },
};

function fmtDate(iso) {
  return new Date(iso).toLocaleDateString("fr-CA", {
    day: "2-digit", month: "short", year: "numeric",
  });
}

function OrderCardSkeleton() {
  return (
    <div className="border border-stone-100 p-4 animate-pulse space-y-2">
      <div className="h-3 bg-stone-100 rounded w-1/3" />
      <div className="h-3 bg-stone-100 rounded w-1/2" />
      <div className="h-3 bg-stone-100 rounded w-1/4" />
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function OrdersPage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["my-orders"],
    queryFn: () => orderApi.getMyOrders(),
    retry: 1,
  });

  const orders = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-light text-stone-900 tracking-wide">Mes commandes</h2>
        <p className="text-xs text-stone-400 mt-1">
          {isLoading ? "Chargement…" : `${orders.length} commande${orders.length > 1 ? "s" : ""}`}
        </p>
      </div>

      {isError ? (
        <div className="flex flex-col items-center justify-center py-16 text-center border border-stone-100">
          <Package size={32} strokeWidth={1} className="text-stone-200 mb-3" />
          <p className="text-sm text-stone-500">Impossible de charger vos commandes.</p>
        </div>
      ) : isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => <OrderCardSkeleton key={i} />)}
        </div>
      ) : orders.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center border border-stone-100">
          <Package size={32} strokeWidth={1} className="text-stone-200 mb-3" />
          <p className="text-sm font-medium text-stone-900 mb-1">Aucune commande pour l'instant</p>
          <p className="text-xs text-stone-400">Vos commandes apparaîtront ici.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {orders.map((order) => {
            const s = STATUS[order.status] ?? { label: order.status, cls: "bg-stone-100 text-stone-500" };
            const total = order.total ?? 0;
            const date = order.created_at ? fmtDate(order.created_at) : order.date ? fmtDate(order.date) : "—";
            const shortId = typeof order.id === "string" ? order.id.slice(-8).toUpperCase() : order.id;

            return (
              <Link
                key={order.id}
                to={ROUTES.ACCOUNT_ORDER_DETAIL(order.id)}
                className="flex items-center justify-between gap-4 border border-stone-100 p-4 hover:border-stone-300 hover:bg-stone-50/50 transition-colors group"
              >
                {/* Infos principales */}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono text-stone-600">#{shortId}</span>
                    <span className={cn("text-[10px] px-2 py-0.5 font-medium shrink-0", s.cls)}>
                      {s.label}
                    </span>
                  </div>
                  <p className="text-xs text-stone-400">{date}</p>
                </div>

                {/* Total + flèche */}
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-medium text-stone-900">
                    {formatPrice(total, order.currency ?? "CAD")}
                  </span>
                  <ChevronRight size={14} strokeWidth={1.5} className="text-stone-300 group-hover:text-stone-600 transition-colors" />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
