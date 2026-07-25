import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ShoppingBag, Users, FileText, Clock, CheckCircle, AlertCircle } from "lucide-react";
import { adminOrderApi, adminUserApi, adminApplicationApi } from "../../../lib/api/admin.api";
import { ROUTES } from "../../../constants/routes";
import { cn } from "../../../utils/cn";

function fmtDate(iso) {
  return new Date(iso).toLocaleString("fr-CA", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

function fmtPrice(n) {
  return new Intl.NumberFormat("fr-CA", { style: "currency", currency: "USD" }).format(n ?? 0);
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
const APPLICATION_STATUS_STYLE = {
  pending:  "bg-amber-50 text-amber-700",
  approved: "bg-green-50 text-green-700",
  rejected: "bg-red-50 text-red-700",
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

  const { data: applicationsData, isLoading: loadingApplications } = useQuery({
    queryKey: ["admin-notifications-applications"],
    queryFn: () => adminApplicationApi.getAll({ status: "pending", limit: 10 }),
    staleTime: 30_000,
  });

  const pendingOrdersList = Array.isArray(pendingOrders?.data) ? pendingOrders.data : Array.isArray(pendingOrders) ? pendingOrders : [];
  const recentUsers       = Array.isArray(usersData?.data)    ? usersData.data    : Array.isArray(usersData)    ? usersData    : [];
  const pendingApps       = Array.isArray(applicationsData?.data) ? applicationsData.data : [];

  const totalPending = (!loadingOrders && !loadingApplications)
    ? pendingOrdersList.length + pendingApps.length
    : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-light text-stone-900 tracking-wide">Activité récente</h1>
        <p className="text-xs text-stone-400 mt-1">
          Commandes en attente, nouveaux utilisateurs, boutiques à valider.
        </p>
      </div>

      {totalPending > 0 && (
        <div className="flex items-center gap-3 px-4 py-3 bg-amber-50 border border-amber-200">
          <AlertCircle size={15} strokeWidth={1.5} className="text-amber-500 shrink-0" />
          <p className="text-sm text-amber-900">
            <span className="font-semibold">{totalPending} action{totalPending > 1 ? "s" : ""}</span>
            {" "}en attente de traitement
          </p>
        </div>
      )}

      {/* ── Commandes en attente ── */}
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
              <div
                key={order.id}
                className="flex items-center justify-between px-6 py-3 hover:bg-stone-50 transition-colors"
              >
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
                    className="text-xs text-stone-500 border border-stone-200 px-2.5 py-1 hover:bg-stone-900 hover:text-white hover:border-stone-900 transition-colors"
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

      {/* ── Demandes en attente ── */}
      <Section
        icon={FileText}
        title="Demandes boutiques en attente"
        count={applicationsData?.total || undefined}
        isLoading={loadingApplications}
        emptyText="Aucune demande en attente"
      >
        {pendingApps.length > 0 && (
          <div className="divide-y divide-stone-50">
            {pendingApps.map((app) => (
              <div
                key={app.id}
                className="flex items-center justify-between px-6 py-3 hover:bg-stone-50 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <AlertCircle size={13} strokeWidth={1.5} className="text-amber-500 shrink-0" />
                  <div>
                    <p className="text-xs font-medium text-stone-800">{app.shop_name}</p>
                    <p className="text-[10px] text-stone-400">{fmtDate(app.created_at)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className={cn("text-[10px] px-2 py-0.5 font-medium", APPLICATION_STATUS_STYLE[app.status])}>
                    En attente
                  </span>
                  <Link
                    to={ROUTES.ADMIN_APPLICATION_DETAIL(app.id)}
                    className="text-xs text-stone-500 border border-stone-200 px-2.5 py-1 hover:bg-stone-900 hover:text-white hover:border-stone-900 transition-colors"
                  >
                    Voir
                  </Link>
                </div>
              </div>
            ))}
            {(applicationsData?.total ?? 0) > pendingApps.length && (
              <div className="px-6 py-3 text-center">
                <Link
                  to={ROUTES.ADMIN_APPLICATIONS}
                  className="text-xs text-stone-400 hover:text-stone-900 transition-colors underline underline-offset-2"
                >
                  Voir toutes les demandes →
                </Link>
              </div>
            )}
          </div>
        )}
      </Section>

      {/* ── Nouveaux utilisateurs ── */}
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
              <div
                key={user.id}
                className="flex items-center justify-between px-6 py-3 hover:bg-stone-50 transition-colors"
              >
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
                    className="text-xs text-stone-500 border border-stone-200 px-2.5 py-1 hover:bg-stone-900 hover:text-white hover:border-stone-900 transition-colors"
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
    </div>
  );
}
