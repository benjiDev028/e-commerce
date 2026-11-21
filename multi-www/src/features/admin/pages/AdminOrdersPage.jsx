import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useSearchParamState } from "../../../hooks/useSearchParamState";
import { useDebounce } from "../../../hooks/useDebounce";
import { Search, ShoppingBag, ChevronRight } from "lucide-react";
import { adminOrderApi } from "../../../lib/api/admin.api";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";
import StatusBadge from "../../../components/ui/StatusBadge";
import { TableSkeleton } from "../../../components/ui/Skeleton";

// ─── Constants ────────────────────────────────────────────────────────────────

const STATUS_LABELS = {
  PENDING:   "En attente",
  CONFIRMED: "Confirmée",
  SHIPPED:   "Expédiée",
  DELIVERED: "Livrée",
  CANCELLED: "Annulée",
};

const STATUSES = ["ALL", "PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED", "UNPAID", "REFUND"];
const SPECIAL_FILTERS = { REFUND: "Remboursement requis", UNPAID: "Livrée non payée" };

// Commande annulée alors que le paiement a été encaissé → à rembourser.
const needsRefund = (o) => o.status === "CANCELLED" && o.payment_status === "PAID";
// Livrée mais le client n'a pas encore utilisé son lien de paiement.
const unpaidDelivered = (o) => o.status === "DELIVERED" && ["UNPAID", "PENDING"].includes(o.payment_status);

// ─── Helpers ──────────────────────────────────────────────────────────────────

function relativeDate(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const h = Math.floor(diff / 3_600_000);
  if (h < 1)  return "Il y a moins d'1h";
  if (h < 24) return `Il y a ${h}h`;
  return `Il y a ${Math.floor(h / 24)}j`;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminOrdersPage() {
  const [statusFilter, setStatusFilter] = useSearchParamState("status", "ALL");
  const [tenantInput, setTenantInput]   = useSearchParamState("tenant", "");
  const [page, setPage]                 = useSearchParamState("page", "1");
  const [search, setSearch]             = useSearchParamState("q", "");
  const [searchInput, setSearchInput]   = useState(search);
  const debouncedSearch = useDebounce(searchInput);
  useEffect(() => { setSearch(debouncedSearch); }, [debouncedSearch, setSearch]);

  const params = {
    status: statusFilter !== "ALL" && !SPECIAL_FILTERS[statusFilter] ? statusFilter : undefined,
    refund_required: statusFilter === "REFUND" ? true : undefined,
    unpaid_delivered: statusFilter === "UNPAID" ? true : undefined,
    tenant_id: tenantInput ? parseInt(tenantInput, 10) : undefined,
    page: parseInt(page, 10) || 1,
    limit: 20,
  };

  const { data, isLoading } = useQuery({
    queryKey: ["admin-orders", params],
    queryFn: () => adminOrderApi.getAll(params),
    keepPreviousData: true,
  });

  const orders = data?.data ?? [];
  const total  = data?.total ?? 0;
  const currentPage = data?.page ?? 1;
  const totalPages = data ? Math.ceil(data.total / data.limit) : 1;

  return (
    <div className="space-y-6">

      {/* Header */}
      <div>
        <h1 className="text-lg font-semibold text-stone-900">Commandes</h1>
        <p className="text-xs text-stone-400 mt-0.5">
          {isLoading ? "Chargement…" : `${total} commande${total !== 1 ? "s" : ""} · toutes boutiques`}
        </p>
      </div>

      {/* Filtres statut */}
      <div className="flex items-center gap-2 flex-wrap">
        {STATUSES.map((s) => (
          <button
            key={s}
            onClick={() => { setStatusFilter(s); setPage("1"); }}
            className={cn(
              "text-xs px-3.5 py-1.5 border transition-colors",
              statusFilter === s
                ? "bg-stone-900 text-white border-stone-900"
                : "bg-white text-stone-500 border-stone-200 hover:border-stone-400"
            )}
          >
            {s === "ALL" ? "Toutes" : SPECIAL_FILTERS[s] ?? STATUS_LABELS[s]}
          </button>
        ))}
      </div>

      {/* Barre recherche + tenant */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" strokeWidth={1.5} />
          <input
            type="text"
            placeholder="Rechercher par ID…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="border border-stone-200 pl-8 pr-4 py-2 text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:border-stone-400 bg-white w-56"
          />
        </div>

        <input
          type="number"
          placeholder="Tenant ID…"
          value={tenantInput}
          onChange={(e) => { setTenantInput(e.target.value); setPage("1"); }}
          className="border border-stone-200 px-3 py-2 text-sm text-stone-600 bg-white focus:outline-none focus:border-stone-400 w-32"
        />
      </div>

      {/* Table */}
      <div className="bg-white border border-stone-100 overflow-x-auto">
        {isLoading ? (
          <table className="w-full"><tbody><TableSkeleton rows={6} cols={6} /></tbody></table>
        ) : orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <ShoppingBag size={36} strokeWidth={1} className="text-stone-200 mb-4" />
            <p className="text-sm font-medium text-stone-900 mb-1">Aucune commande</p>
            <p className="text-xs text-stone-400">Modifiez les filtres.</p>
          </div>
        ) : (
          <table className="table-cards w-full text-sm">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50">
                {["ID", "Boutique", "Utilisateur", "Montant", "Statut", "Date", ""].map((h) => (
                  <th key={h} className="text-left text-xs font-medium text-stone-500 px-5 py-3">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-50">
              {orders.filter((o) =>
                !search || o.id.toLowerCase().includes(search.toLowerCase())
              ).map((o) => (
                <tr key={o.id} className="hover:bg-stone-50 transition-colors">
                  <td className="px-5 py-3.5">
                    <span className="text-xs font-mono font-medium text-stone-900">
                      #{o.order_code ?? o.id.slice(-8).toUpperCase()}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <Link
                      to={ROUTES.ADMIN_TENANT_DETAIL(o.tenant_id)}
                      className="text-xs text-stone-600 hover:text-stone-900 hover:underline transition-colors"
                    >
                      {o.tenant_name ?? `#${o.tenant_id}`}
                    </Link>
                  </td>
                  <td className="px-5 py-3.5 text-xs">
                    {(() => {
                      const c = o.customer_snapshot || {};
                      const name = [c.first_name, c.last_name].filter(Boolean).join(" ");
                      return (
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span className="text-stone-900 font-medium">
                            {name || (o.user_id ? o.user_id.slice(-8).toUpperCase() : "—")}
                            {!o.user_id && (
                              <span className="ml-1.5 text-[10px] font-normal text-stone-500">· sans compte</span>
                            )}
                          </span>
                          {c.email && <span className="text-stone-400 truncate">{c.email}</span>}
                        </div>
                      );
                    })()}
                  </td>
                  <td className="px-5 py-3.5 text-xs font-medium text-stone-900">
                    {formatPrice(o.total, o.currency)}
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge type="order" status={o.status} />
                      {needsRefund(o) && (
                        <span className="text-[10px] font-medium text-red-700 bg-red-50 border border-red-100 px-1.5 py-0.5">
                          Payée · à rembourser
                        </span>
                      )}
                      {unpaidDelivered(o) && (
                        <span className="text-[10px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5">
                          Livrée · non payée
                        </span>
                      )}
                    </div>
                  </td>
                  <td
                    className="px-5 py-3.5 text-xs text-stone-400"
                    title={new Date(o.created_at).toLocaleString("fr-FR")}
                  >
                    {relativeDate(o.created_at)}
                  </td>
                  <td className="px-5 py-3.5">
                    <Link
                      to={ROUTES.ADMIN_ORDER_DETAIL(o.id)}
                      className="flex items-center gap-0.5 text-[10px] text-stone-400 hover:text-stone-900 transition-colors"
                    >
                      Détail <ChevronRight size={11} />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-stone-500">
          <span>Page {currentPage} / {totalPages}</span>
          <div className="flex gap-2">
            <button
              disabled={currentPage <= 1}
              onClick={() => setPage(String(currentPage - 1))}
              className="border border-stone-200 px-3 py-1.5 hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              ← Précédent
            </button>
            <button
              disabled={currentPage >= totalPages}
              onClick={() => setPage(String(currentPage + 1))}
              className="border border-stone-200 px-3 py-1.5 hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Suivant →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
