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

function OrderRowSkeleton() {
  return (
    <tr className="border-b border-stone-50 animate-pulse">
      {[1, 2, 3, 4, 5].map((k) => (
        <td key={k} className="px-5 py-4">
          <div className="h-3 bg-stone-100 rounded w-3/4" />
        </td>
      ))}
    </tr>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function OrdersPage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["my-orders"],
    queryFn: orderApi.getAll,
    retry: 1,
  });

  const orders = Array.isArray(data) ? data : data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-light text-stone-900 tracking-wide">Mes commandes</h2>
        <p className="text-xs text-stone-400 mt-1">
          {isLoading ? "Chargement…" : `${orders.length} commande${orders.length > 1 ? "s" : ""}`}
        </p>
      </div>

      <div className="bg-white border border-stone-100 overflow-x-auto">
        {isError ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <Package size={32} strokeWidth={1} className="text-stone-200 mb-3" />
            <p className="text-sm text-stone-500">Impossible de charger vos commandes.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50">
                {["Commande", "Date", "Statut", "Total", ""].map((h) => (
                  <th key={h} className="text-left text-[10px] font-medium text-stone-400 uppercase tracking-wide px-5 py-3.5">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 3 }).map((_, i) => <OrderRowSkeleton key={i} />)
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-16 text-center">
                    <Package size={32} strokeWidth={1} className="text-stone-200 mx-auto mb-3" />
                    <p className="text-sm font-medium text-stone-900 mb-1">Aucune commande pour l'instant</p>
                    <p className="text-xs text-stone-400">Vos commandes apparaîtront ici.</p>
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const s = STATUS[order.status] ?? { label: order.status, cls: "bg-stone-100 text-stone-500" };
                  const total = order.items?.reduce((acc, i) => acc + i.unit_price * i.qty, 0) ?? order.total ?? 0;
                  return (
                    <tr key={order.id} className="border-b border-stone-50 last:border-0 hover:bg-stone-50/50 transition-colors">
                      <td className="px-5 py-4">
                        <span className="text-xs font-mono text-stone-600">
                          #{typeof order.id === "string" ? order.id.slice(-8).toUpperCase() : order.id}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-xs text-stone-500">
                        {order.created_at ? fmtDate(order.created_at) : order.date ? fmtDate(order.date) : "—"}
                      </td>
                      <td className="px-5 py-4">
                        <span className={cn("text-xs px-2 py-0.5 font-medium", s.cls)}>{s.label}</span>
                      </td>
                      <td className="px-5 py-4 text-sm font-medium text-stone-900">
                        {formatPrice(total, order.currency ?? "CAD")}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <Link
                          to={ROUTES.ACCOUNT_ORDER_DETAIL(order.id)}
                          className="inline-flex items-center gap-0.5 text-xs text-stone-400 hover:text-stone-900 transition-colors"
                        >
                          Détail <ChevronRight size={12} strokeWidth={1.5} />
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
