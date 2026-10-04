import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  ComposedChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import {
  Users, Store, Package, ShoppingBag, Wallet,
  TrendingUp, TrendingDown, CheckCircle, AlertCircle, ChevronRight,
} from "lucide-react";
import { adminTenantApi, adminOrderApi, adminUserApi, adminProductApi } from "../../../lib/api/admin.api";
import { ROUTES } from "../../../constants/routes";
import { cn } from "../../../utils/cn";

// ─── Helpers ──────────────────────────────────────────────────────────────────

const STATUS_STYLE = { PENDING: "bg-amber-50 text-amber-700", CONFIRMED: "bg-blue-50 text-blue-700", SHIPPED: "bg-indigo-50 text-indigo-700", DELIVERED: "bg-green-50 text-green-700", CANCELLED: "bg-red-50 text-red-700" };
const STATUS_LABEL = { PENDING: "En attente", CONFIRMED: "Confirmée", SHIPPED: "Expédiée", DELIVERED: "Livrée", CANCELLED: "Annulée" };

function fmt(n) { return new Intl.NumberFormat("fr-CA", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n); }
function fmtFull(n) { return new Intl.NumberFormat("fr-CA", { style: "currency", currency: "USD" }).format(n); }
function relDate(iso) {
  const h = Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000);
  if (h < 1) return "À l'instant";
  if (h < 24) return `Il y a ${h}h`;
  return `Il y a ${Math.floor(h / 24)}j`;
}

// ─── KPI Card ─────────────────────────────────────────────────────────────────

function KpiCard({ icon: Icon, label, value, sub, trend, accent = "stone" }) {
  const colors = {
    stone: { bg: "bg-stone-50",  icon: "text-stone-500"  },
    green: { bg: "bg-green-50",  icon: "text-green-600"  },
    amber: { bg: "bg-amber-50",  icon: "text-amber-600"  },
    blue:  { bg: "bg-blue-50",   icon: "text-blue-600"   },
    red:   { bg: "bg-red-50",    icon: "text-red-600"    },
  };
  const c = colors[accent] ?? colors.stone;
  const isPos = trend > 0;

  return (
    <div className="bg-white border border-stone-100 p-5">
      <div className="flex items-start justify-between">
        <div className={cn("w-9 h-9 flex items-center justify-center", c.bg)}>
          <Icon size={17} strokeWidth={1.5} className={c.icon} />
        </div>
        {trend != null && (
          <span className={cn("flex items-center gap-0.5 text-[10px] font-medium", isPos ? "text-green-600" : "text-red-500")}>
            {isPos ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
            {Math.abs(trend)}%
          </span>
        )}
      </div>
      <p className="mt-4 text-2xl font-semibold text-stone-900 tracking-tight">{value}</p>
      <p className="mt-0.5 text-xs text-stone-500">{label}</p>
      {sub && <p className="mt-1 text-[11px] text-stone-400">{sub}</p>}
    </div>
  );
}

// ─── Tooltip custom ───────────────────────────────────────────────────────────

function RevenueTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-stone-100 shadow-sm px-3 py-2 text-xs">
      <p className="font-medium text-stone-700 mb-1">{label}</p>
      <p className="text-stone-900">{fmtFull(payload[0]?.value)}</p>
      <p className="text-stone-400">{payload[1]?.value} commandes</p>
    </div>
  );
}

function BarTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-stone-100 shadow-sm px-3 py-2 text-xs">
      <p className="font-medium text-stone-700 mb-1">{label}</p>
      {payload.map((p) => (
        <p key={p.name} style={{ color: p.color }}>{p.name}: {p.value}</p>
      ))}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminOverviewPage() {
  // ── API réelle : stats boutiques ──────────────────────────────────────────
  const { data: tenantStats } = useQuery({
    queryKey: ["admin-tenant-stats"],
    queryFn:  adminTenantApi.getStats,
    staleTime: 2 * 60 * 1000,
  });

  // ── API réelle : boutiques en attente ─────────────────────────────────────
  const { data: pendingTenantsData } = useQuery({
    queryKey: ["admin-tenants-pending"],
    queryFn:  () => adminTenantApi.getAll({ status: "pending", limit: 5 }),
    staleTime: 60 * 1000,
  });

  // ── API réelle : dernières commandes ──────────────────────────────────────
  const { data: recentOrdersData } = useQuery({
    queryKey: ["admin-orders-recent"],
    queryFn:  () => adminOrderApi.getAll({ limit: 5, sort: "newest" }),
    staleTime: 60 * 1000,
  });

  // ── API réelle : stats utilisateurs ───────────────────────────────────────
  const { data: userStats } = useQuery({
    queryKey: ["admin-user-stats"],
    queryFn:  adminUserApi.getStats,
    staleTime: 5 * 60 * 1000,
  });

  // ── API réelle : stats commandes ──────────────────────────────────────────
  const { data: orderStats } = useQuery({
    queryKey: ["admin-order-stats"],
    queryFn:  () => adminOrderApi.getStats(),
    staleTime: 2 * 60 * 1000,
  });

  // ── API réelle : nombre de produits actifs (total de la liste filtrée) ─────
  const { data: activeProductsData } = useQuery({
    queryKey: ["admin-products-active-count"],
    queryFn:  () => adminProductApi.getAll({ status: "ACTIVE", limit: 1 }),
    staleTime: 5 * 60 * 1000,
  });

  const pending          = tenantStats?.pending   ?? 0;
  const activeShops      = tenantStats?.active    ?? 0;
  const suspendedShops   = tenantStats?.suspended ?? 0;
  const totalShops       = tenantStats?.total     ?? 0;
  const pendingTenants   = Array.isArray(pendingTenantsData?.data) ? pendingTenantsData.data : Array.isArray(pendingTenantsData) ? pendingTenantsData : [];
  const recentOrders     = Array.isArray(recentOrdersData?.data)  ? recentOrdersData.data  : Array.isArray(recentOrdersData)  ? recentOrdersData  : [];
  const totalUsers       = userStats?.total ?? "—";
  const newUsersChart    = userStats?.new_users_per_month ?? [];
  const totalOrders      = orderStats?.counts?.total ?? "—";
  const totalRevenue     = orderStats?.revenue?.gross != null ? fmt(parseFloat(orderStats.revenue.gross)) : "—";
  const orderStatusChart = orderStats ? [
    { name: "En attente", value: orderStats.counts.pending,   color: "#f59e0b" },
    { name: "Confirmée",  value: orderStats.counts.confirmed, color: "#3b82f6" },
    { name: "Expédiée",   value: orderStats.counts.shipped,   color: "#6366f1" },
    { name: "Livrée",     value: orderStats.counts.delivered, color: "#22c55e" },
    { name: "Annulée",    value: orderStats.counts.cancelled, color: "#ef4444" },
  ].filter((e) => e.value > 0) : [];

  return (
    <div className="space-y-8">

      {/* Title */}
      <div>
        <h1 className="text-lg font-semibold text-stone-900">Vue d'ensemble</h1>
        <p className="text-xs text-stone-400 mt-0.5">Tableau de bord — données du jour</p>
      </div>

      {/* ── KPIs ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard icon={Users}       label="Utilisateurs inscrits"  value={totalUsers}  sub={userStats ? `${userStats.owners ?? 0} vendeurs` : ""} trend={null} />
        <KpiCard icon={Store}       label="Boutiques actives"       value={activeShops} sub={`${pending} en attente`} trend={null} accent={pending > 0 ? "amber" : "green"} />
        <KpiCard icon={ShoppingBag} label="Commandes totales"  value={totalOrders} sub="" trend={null} accent="blue" />
        <KpiCard icon={Wallet}      label="Revenus totaux"    value={totalRevenue} sub="" trend={null} accent="green" />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard icon={Package}     label="Produits actifs"       value={activeProductsData?.total ?? "—"} sub="" />
        <KpiCard icon={AlertCircle} label="Boutiques suspendues"  value={suspendedShops} accent={suspendedShops > 0 ? "red" : "stone"} />
        <KpiCard icon={CheckCircle} label="Commandes livrées"     value={orderStats?.counts?.delivered ?? "—"} />
        <KpiCard icon={TrendingUp}  label="Total boutiques"       value={totalShops} />
      </div>

      {/* ── Charts row 1 ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Revenus 7 jours — Area */}
        <div className="lg:col-span-2 bg-white border border-stone-100 p-5">
          <p className="text-sm font-medium text-stone-900 mb-1">Revenus — 7 derniers jours</p>
          <p className="text-xs text-stone-400 mb-4">Revenus quotidiens en CAD</p>
          <ResponsiveContainer width="100%" height={220}>
            <ComposedChart data={[]} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor="#1c1917" stopOpacity={0.12} />
                  <stop offset="95%" stopColor="#1c1917" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f0ef" vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 10, fill: "#a8a29e" }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} tick={{ fontSize: 10, fill: "#a8a29e" }} axisLine={false} tickLine={false} width={34} />
              <Tooltip content={<RevenueTooltip />} />
              <Area type="monotone" dataKey="revenue" stroke="#1c1917" strokeWidth={1.5} fill="url(#revGrad)" dot={false} activeDot={{ r: 3, fill: "#1c1917" }} />
              <Bar dataKey="orders" fill="#e7e5e4" radius={[2,2,0,0]} barSize={6} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* Commandes par statut — Pie */}
        <div className="bg-white border border-stone-100 p-5">
          <p className="text-sm font-medium text-stone-900 mb-1">Commandes par statut</p>
          <p className="text-xs text-stone-400 mb-4">Distribution totale</p>
          <ResponsiveContainer width="100%" height={180}>
            <PieChart>
              <Pie data={orderStatusChart} cx="50%" cy="50%" innerRadius={50} outerRadius={75} paddingAngle={2} dataKey="value">
                {orderStatusChart.map((e, i) => <Cell key={i} fill={e.color} />)}
              </Pie>
              <Tooltip formatter={(v, n) => [v.toLocaleString("fr-CA"), n]} contentStyle={{ fontSize: 11, border: "1px solid #e7e5e4", borderRadius: 0 }} />
            </PieChart>
          </ResponsiveContainer>
          <div className="mt-2 space-y-1.5">
            {orderStatusChart.map((e) => (
              <div key={e.name} className="flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ background: e.color }} />
                  <span className="text-stone-600">{e.name}</span>
                </div>
                <span className="text-stone-900 font-medium">{e.value.toLocaleString("fr-CA")}</span>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* ── Charts row 2 ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Nouveaux utilisateurs 6 mois — Bar */}
        <div className="bg-white border border-stone-100 p-5">
          <p className="text-sm font-medium text-stone-900 mb-1">Nouveaux utilisateurs</p>
          <p className="text-xs text-stone-400 mb-4">6 derniers mois — clients vs vendeurs</p>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={newUsersChart} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barGap={3}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f0ef" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 10, fill: "#a8a29e" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: "#a8a29e" }} axisLine={false} tickLine={false} width={24} />
              <Tooltip content={<BarTooltip />} />
              <Legend iconSize={8} wrapperStyle={{ fontSize: 10, color: "#78716c", paddingTop: 8 }} />
              <Bar dataKey="customers" name="Clients"  fill="#1c1917" radius={[2,2,0,0]} barSize={12} />
              <Bar dataKey="owners"    name="Vendeurs" fill="#d6d3d1" radius={[2,2,0,0]} barSize={12} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Revenus par catégorie — Bar horizontal */}
        <div className="bg-white border border-stone-100 p-5">
          <p className="text-sm font-medium text-stone-900 mb-1">Revenus par catégorie</p>
          <p className="text-xs text-stone-400 mb-4">Mois en cours — en CAD</p>
          <div className="space-y-3">
            {[].map((c) => {
              const pct = 0;
              return (
                <div key={c.cat}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-stone-600">{c.cat}</span>
                    <span className="text-stone-900 font-medium">{fmt(c.revenue)}</span>
                  </div>
                  <div className="h-1.5 bg-stone-100 w-full">
                    <div className="h-full bg-stone-900 transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </div>

      {/* ── Tables row ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Dernières commandes */}
        <div className="bg-white border border-stone-100">
          <div className="flex items-center justify-between px-5 py-4 border-b border-stone-100">
            <span className="text-sm font-medium text-stone-900">Dernières commandes</span>
            <Link to={ROUTES.ADMIN_ORDERS} className="text-xs text-stone-400 hover:text-stone-900 transition-colors flex items-center gap-0.5">
              Voir tout <ChevronRight size={12} />
            </Link>
          </div>
          <div className="divide-y divide-stone-50">
            {recentOrders.map((o) => (
              <Link key={o.id} to={ROUTES.ADMIN_ORDER_DETAIL(o.id)}
                className="flex items-center gap-3 px-5 py-3.5 hover:bg-stone-50 transition-colors">
                <span className="text-xs font-mono text-stone-400 shrink-0">#{o.id}</span>
                <span className="flex-1 text-xs text-stone-700 truncate">{o.tenant ?? o.tenant_name ?? `Boutique #${o.tenant_id}`}</span>
                <span className="text-xs font-medium text-stone-900 shrink-0">{fmtFull(o.amount ?? o.total ?? 0)}</span>
                <span className={cn("text-[10px] font-medium px-2 py-0.5 shrink-0", STATUS_STYLE[o.status])}>{STATUS_LABEL[o.status] ?? o.status}</span>
                <span className="text-[10px] text-stone-400 shrink-0">{relDate(o.date ?? o.created_at)}</span>
              </Link>
            ))}
          </div>
        </div>

        {/* Boutiques en attente */}
        <div className="bg-white border border-stone-100">
          <div className="flex items-center justify-between px-5 py-4 border-b border-stone-100">
            <span className="text-sm font-medium text-stone-900">
              Boutiques en attente
              {pending > 0 && (
                <span className="ml-2 inline-flex items-center justify-center min-w-[18px] h-[18px] bg-red-500 text-white text-[9px] font-bold rounded-full px-1">
                  {pending}
                </span>
              )}
            </span>
            <Link to={ROUTES.ADMIN_TENANTS} className="text-xs text-stone-400 hover:text-stone-900 transition-colors flex items-center gap-0.5">
              Voir tout <ChevronRight size={12} />
            </Link>
          </div>
          {pendingTenants.length === 0 ? (
            <div className="flex items-center justify-center h-32 text-sm text-stone-400">
              Aucune boutique en attente
            </div>
          ) : (
            <div className="divide-y divide-stone-50">
              {pendingTenants.map((t) => (
                <Link key={t.id} to={ROUTES.ADMIN_TENANT_DETAIL(t.id)}
                  className="flex items-center gap-4 px-5 py-3.5 hover:bg-stone-50 transition-colors">
                  <div className="w-7 h-7 bg-amber-100 flex items-center justify-center shrink-0">
                    <Store size={13} strokeWidth={1.5} className="text-amber-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-stone-900 truncate">{t.name}</p>
                    <p className="text-[10px] text-stone-400 truncate">{t.owner ?? t.owner_name ?? "—"}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[10px] bg-amber-50 text-amber-700 px-2 py-0.5 font-medium">En attente</span>
                    <p className="text-[10px] text-stone-400 mt-0.5">{relDate(t.created_at)}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
