<<<<<<< HEAD
import { Bell, CheckCheck, Store, RefreshCw, ShieldAlert, AlertTriangle, Info } from "lucide-react";
import { useAdminNotificationStore } from "../../../store/adminNotificationStore";
import { useNavigate } from "react-router-dom";
import { cn } from "../../../utils/cn";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(iso) {
  return new Date(iso).toLocaleDateString("fr-CA", {
    day: "2-digit", month: "long", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

const TYPE_ICON = {
  tenant_pending: Store,
  refund_pending: RefreshCw,
  owner_promoted: ShieldAlert,
  payment_failed: AlertTriangle,
};

const TYPE_COLOR = {
  tenant_pending: "text-amber-500 bg-amber-50",
  refund_pending: "text-blue-500 bg-blue-50",
  owner_promoted: "text-indigo-500 bg-indigo-50",
  payment_failed: "text-red-500 bg-red-50",
};

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminNotificationsPage() {
  const navigate = useNavigate();
  const { notifications, unreadCount, markAsRead, markAllAsRead } =
    useAdminNotificationStore();

  const count = unreadCount();
  const unread = notifications.filter((n) => !n.read);
  const read   = notifications.filter((n) => n.read);

  const handleClick = (n) => {
    markAsRead(n.id);
    if (n.link) navigate(n.link);
  };

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-lg font-semibold text-stone-900">Notifications</h1>
          <p className="text-xs text-stone-400 mt-0.5">
            {count > 0 ? `${count} non lue${count > 1 ? "s" : ""}` : "Tout est à jour"}
          </p>
        </div>
        {count > 0 && (
          <button
            onClick={markAllAsRead}
            className="flex items-center gap-1.5 border border-stone-200 text-stone-600 text-xs px-4 py-2 hover:bg-stone-50 transition-colors"
          >
            <CheckCheck size={13} strokeWidth={1.5} />
            Tout marquer comme lu
          </button>
        )}
      </div>

      {notifications.length === 0 && (
        <div className="bg-white border border-stone-100 flex flex-col items-center justify-center py-20 gap-3">
          <Bell size={32} strokeWidth={1} className="text-stone-200" />
          <p className="text-sm text-stone-400">Aucune notification</p>
        </div>
      )}

      {/* Non lues */}
      {unread.length > 0 && (
        <div className="bg-white border border-stone-100">
          <div className="px-5 py-3 border-b border-stone-100 flex items-center gap-2">
            <span className="text-xs font-medium text-stone-900">Non lues</span>
            <span className="min-w-[18px] h-[18px] bg-red-500 text-white text-[9px] font-bold flex items-center justify-center rounded-full px-1">
              {count > 99 ? "99+" : count}
            </span>
          </div>
          <div className="divide-y divide-stone-50">
            {unread.map((n) => (
              <NotifRow key={n.id} n={n} onClick={() => handleClick(n)} />
            ))}
          </div>
        </div>
      )}

      {/* Lues */}
      {read.length > 0 && (
        <div className="bg-white border border-stone-100">
          <div className="px-5 py-3 border-b border-stone-100">
            <span className="text-xs font-medium text-stone-500">Lues</span>
          </div>
          <div className="divide-y divide-stone-50 opacity-70">
            {read.map((n) => (
              <NotifRow key={n.id} n={n} onClick={() => handleClick(n)} />
            ))}
          </div>
        </div>
      )}

=======
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ShoppingBag, Users, Store, Clock, CheckCircle, AlertCircle } from "lucide-react";
import { adminOrderApi, adminUserApi, adminTenantApi } from "../../../lib/api/admin.api";
import { ROUTES } from "../../../constants/routes";
import { cn } from "../../../utils/cn";

function fmtDate(iso) {
  return new Date(iso).toLocaleString("fr-CA", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

function fmtPrice(n) {
  return new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD" }).format(n ?? 0);
}

const ORDER_STATUS_LABEL = {
  PENDING:   "En attente",
  CONFIRMED: "Confirmée",
  SHIPPED:   "Expédiée",
  DELIVERED: "Livrée",
  CANCELLED: "Annulée",
};
const ORDER_STATUS_STYLE = {
  PENDING:   "bg-amber-50 text-amber-700",
  CONFIRMED: "bg-blue-50 text-blue-700",
  SHIPPED:   "bg-indigo-50 text-indigo-700",
  DELIVERED: "bg-green-50 text-green-700",
  CANCELLED: "bg-red-50 text-red-700",
};
const TENANT_STATUS_LABEL = {
  active:    "Active",
  pending:   "En attente",
  suspended: "Suspendue",
};
const TENANT_STATUS_STYLE = {
  active:    "bg-green-50 text-green-700",
  pending:   "bg-amber-50 text-amber-700",
  suspended: "bg-red-50 text-red-700",
};

// ─── Section wrapper ──────────────────────────────────────────────────────────

function Section({ icon: Icon, title, count, children, emptyText, isLoading }) {
  return (
    <div className="bg-white border border-stone-100">
      <div className="flex items-center justify-between px-6 py-4 border-b border-stone-100">
        <div className="flex items-center gap-2">
          <Icon size={16} strokeWidth={1.5} className="text-stone-500" />
          <h2 className="text-sm font-medium text-stone-900">{title}</h2>
        </div>
        {count !== undefined && (
          <span className="text-xs text-stone-400">{count} au total</span>
        )}
      </div>

      {isLoading ? (
        <div className="divide-y divide-stone-50">
          {[1, 2, 3].map((k) => (
            <div key={k} className="px-6 py-4 animate-pulse flex gap-4">
              <div className="h-3 bg-stone-100 w-1/4 rounded" />
              <div className="h-3 bg-stone-100 w-1/3 rounded" />
              <div className="h-3 bg-stone-100 w-1/5 rounded ml-auto" />
            </div>
          ))}
        </div>
      ) : !children ? (
        <div className="flex items-center justify-center py-10 text-xs text-stone-400">
          {emptyText}
        </div>
      ) : children}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminNotificationsPage() {
  const { data: pendingOrders, isLoading: loadingOrders } = useQuery({
    queryKey: ["admin-notifications-orders"],
    queryFn: () => adminOrderApi.getAll({ status: "PENDING", limit: 10 }),
    staleTime: 30_000,
  });

  const { data: usersData, isLoading: loadingUsers } = useQuery({
    queryKey: ["admin-notifications-users"],
    queryFn: () => adminUserApi.getAll({ limit: 10, offset: 0 }),
    staleTime: 30_000,
  });

  const { data: tenantsData, isLoading: loadingTenants } = useQuery({
    queryKey: ["admin-notifications-tenants"],
    queryFn: () => adminTenantApi.getAll({ limit: 10 }),
    staleTime: 30_000,
  });

  const pendingOrdersList = pendingOrders?.data ?? pendingOrders ?? [];
  const recentUsers       = usersData?.data ?? usersData ?? [];
  const pendingTenants    = (tenantsData?.data ?? tenantsData ?? []).filter(
    (t) => t.status === "pending"
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-light text-stone-900 tracking-wide">Activité récente</h1>
        <p className="text-xs text-stone-400 mt-1">Commandes en attente, nouveaux utilisateurs, boutiques à valider.</p>
      </div>

      {/* ── Commandes en attente ──────────────────────────────────────────── */}
      <Section
        icon={ShoppingBag}
        title="Commandes en attente"
        count={pendingOrders?.total}
        isLoading={loadingOrders}
        emptyText="Aucune commande en attente"
      >
        {pendingOrdersList.length > 0 && (
          <div className="divide-y divide-stone-50">
            {pendingOrdersList.map((order) => (
              <div key={order.id} className="flex items-center justify-between px-6 py-3 hover:bg-stone-50 transition-colors">
                <div className="flex items-center gap-3 min-w-0">
                  <Clock size={13} strokeWidth={1.5} className="text-amber-500 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-mono text-stone-700">
                      #{String(order.id).slice(-8).toUpperCase()}
                    </p>
                    <p className="text-[10px] text-stone-400">{fmtDate(order.created_at)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="text-xs font-medium text-stone-900">{fmtPrice(order.total)}</span>
                  <span className={cn("text-[10px] px-2 py-0.5 font-medium", ORDER_STATUS_STYLE[order.status])}>
                    {ORDER_STATUS_LABEL[order.status] ?? order.status}
                  </span>
                  <Link
                    to={ROUTES.ADMIN_ORDER_DETAIL(order.id)}
                    className="text-[10px] text-stone-400 hover:text-stone-900 transition-colors underline underline-offset-2"
                  >
                    Voir
                  </Link>
                </div>
              </div>
            ))}
            {(pendingOrders?.total ?? 0) > pendingOrdersList.length && (
              <div className="px-6 py-3 text-center">
                <Link
                  to={ROUTES.ADMIN_ORDERS}
                  className="text-xs text-stone-400 hover:text-stone-900 transition-colors underline underline-offset-2"
                >
                  Voir toutes les commandes →
                </Link>
              </div>
            )}
          </div>
        )}
      </Section>

      {/* ── Boutiques en attente ──────────────────────────────────────────── */}
      <Section
        icon={Store}
        title="Boutiques en attente de validation"
        count={pendingTenants.length || undefined}
        isLoading={loadingTenants}
        emptyText="Aucune boutique en attente"
      >
        {pendingTenants.length > 0 && (
          <div className="divide-y divide-stone-50">
            {pendingTenants.map((tenant) => (
              <div key={tenant.id} className="flex items-center justify-between px-6 py-3 hover:bg-stone-50 transition-colors">
                <div className="flex items-center gap-3 min-w-0">
                  <AlertCircle size={13} strokeWidth={1.5} className="text-amber-500 shrink-0" />
                  <div>
                    <p className="text-xs font-medium text-stone-800">{tenant.name}</p>
                    <p className="text-[10px] text-stone-400">{fmtDate(tenant.created_at)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className={cn("text-[10px] px-2 py-0.5 font-medium", TENANT_STATUS_STYLE[tenant.status])}>
                    {TENANT_STATUS_LABEL[tenant.status] ?? tenant.status}
                  </span>
                  <Link
                    to={ROUTES.ADMIN_TENANT_DETAIL(tenant.id)}
                    className="text-[10px] text-stone-400 hover:text-stone-900 transition-colors underline underline-offset-2"
                  >
                    Voir
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* ── Nouveaux utilisateurs ─────────────────────────────────────────── */}
      <Section
        icon={Users}
        title="Utilisateurs récents"
        count={usersData?.total}
        isLoading={loadingUsers}
        emptyText="Aucun utilisateur"
      >
        {recentUsers.length > 0 && (
          <div className="divide-y divide-stone-50">
            {recentUsers.map((user) => (
              <div key={user.id} className="flex items-center justify-between px-6 py-3 hover:bg-stone-50 transition-colors">
                <div className="flex items-center gap-3 min-w-0">
                  <CheckCircle size={13} strokeWidth={1.5} className="text-stone-300 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs text-stone-800 truncate">
                      {user.first_name || user.last_name
                        ? `${user.first_name ?? ""} ${user.last_name ?? ""}`.trim()
                        : user.email}
                    </p>
                    <p className="text-[10px] text-stone-400 truncate">{user.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="text-[10px] px-2 py-0.5 font-medium bg-stone-100 text-stone-600">
                    {user.role}
                  </span>
                  <p className="text-[10px] text-stone-400">{fmtDate(user.created_at)}</p>
                  <Link
                    to={ROUTES.ADMIN_USER_DETAIL(user.id)}
                    className="text-[10px] text-stone-400 hover:text-stone-900 transition-colors underline underline-offset-2"
                  >
                    Voir
                  </Link>
                </div>
              </div>
            ))}
            {(usersData?.total ?? 0) > recentUsers.length && (
              <div className="px-6 py-3 text-center">
                <Link
                  to={ROUTES.ADMIN_USERS}
                  className="text-xs text-stone-400 hover:text-stone-900 transition-colors underline underline-offset-2"
                >
                  Voir tous les utilisateurs →
                </Link>
              </div>
            )}
          </div>
        )}
      </Section>
>>>>>>> 2724f4ec (order cart)
    </div>
  );
}

// ─── Row ──────────────────────────────────────────────────────────────────────

function NotifRow({ n, onClick }) {
  const Icon = TYPE_ICON[n.type] ?? Info;
  const colorCls = TYPE_COLOR[n.type] ?? "text-stone-500 bg-stone-100";

  return (
    <button
      onClick={onClick}
      className={cn(
        "flex items-start gap-4 w-full px-5 py-4 text-left hover:bg-stone-50 transition-colors",
        !n.read && "bg-red-50/10"
      )}
    >
      <div className={cn("w-8 h-8 flex items-center justify-center shrink-0", colorCls)}>
        <Icon size={14} strokeWidth={1.5} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-3">
          <p className={cn("text-xs font-medium", n.read ? "text-stone-500" : "text-stone-900")}>
            {n.title}
          </p>
          <span className="text-[10px] text-stone-400 shrink-0 mt-0.5">
            {fmtDate(n.date)}
          </span>
        </div>
        <p className={cn("text-[11px] mt-0.5 leading-relaxed", n.read ? "text-stone-400" : "text-stone-600")}>
          {n.desc}
        </p>
      </div>
      {!n.read && (
        <span className="w-2 h-2 rounded-full bg-red-500 shrink-0 mt-1.5" />
      )}
    </button>
  );
}
