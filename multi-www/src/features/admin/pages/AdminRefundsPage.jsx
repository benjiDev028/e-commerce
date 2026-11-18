import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, RefreshCw } from "lucide-react";
import { useSearchParamState } from "../../../hooks/useSearchParamState";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";
import StatusBadge from "../../../components/ui/StatusBadge";
import { TableSkeleton } from "../../../components/ui/Skeleton";
import { refundApi } from "../../../lib/api/refund.api";
import { adminTenantApi } from "../../../lib/api/admin.api";

// Ordre de traitement : à décider, puis à rembourser
const FILTERS = [
  { value: "PENDING",   label: "À décider" },
  { value: "APPROVED",  label: "À rembourser" },
  { value: "COMPLETED", label: "Remboursées" },
  { value: "REJECTED",  label: "Refusées" },
  { value: "ALL",       label: "Toutes" },
];

function relativeDate(iso) {
  const h = (Date.now() - new Date(iso).getTime()) / 3_600_000;
  if (h < 1)  return "Il y a moins d'1h";
  if (h < 24) return `Il y a ${Math.floor(h)}h`;
  return `Il y a ${Math.floor(h / 24)}j`;
}

export default function AdminRefundsPage() {
  const [statusFilter, setStatusFilter] = useSearchParamState("status", "PENDING");
  const [tenantId, setTenantId] = useSearchParamState("tenant_id", "");
  const [dateFrom, setDateFrom] = useSearchParamState("date_from", "");
  const [dateTo, setDateTo] = useSearchParamState("date_to", "");
  const [page, setPage] = useSearchParamState("page", "1");
  const params = {
    status: statusFilter !== "ALL" ? statusFilter : undefined,
    tenant_id: tenantId || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    page: parseInt(page, 10) || 1,
    limit: 20,
  };

  const { data, isLoading, isError } = useQuery({
    queryKey: ["admin-refunds", params],
    queryFn: () => refundApi.listAdmin(params),
    keepPreviousData: true,
  });

  // Dropdown boutique : les 100 premières (suffisant pour un filtre admin)
  const { data: tenantsData } = useQuery({
    queryKey: ["admin-tenants-lite"],
    queryFn: () => adminTenantApi.getAll({ limit: 100 }),
    staleTime: 5 * 60 * 1000,
  });
  const tenantOptions = tenantsData?.data ?? [];

  const resetFilters = () => {
    setTenantId(""); setDateFrom(""); setDateTo(""); setPage("1");
  };
  const hasExtraFilters = tenantId || dateFrom || dateTo;

  const refunds = data?.data ?? [];
  const counts = data?.counts ?? {};
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold text-stone-900">Remboursements</h1>
        <p className="text-xs text-stone-400 mt-0.5">
          Réclamations des clients et commandes payées puis annulées. Une réclamation est possible
          7 jours après la livraison ; les fonds de la boutique restent bloqués tant qu'elle est en attente.
        </p>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => { setStatusFilter(f.value); setPage("1"); }}
            className={cn(
              "text-xs px-3.5 py-1.5 border transition-colors inline-flex items-center gap-1.5",
              statusFilter === f.value
                ? "bg-stone-900 text-white border-stone-900"
                : "bg-white text-stone-500 border-stone-200 hover:border-stone-400"
            )}
          >
            {f.label}
            {(f.value === "PENDING" || f.value === "APPROVED") && counts[f.value] > 0 && (
              <span className="min-w-[18px] h-[18px] inline-flex items-center justify-center bg-red-500 text-white text-[9px] font-bold rounded-full px-1">
                {counts[f.value]}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <select
          value={tenantId}
          onChange={(e) => { setTenantId(e.target.value); setPage("1"); }}
          className="text-xs px-3 py-2 border border-stone-200 bg-white text-stone-600 min-w-[180px]"
        >
          <option value="">Toutes les boutiques</option>
          {tenantOptions.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => { setDateFrom(e.target.value); setPage("1"); }}
          className="text-xs px-3 py-2 border border-stone-200 bg-white text-stone-600"
          aria-label="Du"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => { setDateTo(e.target.value); setPage("1"); }}
          className="text-xs px-3 py-2 border border-stone-200 bg-white text-stone-600"
          aria-label="Au"
        />
        {hasExtraFilters && (
          <button onClick={resetFilters} className="text-xs text-stone-400 hover:text-stone-900 underline underline-offset-2">
            Réinitialiser
          </button>
        )}
      </div>

      <div className="bg-white border border-stone-100 overflow-x-auto">
        {isLoading ? (
          <table className="w-full"><tbody><TableSkeleton rows={6} cols={7} /></tbody></table>
        ) : isError ? (
          <p className="py-16 text-center text-sm text-red-600">Impossible de charger les remboursements.</p>
        ) : refunds.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <RefreshCw size={36} strokeWidth={1} className="text-stone-200 mb-4" />
            <p className="text-sm font-medium text-stone-900 mb-1">Aucune demande</p>
            <p className="text-xs text-stone-400">Rien à traiter dans cette catégorie.</p>
          </div>
        ) : (
          <table className="table-cards w-full text-sm">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50">
                {["Commande", "Boutique", "Client", "Montant", "Motif", "Statut", "Date", ""].map((h) => (
                  <th key={h} className="text-left text-xs font-medium text-stone-500 px-5 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-50">
              {refunds.map((r) => (
                <tr key={r.id} className="hover:bg-stone-50 transition-colors">
                  <td className="px-5 py-3.5">
                    <Link to={ROUTES.ADMIN_ORDER_DETAIL(r.order_id)} className="text-xs font-mono text-stone-600 hover:underline">
                      #{r.order_code ?? r.order_id.slice(-8).toUpperCase()}
                    </Link>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-stone-600">{r.tenant_name ?? `#${r.tenant_id}`}</td>
                  <td className="px-5 py-3.5 text-xs text-stone-500">{r.customer_name ?? r.customer_email ?? "—"}</td>
                  <td className="px-5 py-3.5 text-xs font-medium text-stone-900">
                    {formatPrice(Number(r.amount_approved ?? r.order_total), r.currency)}
                  </td>
                  <td className="px-5 py-3.5 text-xs text-stone-500 max-w-[160px] truncate" title={r.reason_label}>
                    {r.reason_label}
                  </td>
                  <td className="px-5 py-3.5"><StatusBadge type="refund" status={r.status} /></td>
                  <td className="px-5 py-3.5 text-xs text-stone-400" title={new Date(r.created_at).toLocaleString("fr-FR")}>
                    {relativeDate(r.created_at)}
                  </td>
                  <td className="px-5 py-3.5">
                    <Link
                      to={ROUTES.ADMIN_REFUND_DETAIL(r.id)}
                      className="flex items-center gap-0.5 text-[10px] text-stone-500 hover:text-stone-900 transition-colors"
                    >
                      {r.status === "PENDING" ? "Décider" : r.status === "APPROVED" ? "Rembourser" : "Détail"}
                      <ChevronRight size={11} />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2 text-xs">
          <button
            disabled={params.page <= 1}
            onClick={() => setPage(String(params.page - 1))}
            className="border border-stone-200 px-3 py-1.5 disabled:opacity-40"
          >
            Précédent
          </button>
          <span className="text-stone-500">Page {params.page} / {totalPages}</span>
          <button
            disabled={params.page >= totalPages}
            onClick={() => setPage(String(params.page + 1))}
            className="border border-stone-200 px-3 py-1.5 disabled:opacity-40"
          >
            Suivant
          </button>
        </div>
      )}
    </div>
  );
}
