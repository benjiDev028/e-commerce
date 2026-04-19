import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Toaster } from "sonner";
import {
  LayoutDashboard, Users, Store, Package, ShoppingBag,
  Wallet, Bell, User, LogOut, ChevronRight, Search, X, Menu,
} from "lucide-react";
import { adminTenantApi } from "../../../lib/api/admin.api";
import { useAuthStore } from "../../../store/authStore";
import { useAdminNotificationStore } from "../../../store/adminNotificationStore";
import { ROUTES } from "../../../constants/routes";
import { cn } from "../../../utils/cn";

// ─── Breadcrumb map ───────────────────────────────────────────────────────────

const CRUMB_MAP = {
  admin:         "Admin",
  users:         "Utilisateurs",
  new:           "Nouveau",
  tenants:       "Boutiques",
  catalog:       "Catalogue",
  categories:    "Catégories",
  products:      "Produits",
  orders:        "Commandes",
  finances:      "Finances",
  refunds:       "Remboursements",
  notifications: "Notifications",
  profile:       "Profil",
};

// ─── Bell dropdown ────────────────────────────────────────────────────────────

function relativeDate(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const h = Math.floor(diff / 3_600_000);
  if (h < 1) return "À l'instant";
  if (h < 24) return `Il y a ${h}h`;
  return `Il y a ${Math.floor(h / 24)}j`;
}

function BellDropdown() {
  const navigate  = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const { notifications, unreadCount, markAsRead, markAllAsRead } =
    useAdminNotificationStore();
  const count   = unreadCount();
  const preview = notifications.slice(0, 5);

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleClick = (n) => {
    markAsRead(n.id);
    setOpen(false);
    if (n.link) navigate(n.link);
  };

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        onClick={() => setOpen((v) => !v)}
        className="relative text-stone-400 hover:text-stone-900 transition-colors"
      >
        <Bell size={18} strokeWidth={1.5} />
        {count > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 bg-red-500 text-white text-[9px] font-bold flex items-center justify-center rounded-full px-0.5">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 bg-white border border-stone-100 shadow-lg z-50">
          <div className="flex items-center justify-between px-4 py-3 border-b border-stone-100">
            <span className="text-xs font-medium text-stone-900">Notifications</span>
            {count > 0 && (
              <button
                onClick={markAllAsRead}
                className="text-[10px] text-stone-400 hover:text-stone-900 transition-colors"
              >
                Tout marquer comme lu
              </button>
            )}
          </div>
          <div className="flex flex-col divide-y divide-stone-50">
            {preview.map((n) => (
              <button
                key={n.id}
                onClick={() => handleClick(n)}
                className={cn(
                  "flex items-start gap-3 px-4 py-3.5 text-left hover:bg-stone-50 transition-colors w-full",
                  !n.read && "bg-red-50/20"
                )}
              >
                <span className={cn(
                  "w-1.5 h-1.5 rounded-full mt-1.5 shrink-0",
                  n.read ? "bg-stone-300" : n.priority === "high" ? "bg-red-500" : "bg-blue-400"
                )} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className={cn(
                      "text-xs font-medium truncate",
                      n.read ? "text-stone-500" : "text-stone-900"
                    )}>
                      {n.title}
                    </span>
                    <span className="text-[10px] text-stone-400 shrink-0">
                      {relativeDate(n.date)}
                    </span>
                  </div>
                  <p className={cn(
                    "text-[11px] mt-0.5 line-clamp-2 leading-relaxed",
                    n.read ? "text-stone-400" : "text-stone-600"
                  )}>
                    {n.desc}
                  </p>
                </div>
              </button>
            ))}
          </div>
          <div className="border-t border-stone-100 px-4 py-2.5">
            <button
              onClick={() => { setOpen(false); navigate(ROUTES.ADMIN_NOTIFICATIONS); }}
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

// ─── Sidebar badge ────────────────────────────────────────────────────────────

function NavBadge({ count }) {
  if (!count) return null;
  return (
    <span className="ml-auto min-w-[18px] h-[18px] bg-red-500 text-white text-[9px] font-bold flex items-center justify-center rounded-full px-1">
      {count > 99 ? "99+" : count}
    </span>
  );
}

// ─── Layout ───────────────────────────────────────────────────────────────────

export default function AdminLayout() {
  const navigate  = useNavigate();
  const location  = useLocation();
  const { user, logout } = useAuthStore();
  const [searchOpen, setSearchOpen]   = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const searchRef = useRef(null);

  // Tenant stats pour badge "en attente"
  const { data: tenantStats } = useQuery({
    queryKey: ["admin-tenant-stats"],
    queryFn: adminTenantApi.getStats,
    staleTime: 2 * 60 * 1000,
  });

  const pendingTenants = tenantStats?.pending ?? 0;

  const NAV_ITEMS = [
    { label: "Vue d'ensemble",  to: ROUTES.ADMIN,               icon: LayoutDashboard, end: true },
    { label: "Utilisateurs",    to: ROUTES.ADMIN_USERS,         icon: Users },
    { label: "Boutiques",       to: ROUTES.ADMIN_TENANTS,       icon: Store,       badge: pendingTenants },
    { label: "Catalogue",       to: ROUTES.ADMIN_CATEGORIES,    icon: Package },
    { label: "Commandes",       to: ROUTES.ADMIN_ORDERS,        icon: ShoppingBag },
    { label: "Finances",        to: ROUTES.ADMIN_FINANCES,      icon: Wallet },
    { label: "Notifications",   to: ROUTES.ADMIN_NOTIFICATIONS, icon: Bell },
    { label: "Profil",          to: ROUTES.ADMIN_PROFILE,       icon: User },
  ];

  // Breadcrumb
  const segments = location.pathname.replace(/^\/admin\/dashboard\/?/, "").split("/").filter(Boolean);
  const crumbs = segments
    .filter((s) => !/^[0-9a-f-]{8,}$/i.test(s) && !/^\d+$/.test(s))
    .map((s) => CRUMB_MAP[s] ?? s);

  const initials = [user?.first_name?.[0], user?.last_name?.[0]]
    .filter(Boolean)
    .join("")
    .toUpperCase() || "?";

  const handleLogout = () => { logout(); navigate(ROUTES.LOGIN); };

  // Fermer la recherche au clic extérieur
  useEffect(() => {
    const handler = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) setSearchOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Fermer la sidebar mobile quand on change de route
  useEffect(() => { setSidebarOpen(false); }, [location.pathname]);

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: "#F4F4F5" }}>
      <Toaster position="top-right" richColors closeButton />

      {/* ── Overlay mobile ───────────────────────────────────────────── */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* ── Sidebar claire ───────────────────────────────────────────── */}
      <aside className={cn(
        "fixed lg:static inset-y-0 left-0 z-50 w-60 flex flex-col h-full shrink-0 bg-white border-r border-stone-100 transition-transform duration-200",
        sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
      )}>
        {/* Logo + badge admin */}
        <div className="h-14 flex items-center gap-3 px-5 shrink-0 border-b border-stone-100">
          <span className="text-sm font-semibold tracking-[0.15em] uppercase text-stone-900">
            MultiShop
          </span>
          <span className="text-[10px] font-bold tracking-wider uppercase px-1.5 py-0.5 bg-red-500 text-white">
            Admin
          </span>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 flex flex-col gap-0.5 overflow-y-auto">
          {NAV_ITEMS.map(({ label, to, icon: Icon, end, badge }) => (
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
              <NavBadge count={badge} />
            </NavLink>
          ))}
        </nav>

        {/* Footer */}
        <div className="px-4 py-4 flex flex-col gap-3 shrink-0 border-t border-stone-100">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 flex items-center justify-center text-xs font-medium shrink-0 bg-red-500 text-white">
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs text-stone-900 font-medium truncate">
                {user?.first_name} {user?.last_name}
              </p>
              <p className="text-[10px] text-stone-400 truncate">
                {user?.email}
              </p>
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

      {/* ── Main column ──────────────────────────────────────────────── */}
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
          {/* Breadcrumb */}
          <div className="flex items-center gap-1.5 flex-1 min-w-0 overflow-hidden">
            <span className="text-xs text-stone-400 shrink-0">Admin</span>
            {crumbs.map((crumb, i) => (
              <span key={i} className="flex items-center gap-1.5 min-w-0">
                <ChevronRight size={11} className="text-stone-300 shrink-0" />
                <span className={cn(
                  "text-xs truncate",
                  i === crumbs.length - 1 ? "text-stone-900 font-medium" : "text-stone-400"
                )}>
                  {crumb}
                </span>
              </span>
            ))}
          </div>

          {/* Recherche globale */}
          <div ref={searchRef} className="relative shrink-0">
            {searchOpen ? (
              <div className="flex items-center gap-2 border border-stone-200 bg-white px-3 py-1.5 w-64">
                <Search size={13} strokeWidth={1.5} className="text-stone-400 shrink-0" />
                <input
                  autoFocus
                  type="text"
                  placeholder="User, boutique, commande…"
                  className="flex-1 text-sm text-stone-900 placeholder-stone-400 outline-none bg-transparent"
                />
                <button onClick={() => setSearchOpen(false)} className="text-stone-400 hover:text-stone-900 transition-colors">
                  <X size={13} strokeWidth={1.5} />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setSearchOpen(true)}
                className="text-stone-400 hover:text-stone-900 transition-colors"
                title="Recherche globale"
              >
                <Search size={18} strokeWidth={1.5} />
              </button>
            )}
          </div>

          {/* Bell */}
          <BellDropdown />
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-[1280px] mx-auto px-6 py-8">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
