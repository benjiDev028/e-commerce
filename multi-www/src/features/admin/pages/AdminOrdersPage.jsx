import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useSearchParamState } from "../../../hooks/useSearchParamState";
import { useDebounce } from "../../../hooks/useDebounce";
import { Search, ShoppingBag, ChevronRight } from "lucide-react";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";
import StatusBadge from "../../../components/ui/StatusBadge";
import { TableSkeleton } from "../../../components/ui/Skeleton";

// ─── Mock data ────────────────────────────────────────────────────────────────

const MOCK_ORDERS = [
  { id: "ord-7f3a91bc", tenant_id: 4, tenant_name: "UrbanWear MTL",    customer_email: "alexandre.tremblay@gmail.com", amount: 187.50, currency: "CAD", status: "PENDING",   date: "2026-04-18T09:14:00Z" },
  { id: "ord-2c8e04df", tenant_id: 5, tenant_name: "Épicerie Sauvage", customer_email: "marie.fortin@hotmail.com",      amount: 64.00,  currency: "CAD", status: "CONFIRMED", date: "2026-04-17T14:32:00Z" },
  { id: "ord-5b1d72aa", tenant_id: 4, tenant_name: "UrbanWear MTL",    customer_email: "jean.leclerc@gmail.com",        amount: 210.75, currency: "CAD", status: "SHIPPED",   date: "2026-04-16T11:05:00Z" },
  { id: "ord-9a0e38c1", tenant_id: 5, tenant_name: "Épicerie Sauvage", customer_email: "sophie.gagnon@outlook.com",    amount: 345.00, currency: "CAD", status: "DELIVERED", date: "2026-04-15T08:50:00Z" },
  { id: "ord-3d6f11e8", tenant_id: 4, tenant_name: "UrbanWear MTL",    customer_email: "pierre.bouchard@gmail.com",    amount: 45.00,  currency: "CAD", status: "CANCELLED", date: "2026-04-14T16:20:00Z" },
  { id: "ord-c4a7b290", tenant_id: 5, tenant_name: "Épicerie Sauvage", customer_email: "marie.fortin@hotmail.com",     amount: 128.00, currency: "CAD", status: "DELIVERED", date: "2026-04-13T10:00:00Z" },
  { id: "ord-e1f9d53b", tenant_id: 4, tenant_name: "UrbanWear MTL",    customer_email: "lucas.roy@gmail.com",          amount: 89.00,  currency: "CAD", status: "SHIPPED",   date: "2026-04-12T13:45:00Z" },
  { id: "ord-a8b2c3d4", tenant_id: 5, tenant_name: "Épicerie Sauvage", customer_email: "claire.leblanc@gmail.com",    amount: 520.00, currency: "CAD", status: "CONFIRMED", date: "2026-04-11T09:30:00Z" },
];

const MOCK_TENANTS = [
  { id: 4, name: "UrbanWear MTL" },
  { id: 5, name: "Épicerie Sauvage" },
];

// ─── Constants ────────────────────────────────────────────────────────────────

const STATUS_LABELS = {
  PENDING:   "En attente",
  CONFIRMED: "Confirmée",
  SHIPPED:   "Expédiée",
  DELIVERED: "Livrée",
  CANCELLED: "Annulée",
};

const STATUSES = ["ALL", "PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"];

const PERIODS = [
  { label: "Aujourd'hui", value: "today" },
  { label: "7j",          value: "7d"    },
  { label: "30j",         value: "30d"   },
  { label: "Tous",        value: "all"   },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function maskEmail(email) {
  const [local, domain] = email.split("@");
  return `${local[0]}***@${domain}`;
}

function relativeDate(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const h = Math.floor(diff / 3_600_000);
  if (h < 1)  return "Il y a moins d'1h";
  if (h < 24) return `Il y a ${h}h`;
  return `Il y a ${Math.floor(h / 24)}j`;
}

function isInPeriod(iso, period) {
  const h = (Date.now() - new Date(iso).getTime()) / 3_600_000;
  if (period === "today") return h < 24;
  if (period === "7d")    return h < 24 * 7;
  if (period === "30d")   return h < 24 * 30;
  return true;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminOrdersPage() {
  const [statusFilter, setStatusFilter] = useSearchParamState("status", "ALL");
  const [tenantFilter, setTenantFilter] = useSearchParamState("tenant", "all");
  const [period, setPeriod]             = useSearchParamState("period", "all");
  const [search, setSearch]             = useSearchParamState("q", "");
  const [searchInput, setSearchInput]   = useState(search);
  const debouncedSearch = useDebounce(searchInput);
  useEffect(() => { setSearch(debouncedSearch); }, [debouncedSearch, setSearch]);

  // Mock — remplacer par useQuery(adminOrderApi.getAll) quand l'endpoint sera prêt
  const isLoading = false;
  const filtered = MOCK_ORDERS.filter((o) => {
    const matchStatus = statusFilter === "ALL" || o.status === statusFilter;
    const matchTenant = tenantFilter === "all" || String(o.tenant_id) === tenantFilter;
    const matchPeriod = isInPeriod(o.date, period);
    const matchSearch = !searchInput || o.id.toLowerCase().includes(searchInput.toLowerCase());
    return matchStatus && matchTenant && matchPeriod && matchSearch;
  });

  return (
    <div className="space-y-6">

      {/* Header */}
      <div>
        <h1 className="text-lg font-semibold text-stone-900">Commandes</h1>
        <p className="text-xs text-stone-400 mt-0.5">
          {filtered.length} commande{filtered.length !== 1 ? "s" : ""} · toutes boutiques
          <span className="ml-2 text-amber-500">· données de démonstration</span>
        </p>
      </div>

      {/* Filtres statut */}
      <div className="flex items-center gap-2 flex-wrap">
        {STATUSES.map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={cn(
              "text-xs px-3.5 py-1.5 border transition-colors",
              statusFilter === s
                ? "bg-stone-900 text-white border-stone-900"
                : "bg-white text-stone-500 border-stone-200 hover:border-stone-400"
            )}
          >
            {s === "ALL" ? "Toutes" : STATUS_LABELS[s]}
          </button>
        ))}
      </div>

      {/* Barre recherche + tenant + période */}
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

        <select
          value={tenantFilter}
          onChange={(e) => setTenantFilter(e.target.value)}
          className="border border-stone-200 px-3 py-2 text-sm text-stone-600 bg-white focus:outline-none focus:border-stone-400"
        >
          <option value="all">Toutes les boutiques</option>
          {MOCK_TENANTS.map((t) => (
            <option key={t.id} value={String(t.id)}>{t.name}</option>
          ))}
        </select>

        <div className="flex items-center gap-1 bg-white border border-stone-200 p-0.5">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              onClick={() => setPeriod(p.value)}
              className={cn(
                "px-3 py-1.5 text-xs font-medium transition-colors",
                period === p.value ? "bg-stone-900 text-white" : "text-stone-500 hover:text-stone-900"
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-stone-100 overflow-x-auto">
        {isLoading ? (
          <table className="w-full"><tbody><TableSkeleton rows={6} cols={7} /></tbody></table>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <ShoppingBag size={36} strokeWidth={1} className="text-stone-200 mb-4" />
            <p className="text-sm font-medium text-stone-900 mb-1">Aucune commande</p>
            <p className="text-xs text-stone-400">Modifiez les filtres.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-100 bg-stone-50">
                {["ID", "Boutique", "Customer", "Montant", "Statut", "Date", ""].map((h) => (
                  <th key={h} className="text-left text-xs font-medium text-stone-500 px-5 py-3">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-50">
              {filtered.map((o) => (
                <tr key={o.id} className="hover:bg-stone-50 transition-colors">
                  <td className="px-5 py-3.5">
                    <span className="text-xs font-mono font-medium text-stone-900">
                      #{o.id.slice(-8).toUpperCase()}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <Link
                      to={ROUTES.ADMIN_TENANT_DETAIL(o.tenant_id)}
                      className="text-xs text-stone-600 hover:text-stone-900 hover:underline transition-colors"
                    >
                      {o.tenant_name}
                    </Link>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-stone-500">
                    {maskEmail(o.customer_email)}
                  </td>
                  <td className="px-5 py-3.5 text-xs font-medium text-stone-900">
                    {formatPrice(o.amount, o.currency)}
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusBadge type="order" status={o.status} />
                  </td>
                  <td
                    className="px-5 py-3.5 text-xs text-stone-400"
                    title={new Date(o.date).toLocaleString("fr-FR")}
                  >
                    {relativeDate(o.date)}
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
    </div>
  );
}
