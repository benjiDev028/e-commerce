import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import {
  Users, Store, Package, ShoppingBag, Wallet,
  TrendingUp, TrendingDown, CheckCircle, AlertCircle, ChevronRight,
} from "lucide-react";
import { adminTenantApi, adminOrderApi } from "../../../lib/api/admin.api";
import { ROUTES } from "../../../constants/routes";
import { cn } from "../../../utils/cn";

// ─── Mock data ────────────────────────────────────────────────────────────────

const MOCK_STATS = {
  users:         { total: 248, new_this_week: 14, growth: 12.4 },
  tenants:       { total: 42,  pending: 3, active: 37, suspended: 2 },
  products:      { total: 1_340, active: 1_198, inactive: 142 },
  orders:        { total: 2_870, today: 34, pending: 89 },
  revenue_month: 87_430.50,
  revenue_prev:  74_210.00,
};

// Revenus des 7 derniers jours
const REVENUE_7D = [
  { day: "12 avr", revenue: 10_240, orders: 18 },
  { day: "13 avr", revenue: 12_870, orders: 24 },
  { day: "14 avr", revenue:  9_540, orders: 19 },
  { day: "15 avr", revenue: 15_320, orders: 31 },
  { day: "16 avr", revenue: 11_980, orders: 22 },
  { day: "17 avr", revenue: 14_650, orders: 28 },
  { day: "18 avr", revenue:  8_430, orders: 16 },
];

// Nouveaux utilisateurs des 6 derniers mois
const USERS_6M = [
  { month: "Nov", customers: 18, owners: 2 },
  { month: "Déc", customers: 22, owners: 1 },
  { month: "Jan", customers: 31, owners: 3 },
  { month: "Fév", customers: 27, owners: 2 },
  { month: "Mar", customers: 42, owners: 5 },
  { month: "Avr", customers: 38, owners: 4 },
];

// Commandes par statut (pie)
const ORDERS_STATUS = [
  { name: "Livrées",    value: 1_940, color: "#22c55e" },
  { name: "En attente", value:   340, color: "#f59e0b" },
  { name: "Expédiées",  value:   280, color: "#6366f1" },
  { name: "Confirmées", value:   220, color: "#3b82f6" },
  { name: "Annulées",   value:    90, color: "#ef4444" },
];

// Revenus par catégorie
const REVENUE_BY_CAT = [
  { cat: "Mode",       revenue: 28_400 },
  { cat: "Électro",    revenue: 19_800 },
  { cat: "Épicerie",   revenue: 15_300 },
  { cat: "Beauté",     revenue: 12_100 },
  { cat: "Livres",     revenue:  7_600 },
  { cat: "Autre",      revenue:  4_230 },
];

const MOCK_RECENT_ORDERS = [
  { id: "7F3A91BC", tenant: "Atelier du Nord",   amount: 187.50, status: "PENDING",   date: "2026-04-18T09:14:00Z" },
  { id: "2C8E04DF", tenant: "BioMarché Québec",  amount:  64.00, status: "DELIVERED", date: "2026-04-18T08:50:00Z" },
  { id: "9A0E38C1", tenant: "UrbanWear MTL",     amount: 212.00, status: "CONFIRMED", date: "2026-04-18T08:22:00Z" },
  { id: "C4A7B290", tenant: "Épicerie Sauvage",  amount:  38.75, status: "SHIPPED",   date: "2026-04-17T20:11:00Z" },
  { id: "E1F9D53B", tenant: "Librairie Boréale", amount:  89.00, status: "PENDING",   date: "2026-04-17T18:45:00Z" },
];

const MOCK_PENDING_TENANTS = [
  { id: "t1", name: "Atelier du Nord",  owner: "Marie Tremblay", created_at: "2026-04-18T08:00:00Z" },
  { id: "t2", name: "BioMarché Québec", owner: "Luc Bergeron",   created_at: "2026-04-17T10:05:00Z" },
  { id: "t3", name: "Tech Nomade",      owner: "Sophie Leblanc", created_at: "2026-04-16T14:20:00Z" },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

const STATUS_STYLE = { PENDING: "bg-amber-50 text-amber-700", CONFIRMED: "bg-blue-50 text-blue-700", SHIPPED: "bg-indigo-50 text-indigo-700", DELIVERED: "bg-green-50 text-green-700", CANCELLED: "bg-red-50 text-red-700" };
const STATUS_LABEL = { PENDING: "En attente", CONFIRMED: "Confirmée", SHIPPED: "Expédiée", DELIVERED: "Livrée", CANCELLED: "Annulée" };

function fmt(n) { return new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 }).format(n); }
function fmtFull(n) { return new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD" }).format(n); }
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
  const s = MOCK_STATS;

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

  const pending          = tenantStats?.pending    ?? s.tenants.pending;
  const activeShops      = tenantStats?.active     ?? s.tenants.active;
  const suspendedShops   = tenantStats?.suspended  ?? s.tenants.suspended;
  const totalShops       = tenantStats?.total      ?? s.tenants.total;
  const pendingTenants   = Array.isArray(pendingTenantsData?.data) ? pendingTenantsData.data : Array.isArray(pendingTenantsData) ? pendingTenantsData : MOCK_PENDING_TENANTS;
  const recentOrders     = Array.isArray(recentOrdersData?.data)  ? recentOrdersData.data  : Array.isArray(recentOrdersData)  ? recentOrdersData  : MOCK_RECENT_ORDERS;

  const growth = s.revenue_prev > 0
    ? +((s.revenue_month - s.revenue_prev) / s.revenue_prev * 100).toFixed(1)
    : null;

  return (
    <div className="space-y-8">

      {/* Title */}
      <div>
        <h1 className="text-lg font-semibold text-stone-900">Vue d'ensemble</h1>
        <p className="text-xs text-stone-400 mt-0.5">Tableau de bord — données du jour</p>
      </div>

      {/* ── KPIs ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard icon={Users}       label="Utilisateurs inscrits"  value={s.users.total.toLocaleString("fr-CA")}    sub={`+${s.users.new_this_week} cette semaine`} trend={s.users.growth} />
        <KpiCard icon={Store}       label="Boutiques actives"       value={activeShops}                               sub={`${pending} en attente`} trend={null} accent={pending > 0 ? "amber" : "green"} />
        <KpiCard icon={ShoppingBag} label="Commandes aujourd'hui"  value={s.orders.today}                            sub={`${s.orders.pending} en attente`} trend={null} accent="blue" />
        <KpiCard icon={Wallet}      label="Revenus du mois"         value={fmt(s.revenue_month)}                     sub="vs mois précédent" trend={growth} accent="green" />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard icon={Package}     label="Produits actifs"        value={s.products.active.toLocaleString("fr-CA")} sub={`${s.products.inactive} inactifs`} />
        <KpiCard icon={AlertCircle} label="Boutiques suspendues"   value={suspendedShops} accent={suspendedShops > 0 ? "red" : "stone"} />
        <KpiCard icon={CheckCircle} label="Commandes totales"      value={s.orders.total.toLocaleString("fr-CA")} />
        <KpiCard icon={TrendingUp}  label="Total boutiques"        value={totalShops} />
      </div>

      {/* ── Charts row 1 ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Revenus 7 jours — Area */}
        <div className="lg:col-span-2 bg-white border border-stone-100 p-5">
          <p className="text-sm font-medium text-stone-900 mb-1">Revenus — 7 derniers jours</p>
          <p className="text-xs text-stone-400 mb-4">Revenus quotidiens en CAD</p>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={REVENUE_7D} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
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
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Commandes par statut — Pie */}
        <div className="bg-white border border-stone-100 p-5">
          <p className="text-sm font-medium text-stone-900 mb-1">Commandes par statut</p>
          <p className="text-xs text-stone-400 mb-4">Distribution totale</p>
          <ResponsiveContainer width="100%" height={180}>
            <PieChart>
              <Pie data={ORDERS_STATUS} cx="50%" cy="50%" innerRadius={50} outerRadius={75} paddingAngle={2} dataKey="value">
                {ORDERS_STATUS.map((e, i) => <Cell key={i} fill={e.color} />)}
              </Pie>
              <Tooltip formatter={(v, n) => [v.toLocaleString("fr-CA"), n]} contentStyle={{ fontSize: 11, border: "1px solid #e7e5e4", borderRadius: 0 }} />
            </PieChart>
          </ResponsiveContainer>
          <div className="mt-2 space-y-1.5">
            {ORDERS_STATUS.map((e) => (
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
            <BarChart data={USERS_6M} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barGap={3}>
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
            {REVENUE_BY_CAT.map((c) => {
              const pct = Math.round((c.revenue / REVENUE_BY_CAT[0].revenue) * 100);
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
                <span className="flex-1 text-xs text-stone-700 truncate">{o.tenant ?? o.tenant_name ?? "—"}</span>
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
