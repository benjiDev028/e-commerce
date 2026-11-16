import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search, ChevronRight, ShoppingBag } from "lucide-react";
import { orderApi } from "../../../lib/api/order.api";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";

// ─── Palette statuts ──────────────────────────────────────────────────────────

export const ORDER_STATUS = {
  PENDING:   { label: "En attente",  cls: "bg-amber-50 text-amber-700",  dot: "bg-amber-400" },
  CONFIRMED: { label: "Confirmée",   cls: "bg-blue-50 text-blue-700",    dot: "bg-blue-400" },
  SHIPPED:   { label: "Expédiée",    cls: "bg-indigo-50 text-indigo-700", dot: "bg-indigo-400" },
  DELIVERED: { label: "Livrée",      cls: "bg-green-50 text-green-700",  dot: "bg-green-500" },
  CANCELLED: { label: "Annulée",     cls: "bg-red-50 text-red-700",      dot: "bg-red-400" },
};

const QUICK_ACTION = {
  PENDING:   { label: "Confirmer",           action: "CONFIRM" },
  CONFIRMED: { label: "Marquer expédiée",    action: "SHIP" },
  SHIPPED:   { label: "Confirmer livraison", action: "DELIVER" },
};

const PERIODS = [
  { label: "Aujourd'hui",      value: "today" },
  { label: "7 derniers jours", value: "7d" },
  { label: "30 derniers jours", value: "30d" },
  { label: "Tous",             value: "all" },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function relativeDate(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const h = Math.floor(diff / 3_600_000);
  if (h < 1) return "Il y a moins d'1h";
  if (h < 24) return `Il y a ${h}h`;
  const d = Math.floor(h / 24);
  return `Il y a ${d}j`;
}

function isInPeriod(iso, period) {
  const diff = Date.now() - new Date(iso).getTime();
  const h = diff / 3_600_000;
  if (period === "today") return h < 24;
  if (period === "7d")    return h < 24 * 7;
  if (period === "30d")   return h < 24 * 30;
  return true;
}

function StatusPill({ status }) {
  const cfg = ORDER_STATUS[status] ?? { label: status, cls: "bg-stone-50 text-stone-500" };
  return (
    <span className={cn("text-xs px-2.5 py-1 font-medium", cfg.cls)}>
      {cfg.label}
    </span>
  );
}

function RowSkeleton() {
  return (
    <tr className="border-b border-stone-50 animate-pulse">
      {[1, 2, 3, 4, 5, 6, 7].map((k) => (
        <td key={k} className="px-5 py-4">
          <div className="h-3 bg-stone-100 rounded w-3/4" />
        </td>
      ))}
    </tr>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DashboardOrdersPage() {
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [period, setPeriod]             = useState("all");
  const [search, setSearch]             = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["tenant-orders", statusFilter],
    queryFn: () => orderApi.getTenantOrders({
      status: statusFilter !== "ALL" && statusFilter !== "UNPAID" ? statusFilter : undefined,
      unpaid_delivered: statusFilter === "UNPAID" ? true : undefined,
      sort: "newest",
      page: 1,
      limit: 50,
    }),
  });

  const allOrders = data?.data ?? [];

  const filtered = allOrders.filter((o) => {
    const matchPeriod = isInPeriod(o.created_at, period);
    const matchSearch = search === "" || o.id.toLowerCase().includes(search.toLowerCase());
    return matchPeriod && matchSearch;
  });

  return (
    <div className="flex flex-col gap-6">

      {/* Titre */}
      <div>
        <h1 className="text-2xl font-light text-stone-900 tracking-wide">Commandes</h1>
        <p className="text-sm text-stone-400 mt-1">
          {isLoading ? "Chargement…" : `${filtered.length} commande${filtered.length !== 1 ? "s" : ""}`}
          {statusFilter !== "ALL" && ` · ${statusFilter === "UNPAID" ? "Livrées non payées" : ORDER_STATUS[statusFilter]?.label}`}
        </p>
      </div>

      {/* Filtres statut (pills) */}
      <div className="flex items-center gap-2 flex-wrap">
        {["ALL", "PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED", "UNPAID"].map((s) => {
          const cfg = ORDER_STATUS[s];
          const isActive = statusFilter === s;
          return (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={cn(
                "px-3.5 py-1.5 text-xs font-medium transition-colors border",
                isActive
                  ? "bg-stone-900 text-white border-stone-900"
                  : "bg-white text-stone-500 border-stone-200 hover:border-stone-400 hover:text-stone-900"
              )}
            >
              {s === "ALL" ? "Toutes" : s === "UNPAID" ? "Livrées non payées" : cfg?.label}
            </button>
          );
        })}
      </div>

      {/* Barre recherche + période */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative min-w-[200px] max-w-xs">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" strokeWidth={1.5} />
          <input
            type="text"
            placeholder="Rechercher par ID…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full border border-stone-200 pl-8 pr-4 py-2 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-400 bg-white"
          />
        </div>

        <div className="flex items-center gap-1 bg-white border border-stone-200 p-0.5">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              onClick={() => setPeriod(p.value)}
              className={cn(
                "px-3 py-1.5 text-xs font-medium transition-colors",
                period === p.value
                  ? "bg-stone-900 text-white"
                  : "text-stone-500 hover:text-stone-900"
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-stone-100">
        {!isLoading && filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <ShoppingBag size={36} strokeWidth={1} className="text-stone-200 mb-4" />
            <p className="text-sm font-medium text-stone-900 mb-1">Aucune commande</p>
            <p className="text-xs text-stone-400">
              Modifiez les filtres ou attendez de nouvelles commandes.
            </p>
          </div>
        ) : (
          <table className="table-cards w-full">
            <thead>
              <tr className="border-b border-stone-100">
                {["ID", "Date", "Articles", "Montant", "Statut", "Action rapide", ""].map((h) => (
                  <th
                    key={h}
                    className="text-left text-[10px] font-medium text-stone-400 uppercase tracking-wide px-5 py-3.5"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading
                ? Array.from({ length: 4 }).map((_, i) => <RowSkeleton key={i} />)
                : filtered.map((o) => {
                    // « Payer maintenant » pas encore payé : rien à faire pour la boutique
                    const awaitingPayment = o.payment_timing === "PAY_NOW" && o.payment_status !== "PAID";
                    const action = o.status === "PENDING" && awaitingPayment ? null : QUICK_ACTION[o.status];
                    return (
                      <tr
                        key={o.id}
                        className="border-b border-stone-50 last:border-0 hover:bg-stone-50/50 transition-colors group"
                      >
                        <td className="px-5 py-3.5">
                          <span className="text-sm font-medium text-stone-900 font-mono">
                            #{o.order_code ?? o.id.slice(-8).toUpperCase()}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className="text-xs text-stone-500"
                            title={new Date(o.created_at).toLocaleString("fr-FR")}
                          >
                            {relativeDate(o.created_at)}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-sm text-stone-600">
                          {o.items?.length ?? 0} article{(o.items?.length ?? 0) > 1 ? "s" : ""}
                        </td>
                        <td className="px-5 py-3.5 text-sm font-medium text-stone-900">
                          {formatPrice(o.total, o.currency)}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusPill status={o.status} />
                            {o.status === "PENDING" && o.payment_status === "PAID" && (
                              <span
                                className="text-[10px] font-medium text-green-800 bg-green-50 border border-green-200 px-1.5 py-0.5"
                                title="Le client a payé : confirmez la commande, ou annulez-la (le client sera remboursé)."
                              >
                                Payée · à confirmer
                              </span>
                            )}
                            {o.status === "PENDING" && awaitingPayment && (
                              <span
                                className="text-[10px] font-medium text-stone-500 bg-stone-50 border border-stone-200 px-1.5 py-0.5"
                                title="Le client n'a pas encore payé. Ne préparez rien pour l'instant."
                              >
                                Paiement en attente
                              </span>
                            )}
                            {o.status === "DELIVERED" && ["UNPAID", "PENDING"].includes(o.payment_status) && (
                              <span
                                className="text-[10px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5"
                                title="Le client n'a pas encore payé avec son lien. Il est relancé automatiquement."
                              >
                                Non payée
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          {action ? (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(ROUTES.DASHBOARD_ORDER_DETAIL(o.id));
                              }}
                              className="text-xs font-medium text-stone-600 border border-stone-200 px-3 py-1.5 hover:bg-stone-900 hover:text-white hover:border-stone-900 transition-colors"
                            >
                              {action.label}
                            </button>
                          ) : (
                            <span className="text-xs text-stone-300">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <button
                            onClick={() => navigate(ROUTES.DASHBOARD_ORDER_DETAIL(o.id))}
                            className="text-stone-300 group-hover:text-stone-500 transition-colors"
                          >
                            <ChevronRight size={16} strokeWidth={1.5} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
            </tbody>
          </table>
        )}
      </div>

    </div>
  );
}
