import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useNavigate, useLocation, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { useNotificationStore } from "../../../store/notificationStore";
import {
  LayoutDashboard,
  Package,
  ShoppingBag,
  Wallet,
  Bell,
  Settings,
  LogOut,
  ChevronRight,
  AlertTriangle,
  XCircle,
  User,
  Menu,
  ArrowLeft,
} from "lucide-react";
import { tenantApi } from "../../../lib/api/tenant.api";
import { authApi } from "../../../lib/api/auth.api";
import { useAuthStore } from "../../../store/authStore";
import { ROUTES } from "../../../constants/routes";
import { cn } from "../../../utils/cn";
import SessionExpiredModal from "../../../components/ui/SessionExpiredModal";
import { useInactivityTimer } from "../../../hooks/useInactivityTimer";

// ─── Nav items ──────────────────────────────────────────────────────────────

const NAV_ITEMS = [
  { label: "Tableau de bord", to: ROUTES.DASHBOARD, icon: LayoutDashboard, end: true },
  { label: "Catalogue",       to: ROUTES.DASHBOARD_PRODUCTS, icon: Package },
  { label: "Commandes",       to: ROUTES.DASHBOARD_ORDERS, icon: ShoppingBag },
  { label: "Finances",        to: ROUTES.DASHBOARD_FINANCES, icon: Wallet },
  { label: "Notifications",   to: ROUTES.DASHBOARD_NOTIFICATIONS, icon: Bell },
  { label: "Paramètres",      to: ROUTES.DASHBOARD_SETTINGS, icon: Settings },
  { label: "Profil",          to: ROUTES.DASHBOARD_PROFILE, icon: User },
];

// ─── Breadcrumb labels ───────────────────────────────────────────────────────

const CRUMB_MAP = {
  dashboard:     "Tableau de bord",
  catalog:       "Catalogue",
  products:      "Produits",
  new:           "Nouveau produit",
  edit:          "Modifier",
  orders:        "Commandes",
  finances:      "Finances",
  refunds:       "Remboursements",
  notifications: "Notifications",
  settings:      "Paramètres",
  profile:       "Profil",
};

// ─── Tenant status pill ──────────────────────────────────────────────────────

function TenantStatusPill({ status }) {
  const config = {
    active:    { label: "Actif",       cls: "bg-green-100 text-green-700" },
    pending:   { label: "En attente",  cls: "bg-amber-100 text-amber-700" },
    suspended: { label: "Suspendu",    cls: "bg-red-100 text-red-700" },
  }[status] ?? { label: status ?? "—", cls: "bg-stone-100 text-stone-500" };

  return (
    <span className={cn("text-[10px] px-2 py-0.5 font-medium tracking-wide uppercase", config.cls)}>
      {config.label}
    </span>
  );
}

// ─── Status banner ───────────────────────────────────────────────────────────

function StatusBanner({ status }) {
  if (!status || status === "active") return null;

  const isPending = status === "pending";
  const Icon = isPending ? AlertTriangle : XCircle;

  return (
    <div
      className={cn(
        "border-b px-6 py-3 flex items-start gap-3 shrink-0",
        isPending
          ? "bg-amber-50 border-amber-300 text-amber-900"
          : "bg-red-50 border-red-300 text-red-900"
      )}
    >
      <Icon
        size={15}
        strokeWidth={1.5}
        className={cn("mt-0.5 shrink-0", isPending ? "text-amber-500" : "text-red-500")}
      />
      <div>
        <p className="text-sm font-medium">
          {isPending
            ? "Votre boutique est en attente de validation"
            : "Votre boutique est suspendue"}
        </p>
        <p className="text-xs mt-0.5 opacity-75">
          {isPending
            ? "Un administrateur doit activer votre compte avant que vos produits soient visibles. Vous pouvez préparer votre catalogue en attendant."
            : "Contactez le support pour obtenir plus d'informations."}
        </p>
      </div>
    </div>
  );
}

// ─── Bell dropdown ───────────────────────────────────────────────────────────

function relativeDate(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const h = Math.floor(diff / 3_600_000);
  if (h < 1) return "À l'instant";
  if (h < 24) return `Il y a ${h}h`;
  return `Il y a ${Math.floor(h / 24)}j`;
}


function BellDropdown() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotificationStore();
  const count = unreadCount();
  const preview = notifications.slice(0, 5);

  useEffect(() => {
    const onMouse = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onMouse);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onMouse);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const handleClick = (notif) => {
    markAsRead(notif.id);
    setOpen(false);
    if (notif.link) navigate(notif.link);
  };

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label="Notifications"
        aria-haspopup="true"
        aria-expanded={open}
        className="relative p-2 text-stone-400 hover:text-stone-900 transition-colors"
      >
        <Bell size={18} strokeWidth={1.5} />
        {count > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 bg-red-500 text-white text-[9px] font-bold flex items-center justify-center rounded-full leading-none px-0.5">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 bg-white border border-stone-100 shadow-lg z-50">
          {/* Header dropdown */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-stone-100">
            <span className="text-xs font-medium text-stone-900">Notifications</span>
            {count > 0 && (
              <button
                onClick={() => { markAllAsRead(); }}
                className="text-[10px] text-stone-400 hover:text-stone-900 transition-colors px-2 py-1.5"
              >
                Tout marquer comme lu
              </button>
            )}
          </div>

          {/* Liste */}
          <div className="flex flex-col divide-y divide-stone-50">
            {preview.map((n) => (
              <button
                key={n.id}
                onClick={() => handleClick(n)}
                className={cn(
                  "flex items-start gap-3 px-4 py-3.5 text-left hover:bg-stone-50 transition-colors w-full",
                  !n.read && "bg-blue-50/30"
                )}
              >
                <span className={cn(
                  "w-1.5 h-1.5 rounded-full mt-1.5 shrink-0",
                  n.read ? "bg-stone-300" : "bg-blue-500"
                )} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className={cn("text-xs font-medium truncate", n.read ? "text-stone-500" : "text-stone-900")}>
                      {n.title}
                    </span>
                    <span className="text-[10px] text-stone-400 shrink-0">{relativeDate(n.date)}</span>
                  </div>
                  <p className={cn("text-[11px] mt-0.5 line-clamp-2 leading-relaxed", n.read ? "text-stone-400" : "text-stone-600")}>
                    {n.desc}
                  </p>
                </div>
              </button>
            ))}
          </div>

          {/* Footer */}
          <div className="border-t border-stone-100 px-4 py-2.5">
            <button
              onClick={() => { setOpen(false); navigate(ROUTES.DASHBOARD_NOTIFICATIONS); }}
              className="text-xs text-stone-500 hover:text-stone-900 transition-colors w-full text-center"
            >
              Voir toutes les notifications
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Layout ──────────────────────────────────────────────────────────────────

export default function DashboardLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuthStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Rehydrate user from token on page reload
  useEffect(() => {
    const { token: t, user: u, setUser: su } = useAuthStore.getState();
    if (t && !u) {
      authApi.me().then(su).catch(() => {});
    }
  }, []);

  // Déconnexion après 20 min d'inactivité
  useInactivityTimer(20);

  const { data: tenant } = useQuery({
    queryKey: ["my-tenant"],
    queryFn: tenantApi.getMyTenant,
    staleTime: 5 * 60 * 1000,
  });

  // Persiste tenantId en mémoire/localStorage dès qu'on le reçoit
  useEffect(() => {
    if (tenant?.id) {
      useAuthStore.getState().setTenantId(tenant.id);
    }
  }, [tenant?.id]);

  const handleLogout = () => {
    logout();
    navigate(ROUTES.LOGIN);
  };

  // Fermer la sidebar mobile quand on change de route
  useEffect(() => { setSidebarOpen(false); }, [location.pathname]);

  // Scroll to top de la zone de contenu à chaque changement de page
  const mainRef = useRef(null);
  useEffect(() => { mainRef.current?.scrollTo(0, 0); }, [location.pathname]);

  // Breadcrumb cliquable — construit des chemins cumulatifs depuis les segments de l'URL
  const rawSegs = location.pathname.split("/").filter(Boolean);
  const crumbs = [];
  for (let i = 1; i < rawSegs.length; i++) {
    const seg = rawSegs[i];
    if (/^[0-9a-f-]{8,}$/i.test(seg) || /^\d+$/.test(seg)) continue; // skip UUIDs/IDs
    const label = CRUMB_MAP[seg] ?? seg;
    const path = "/" + rawSegs.slice(0, i + 1).join("/");
    crumbs.push({ label, path });
  }

  const initials = [user?.first_name?.[0], user?.last_name?.[0]]
    .filter(Boolean)
    .join("")
    .toUpperCase() || "?";

  return (
    <div className="flex h-screen overflow-hidden bg-stone-50">
      <SessionExpiredModal />
      <Toaster position="top-right" richColors closeButton />

      {/* ── Overlay mobile ──────────────────────────────────────────────── */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* ── Sidebar ─────────────────────────────────────────────────────── */}
      <aside className={cn(
        "fixed lg:static inset-y-0 left-0 z-50 w-60 bg-white border-r border-stone-100 flex flex-col h-full shrink-0 transition-transform duration-200",
        sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
      )}>

        {/* Logo + retour site */}
        <div className="h-14 flex items-center justify-between px-5 border-b border-stone-100 shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold tracking-[0.15em] uppercase text-stone-900">
              MultiShop
            </span>
            <span className="text-[10px] text-stone-400 tracking-widest uppercase">
              seller
            </span>
          </div>
          <Link
            to={ROUTES.HOME}
            className="flex items-center gap-1 text-[10px] text-stone-400 hover:text-stone-700 transition-colors"
            title="Retour au site"
          >
            <ArrowLeft size={11} strokeWidth={1.5} />
            Site
          </Link>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 flex flex-col gap-0.5 overflow-y-auto">
          {NAV_ITEMS.map(({ label, to, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 px-3 py-2.5 text-sm transition-colors",
                  isActive
                    ? "bg-stone-900 text-white"
                    : "text-stone-500 hover:text-stone-900 hover:bg-stone-50"
                )
              }
            >
              <Icon size={15} strokeWidth={1.5} />
              {label}
            </NavLink>
          ))}
        </nav>

        {/* Footer sidebar */}
        <div className="border-t border-stone-100 px-4 py-4 flex flex-col gap-3 shrink-0">
          {/* Tenant info */}
          {tenant && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-stone-500 truncate">{tenant.name}</span>
              <TenantStatusPill status={tenant.status} />
            </div>
          )}

          {/* Avatar + logout */}
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 bg-stone-900 flex items-center justify-center text-xs text-white font-medium shrink-0">
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs text-stone-900 font-medium truncate">
                {user?.first_name} {user?.last_name}
              </p>
              <p className="text-[10px] text-stone-400 truncate">{user?.email}</p>
            </div>
            <button
              onClick={handleLogout}
              className="text-stone-400 hover:text-stone-900 transition-colors shrink-0"
              title="Se déconnecter"
            >
              <LogOut size={14} strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </aside>

      {/* ── Main column ─────────────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">

        {/* Header */}
        <header className="h-14 bg-white border-b border-stone-100 flex items-center px-4 lg:px-6 gap-4 shrink-0">
          {/* Hamburger mobile */}
          <button
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden text-stone-400 hover:text-stone-900 transition-colors shrink-0"
            aria-label="Ouvrir le menu"
          >
            <Menu size={20} strokeWidth={1.5} />
          </button>
          {/* Breadcrumb cliquable */}
          <div className="flex items-center gap-1.5 flex-1 min-w-0 overflow-hidden">
            <Link to={ROUTES.DASHBOARD} className="text-xs text-stone-400 hover:text-stone-700 transition-colors shrink-0">
              Dashboard
            </Link>
            {crumbs.map((crumb, i) => (
              <span key={i} className="flex items-center gap-1.5 min-w-0">
                <ChevronRight size={11} className="text-stone-300 shrink-0" />
                {i === crumbs.length - 1 ? (
                  <span className="text-xs text-stone-900 font-medium truncate">{crumb.label}</span>
                ) : (
                  <Link
                    to={crumb.path}
                    className="text-xs text-stone-400 hover:text-stone-700 transition-colors truncate"
                  >
                    {crumb.label}
                  </Link>
                )}
              </span>
            ))}
          </div>

          {/* Bell */}
          <BellDropdown />
        </header>

        {/* Status banner */}
        <StatusBanner status={tenant?.status} />

        {/* Page content */}
        <main ref={mainRef} className="flex-1 overflow-y-auto">
          <div className="max-w-[1200px] mx-auto px-6 py-8">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
