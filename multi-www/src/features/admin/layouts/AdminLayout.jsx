import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useNavigate, useLocation, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Toaster } from "sonner";
import {
  LayoutDashboard, Users, Store, Package, ShoppingBag,
  Wallet, Bell, User, LogOut, ChevronRight, ChevronDown, Search, X, Menu, ArrowLeft, FileText,
} from "lucide-react";
import { adminTenantApi, adminApplicationApi } from "../../../lib/api/admin.api";
import { authApi } from "../../../lib/api/auth.api";
import { useAuthStore } from "../../../store/authStore";
import { useAdminNotificationStore } from "../../../store/adminNotificationStore";
import { ROUTES } from "../../../constants/routes";
import { cn } from "../../../utils/cn";
import SessionExpiredModal from "../../../components/ui/SessionExpiredModal";
import { useInactivityTimer } from "../../../hooks/useInactivityTimer";

// ─── Breadcrumb map ───────────────────────────────────────────────────────────

const CRUMB_MAP = {
  admin:         "Admin",
  users:         "Utilisateurs",
  new:           "Nouveau",
  tenants:       "Boutiques",
  demandes:      "Demandes",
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
    const onMouse = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onMouse);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onMouse);
      document.removeEventListener("keydown", onKey);
    };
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
        aria-label="Notifications"
        aria-haspopup="true"
        aria-expanded={open}
        className="relative p-2 text-stone-400 hover:text-stone-900 transition-colors"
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
                className="text-[10px] text-stone-400 hover:text-stone-900 transition-colors px-2 py-1.5"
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
  const [searchOpen,   setSearchOpen]   = useState(false);
  const [sidebarOpen,  setSidebarOpen]  = useState(false);
  const [openSections, setOpenSections] = useState(() => {
    const init = new Set();
    if (location.pathname.startsWith("/admin/catalog"))  init.add("catalog");
    if (location.pathname.startsWith("/admin/finances")) init.add("finances");
    return init;
  });
  const searchRef = useRef(null);

  // Auto-ouvrir la section active au changement de route
  useEffect(() => {
    setOpenSections((prev) => {
      const next = new Set(prev);
      if (location.pathname.startsWith("/admin/catalog"))  next.add("catalog");
      if (location.pathname.startsWith("/admin/finances")) next.add("finances");
      return next;
    });
  }, [location.pathname]);

  const toggleSection = (key) => {
    setOpenSections((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // Rehydrate user from token on page reload
  useEffect(() => {
    const { token: t, user: u, setUser: su } = useAuthStore.getState();
    if (t && !u) {
      authApi.me().then(su).catch(() => {});
    }
  }, []);

  // Déconnexion après 20 min d'inactivité
  useInactivityTimer(20);

  // Tenant stats (gardé pour compatibilité)
  const { data: tenantStats } = useQuery({
    queryKey: ["admin-tenant-stats"],
    queryFn: adminTenantApi.getStats,
    staleTime: 2 * 60 * 1000,
  });

  // Application stats pour badge "Demandes"
  const { data: applicationStats } = useQuery({
    queryKey: ["admin-application-stats"],
    queryFn: adminApplicationApi.getStats,
    staleTime: 2 * 60 * 1000,
  });

  const pendingTenants = tenantStats?.pending ?? 0;
  const pendingApplications = applicationStats?.pending ?? 0;

  const NAV_ITEMS = [
    { label: "Vue d'ensemble", to: ROUTES.ADMIN,               icon: LayoutDashboard, end: true },
    { label: "Utilisateurs",   to: ROUTES.ADMIN_USERS,         icon: Users },
    { label: "Boutiques",      to: ROUTES.ADMIN_TENANTS,       icon: Store },
    { label: "Demandes",       to: ROUTES.ADMIN_APPLICATIONS,  icon: FileText, badge: pendingApplications },
    {
      label: "Catalogue",
      icon: Package,
      sectionKey: "catalog",
      children: [
        { label: "Catégories", to: ROUTES.ADMIN_CATEGORIES },
        { label: "Produits",   to: ROUTES.ADMIN_PRODUCTS },
      ],
    },
    { label: "Commandes",      to: ROUTES.ADMIN_ORDERS,        icon: ShoppingBag },
    {
      label: "Finances",
      icon: Wallet,
      sectionKey: "finances",
      children: [
        { label: "Tableau de bord",  to: ROUTES.ADMIN_FINANCES },
        { label: "Remboursements",   to: ROUTES.ADMIN_REFUNDS },
      ],
    },
    { label: "Notifications",  to: ROUTES.ADMIN_NOTIFICATIONS, icon: Bell },
    { label: "Profil",         to: ROUTES.ADMIN_PROFILE,       icon: User },
  ];

  // Breadcrumb cliquable — construit des chemins cumulatifs
  const rawSegs = location.pathname.split("/").filter(Boolean);
  const crumbs = [];
  for (let i = 1; i < rawSegs.length; i++) {
    const seg = rawSegs[i];
    if (/^[0-9a-f-]{8,}$/i.test(seg) || /^\d+$/.test(seg)) continue;
    const label = CRUMB_MAP[seg] ?? seg;
    const path = "/" + rawSegs.slice(0, i + 1).join("/");
    crumbs.push({ label, path });
  }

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

  // Scroll to top de la zone de contenu à chaque changement de page
  const mainRef = useRef(null);
  useEffect(() => { mainRef.current?.scrollTo(0, 0); }, [location.pathname]);

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: "#F4F4F5" }}>
      <SessionExpiredModal />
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
        {/* Logo + badge admin + retour site */}
        <div className="h-14 flex items-center justify-between px-5 shrink-0 border-b border-stone-100">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold tracking-[0.15em] uppercase text-stone-900">
              MultiShop
            </span>
            <span className="text-[10px] font-bold tracking-wider uppercase px-1.5 py-0.5 bg-red-500 text-white">
              Admin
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
          {NAV_ITEMS.map((item) => {
            const { label, icon: Icon, sectionKey, children, to, end, badge } = item;

            // ── Section dépliable (Catalogue, Finances…) ─────────────────
            if (children) {
              const isOpen = openSections.has(sectionKey);
              const isChildActive = children.some(
                (c) => location.pathname === c.to || location.pathname.startsWith(c.to + "/")
              );

              return (
                <div key={label}>
                  <button
                    onClick={() => toggleSection(sectionKey)}
                    className={cn(
                      "w-full flex items-center gap-3 px-3 py-2.5 text-sm transition-colors",
                      isChildActive
                        ? "text-stone-900 font-medium"
                        : "text-stone-500 hover:text-stone-900 hover:bg-stone-50"
                    )}
                  >
                    <Icon size={15} strokeWidth={1.5} />
                    {label}
                    <ChevronDown
                      size={12}
                      strokeWidth={1.5}
                      className={cn(
                        "ml-auto transition-transform duration-200",
                        isOpen && "rotate-180"
                      )}
                    />
                  </button>

                  <div
                    className={cn(
                      "overflow-hidden transition-all duration-200",
                      isOpen ? "max-h-40" : "max-h-0"
                    )}
                  >
                    {children.map((child) => (
                      <NavLink
                        key={child.to}
                        to={child.to}
                        className={({ isActive }) =>
                          cn(
                            "flex items-center gap-2.5 pl-9 pr-3 py-2 text-sm transition-colors",
                            isActive
                              ? "bg-stone-900 text-white"
                              : "text-stone-400 hover:text-stone-900 hover:bg-stone-50"
                          )
                        }
                      >
                        <span className="w-1 h-1 rounded-full bg-current opacity-60 shrink-0" />
                        {child.label}
                      </NavLink>
                    ))}
                  </div>
                </div>
              );
            }

            // ── Lien simple ───────────────────────────────────────────────
            return (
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
            );
          })}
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
          {/* Breadcrumb cliquable */}
          <div className="flex items-center gap-1.5 flex-1 min-w-0 overflow-hidden">
            <Link to={ROUTES.ADMIN} className="text-xs text-stone-400 hover:text-stone-700 transition-colors shrink-0">
              Admin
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
        <main ref={mainRef} className="flex-1 overflow-y-auto">
          <div className="max-w-[1280px] mx-auto px-6 py-8">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
