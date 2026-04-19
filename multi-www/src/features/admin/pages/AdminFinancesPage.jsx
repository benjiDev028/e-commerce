import { Link } from "react-router-dom";
import { TrendingUp, Clock, Wallet, RefreshCw, ExternalLink, Download } from "lucide-react";
import { KpiCardSkeleton, TableSkeleton } from "../../../components/ui/Skeleton";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { ROUTES } from "../../../constants/routes";
import { formatPrice } from "../../../utils/formatPrice";
import { cn } from "../../../utils/cn";

// ─── Mock data ────────────────────────────────────────────────────────────────

const MOCK_SUMMARY = {
  platform_revenue_month: 1_248.60,
  volume_total:           18_420.00,
  refunds_pending:        3,
  next_payout:            4_320.00,
  currency: "CAD",
};

const MOCK_CHART = [
  { day: "1 avr", commission: 42 },
  { day: "3 avr", commission: 78 },
  { day: "5 avr", commission: 35 },
  { day: "7 avr", commission: 95 },
  { day: "9 avr", commission: 120 },
  { day: "11 avr", commission: 88 },
  { day: "13 avr", commission: 145 },
  { day: "15 avr", commission: 60 },
  { day: "17 avr", commission: 185 },
  { day: "18 avr", commission: 200 },
];

const MOCK_SETTLEMENTS = [
  { id: "set-001", date: "2026-04-17T10:00:00Z", tenant_id: 4, tenant_name: "UrbanWear MTL",    order_id: "ord-9a0e38c1", gross: 345.00, rate: 6, commission: 20.70, net: 324.30, currency: "CAD" },
  { id: "set-002", date: "2026-04-16T14:30:00Z", tenant_id: 5, tenant_name: "Épicerie Sauvage", order_id: "ord-2c8e04df", gross: 64.00,  rate: 8, commission: 5.12,  net: 58.88,  currency: "CAD" },
  { id: "set-003", date: "2026-04-14T09:15:00Z", tenant_id: 4, tenant_name: "UrbanWear MTL",    order_id: "ord-c4a7b290", gross: 128.00, rate: 8, commission: 10.24, net: 117.76, currency: "CAD" },
  { id: "set-004", date: "2026-04-12T11:00:00Z", tenant_id: 5, tenant_name: "Épicerie Sauvage", order_id: "ord-e1f9d53b", gross: 89.00,  rate: 8, commission: 7.12,  net: 81.88,  currency: "CAD" },
  { id: "set-005", date: "2026-04-10T15:45:00Z", tenant_id: 4, tenant_name: "UrbanWear MTL",    order_id: "ord-5b1d72aa", gross: 210.75, rate: 6, commission: 12.65, net: 198.10, currency: "CAD" },
];

// ─── Composants ───────────────────────────────────────────────────────────────

function KpiCard({ icon: Icon, label, value, sub, highlight, alert }) {
  return (
    <div className={cn(
      "bg-white border p-5 flex flex-col gap-3",
      alert ? "border-amber-200" : "border-stone-100"
    )}>
      <div className="flex items-center justify-between">
        <span className="text-[10px] text-stone-400 font-medium tracking-wide uppercase">{label}</span>
        <div className={cn("w-7 h-7 flex items-center justify-center", alert ? "bg-amber-50" : "bg-stone-100")}>
          <Icon size={13} strokeWidth={1.5} className={alert ? "text-amber-600" : "text-stone-500"} />
        </div>
      </div>
      <p className={cn("text-2xl font-light tracking-tight",
        highlight ? "text-green-700" : alert ? "text-amber-700" : "text-stone-900"
      )}>
        {value}
      </p>
      <p className="text-xs text-stone-400">{sub}</p>
    </div>
  );
}

function formatShortDate(iso) {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

// ─── Page ─────────────────────────────────────────────────────────────────────

function exportCSV(settlements) {
  const headers = ["Date", "Boutique", "Commande", "Montant brut", "Taux %", "Commission", "Net owner", "Devise"];
  const rows = settlements.map((s) => [
    new Date(s.date).toLocaleDateString("fr-CA"),
    `"${s.tenant_name}"`,
    s.order_id,
    s.gross,
    s.rate,
    s.commission,
    s.net,
    s.currency,
  ]);
  const csv = [headers, ...rows].map((r) => r.join(",")).join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `versements-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AdminFinancesPage() {
  const cur = MOCK_SUMMARY.currency;
  // isLoading — remplacer par useQuery quand l'endpoint sera prêt
  const isLoading = false;

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-stone-900">Finances</h1>
          <p className="text-xs text-stone-400 mt-0.5">
            Commissions, versements et remboursements · toutes boutiques
            <span className="ml-2 text-amber-500">· données de démonstration</span>
          </p>
        </div>
        <Link
          to={ROUTES.ADMIN_REFUNDS}
          className="flex items-center gap-2 border border-stone-200 text-stone-600 px-4 py-2 text-xs font-medium hover:bg-stone-50 transition-colors"
        >
          Remboursements
          {MOCK_SUMMARY.refunds_pending > 0 && (
            <span className="inline-flex items-center justify-center min-w-[16px] h-4 bg-red-500 text-white text-[9px] font-bold rounded-full px-1">
              {MOCK_SUMMARY.refunds_pending}
            </span>
          )}
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => <KpiCardSkeleton key={i} />)
        ) : (
          <>
            <KpiCard
              icon={TrendingUp}
              label="Revenus plateforme (mois)"
              value={formatPrice(MOCK_SUMMARY.platform_revenue_month, cur)}
              sub="Depuis le 1er du mois"
              highlight
            />
            <KpiCard
              icon={Wallet}
              label="Volume total transactions"
              value={formatPrice(MOCK_SUMMARY.volume_total, cur)}
              sub="Toutes boutiques"
            />
            <KpiCard
              icon={Clock}
              label="Remboursements en attente"
              value={MOCK_SUMMARY.refunds_pending}
              sub="À traiter"
              alert={MOCK_SUMMARY.refunds_pending > 0}
            />
            <KpiCard
              icon={RefreshCw}
              label="Prochains versements"
              value={formatPrice(MOCK_SUMMARY.next_payout, cur)}
              sub="Période à venir"
            />
          </>
        )}
      </div>

      {/* Graphe commissions */}
      <div className="bg-white border border-stone-100 p-6">
        <h2 className="text-sm font-medium text-stone-900 mb-5">Commissions perçues (30 derniers jours)</h2>
        <ResponsiveContainer width="100%" height={200}>
          <AreaChart data={MOCK_CHART} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="adminCommGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#1c1917" stopOpacity={0.12} />
                <stop offset="95%" stopColor="#1c1917" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#f5f5f4" />
            <XAxis dataKey="day" tick={{ fontSize: 10, fill: "#a8a29e" }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 10, fill: "#a8a29e" }} axisLine={false} tickLine={false} unit=" $" />
            <Tooltip
              contentStyle={{ fontSize: 11, border: "1px solid #e7e5e4", borderRadius: 0 }}
              formatter={(v) => [`${v} $ CAD`, "Commission"]}
            />
            <Area type="monotone" dataKey="commission" stroke="#1c1917" strokeWidth={1.5} fill="url(#adminCommGrad)" dot={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Settlements récents */}
      <div className="bg-white border border-stone-100 overflow-x-auto">
        <div className="px-6 py-4 border-b border-stone-100 flex items-center justify-between">
          <h2 className="text-sm font-medium text-stone-900">Versements récents</h2>
          <button
            onClick={() => exportCSV(MOCK_SETTLEMENTS)}
            className="flex items-center gap-1.5 text-xs text-stone-500 hover:text-stone-900 border border-stone-200 px-3 py-1.5 hover:bg-stone-50 transition-colors"
          >
            <Download size={11} strokeWidth={1.5} />
            Exporter CSV
          </button>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-stone-100 bg-stone-50">
              {["Date", "Boutique", "Commande", "Montant brut", "Taux · Commission", "Net owner"].map((h) => (
                <th key={h} className="text-left text-xs font-medium text-stone-500 px-5 py-3">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-50">
            {isLoading ? (
              <TableSkeleton rows={5} cols={6} />
            ) : null}
            {!isLoading && MOCK_SETTLEMENTS.map((s) => (
              <tr key={s.id} className="hover:bg-stone-50 transition-colors">
                <td className="px-5 py-3.5 text-xs text-stone-500">{formatShortDate(s.date)}</td>
                <td className="px-5 py-3.5">
                  <Link
                    to={ROUTES.ADMIN_TENANT_DETAIL(s.tenant_id)}
                    className="text-xs text-stone-700 hover:text-stone-900 hover:underline transition-colors"
                  >
                    {s.tenant_name}
                  </Link>
                </td>
                <td className="px-5 py-3.5">
                  <Link
                    to={ROUTES.ADMIN_ORDER_DETAIL(s.order_id)}
                    className="flex items-center gap-1 text-xs font-mono text-stone-600 hover:text-stone-900 hover:underline transition-colors"
                  >
                    #{s.order_id.slice(-8).toUpperCase()}
                    <ExternalLink size={9} strokeWidth={1.5} />
                  </Link>
                </td>
                <td className="px-5 py-3.5 text-xs text-stone-700">{formatPrice(s.gross, s.currency)}</td>
                <td className="px-5 py-3.5 text-xs text-stone-500">
                  {s.rate}% · <span className="text-red-600">−{formatPrice(s.commission, s.currency)}</span>
                </td>
                <td className="px-5 py-3.5 text-xs font-medium text-green-700">{formatPrice(s.net, s.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
