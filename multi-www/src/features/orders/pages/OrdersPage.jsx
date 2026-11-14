import { useEffect } from "react";
import { Link } from "react-router-dom";
import InvoiceButton from "../../../components/ui/InvoiceButton";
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
  PART_REFUNDED: { label: "Remboursée en partie", cls: "bg-stone-100 text-stone-500" },
};

// Une commande remboursée l'affiche à la place de son statut
const displayStatus = (order) =>
  ["REFUNDED", "PART_REFUNDED"].includes(order.payment_status) ? order.payment_status : order.status;

function fmtDate(iso) {
  return new Date(iso).toLocaleDateString("fr-CA", {
    day: "2-digit", month: "short", year: "numeric",
  });
}

function OrderRowSkeleton() {
  return (
    <tr className="border-b border-stone-50 animate-pulse">
      {[...Array(5)].map((_, i) => (
        <td key={i} className="px-5 py-4">
          <div className="h-3 bg-stone-100 rounded w-3/4" />
        </td>
      ))}
    </tr>
  );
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

  useEffect(() => {
    document.title = "Mes commandes — Zariha";
    return () => { document.title = "Zariha"; };
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-light text-stone-900 tracking-wide">Mes commandes</h2>
        <p className="text-xs text-stone-400 mt-1">
          {isLoading ? "Chargement…" : `${orders.length} commande${orders.length > 1 ? "s" : ""}`}
        </p>
      </div>

      {isError ? (
        <div className="bg-white border border-stone-100 flex flex-col items-center justify-center py-16 text-center">
          <Package size={32} strokeWidth={1} className="text-stone-200 mb-3" />
          <p className="text-sm text-stone-500">Impossible de charger vos commandes.</p>
        </div>
      ) : orders.length === 0 && !isLoading ? (
        <div className="bg-white border border-stone-100 flex flex-col items-center justify-center py-16 text-center">
          <Package size={32} strokeWidth={1} className="text-stone-200 mx-auto mb-3" />
          <p className="text-sm font-medium text-stone-900 mb-1">Aucune commande pour l'instant</p>
          <p className="text-xs text-stone-400">Vos commandes apparaîtront ici.</p>
        </div>
      ) : (
        <>
          {/* ── Vue mobile : cartes empilées ── */}
          <div className="md:hidden space-y-2">
            {isLoading
              ? Array.from({ length: 3 }).map((_, i) => <OrderCardSkeleton key={i} />)
              : orders.map((order) => {
                  const s = STATUS[displayStatus(order)] ?? { label: order.status, cls: "bg-stone-100 text-stone-500" };
                  const total = order.total ?? 0;
                  const date  = order.created_at ? fmtDate(order.created_at) : order.date ? fmtDate(order.date) : "—";
                  return (
                    <div key={order.id} className="bg-white border border-stone-100 hover:border-stone-300 transition-colors">
                    <Link
                      to={ROUTES.ACCOUNT_ORDER_DETAIL(order.id)}
                      className="block p-4 pb-2"
                    >
                      <div className="flex items-start justify-between mb-2">
                        <span className="text-xs font-mono text-stone-600">
                          #{order.order_code ?? (typeof order.id === "string" ? order.id.slice(-8).toUpperCase() : order.id)}
                        </span>
                        <span className={cn("text-xs px-2 py-0.5 font-medium", s.cls)}>{s.label}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-stone-400">{date}</span>
                        <span className="text-sm font-semibold text-stone-900">
                          {formatPrice(total, order.currency ?? "USD")}
                        </span>
                      </div>
                    </Link>
                    <div className="flex items-center justify-between gap-2 px-4 pb-3">
                      <InvoiceButton order={order} />
                      <Link
                        to={ROUTES.ACCOUNT_ORDER_DETAIL(order.id)}
                        className="ml-auto text-xs text-stone-400 flex items-center gap-0.5"
                      >
                        Voir le détail <ChevronRight size={11} strokeWidth={1.5} />
                      </Link>
                    </div>
                    </div>
                  );
                })}
          </div>

          {/* ── Vue desktop : tableau ── */}
          <div className="hidden md:block bg-white border border-stone-100">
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
                {isLoading
                  ? Array.from({ length: 3 }).map((_, i) => <OrderRowSkeleton key={i} />)
                  : orders.map((order) => {
                      const s = STATUS[displayStatus(order)] ?? { label: order.status, cls: "bg-stone-100 text-stone-500" };
                      const total = order.total ?? 0;
                      return (
                        <tr key={order.id} className="border-b border-stone-50 last:border-0 hover:bg-stone-50/50 transition-colors">
                          <td className="px-5 py-4">
                            <span className="text-xs font-mono text-stone-600">
                              #{order.order_code ?? (typeof order.id === "string" ? order.id.slice(-8).toUpperCase() : order.id)}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-xs text-stone-500">
                            {order.created_at ? fmtDate(order.created_at) : order.date ? fmtDate(order.date) : "—"}
                          </td>
                          <td className="px-5 py-4">
                            <span className={cn("text-xs px-2 py-0.5 font-medium", s.cls)}>{s.label}</span>
                          </td>
                          <td className="px-5 py-4 text-sm font-medium text-stone-900">
                            {formatPrice(total, order.currency ?? "USD")}
                          </td>
                          <td className="px-5 py-4 text-right whitespace-nowrap">
                            <InvoiceButton order={order} className="mr-3" />
                            <Link
                              to={ROUTES.ACCOUNT_ORDER_DETAIL(order.id)}
                              className="inline-flex items-center gap-0.5 text-xs text-stone-400 hover:text-stone-900 transition-colors"
                            >
                              Détail <ChevronRight size={12} strokeWidth={1.5} />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
