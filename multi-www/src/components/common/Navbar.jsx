import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Menu, Search, ShoppingBag, User, X, ChevronDown, ArrowRight, LayoutDashboard, Sparkles } from "lucide-react";
import { cn } from "../../utils/cn";
import { toSlug } from "../../utils/toSlug";
import { useAuthStore } from "../../store/authStore";
import { useCartCount } from "../../hooks/useCart";
import { useCartDrawerStore } from "../../store/cartDrawerStore";
import { ROUTES } from "../../constants/routes";
import { authApi } from "../../lib/api/auth.api";
import { categoryApi } from "../../lib/api/category.api";
import SearchSuggestions from "./SearchSuggestions";
import { NavbarBrand } from "./Brand";

const ANNOUNCEMENTS = [
  "Livraison à Kinshasa",
  "Retours sous 30\u00a0jours",
  "Paiement Mobile Money ou à la livraison",
  "Boutiques indépendantes soigneusement sélectionnées",
];

// ─── Variantes CVA ────────────────────────────────────────────────────────────

function navClass(variant) {
  const base =
    "fixed top-[var(--qa-h)] left-0 right-0 z-50 w-full transition-all duration-300";
  if (variant === "transparent")
    return `${base} bg-transparent border-transparent`;
  return `${base} bg-white/80 backdrop-blur-xl backdrop-saturate-150 border-b border-stone-100/70`;
}

function AnnouncementBar() {
  const [msgIdx, setMsgIdx] = useState(0);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const id = setInterval(() => {
      setVisible(false);
      setTimeout(() => {
        setMsgIdx((i) => (i + 1) % ANNOUNCEMENTS.length);
        setVisible(true);
      }, 300);
    }, 4000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="bg-stone-900 text-white h-8 flex items-center justify-center px-4">
      <p
        className="text-[10px] tracking-[0.22em] uppercase flex items-center gap-2 transition-opacity duration-300"
        style={{ opacity: visible ? 1 : 0 }}
      >
        <Sparkles size={9} strokeWidth={1.5} className="text-accent-400 shrink-0" />
        {ANNOUNCEMENTS[msgIdx]}
        <Sparkles size={9} strokeWidth={1.5} className="text-accent-400 shrink-0" />
      </p>
    </div>
  );
}

function textClass(variant, muted = false) {
  if (variant === "transparent")
    return muted ? "text-white/60" : "text-white";
  return muted ? "text-stone-400" : "text-stone-800";
}

function iconClass(variant) {
  if (variant === "transparent") return "text-white/80 hover:text-white";
  return "text-stone-600 hover:text-stone-900";
}

// ─── Composant ────────────────────────────────────────────────────────────────

export function Navbar({ variant = "default", className }) {
  const navigate   = useNavigate();
  const location   = useLocation();
  const { user, logout } = useAuthStore();
  const cartCount  = useCartCount();
  const openCart   = useCartDrawerStore((s) => s.open);

  // États UI
  const [searchOpen,     setSearchOpen]     = useState(false);
  const [mobileOpen,     setMobileOpen]     = useState(false);
  const [accountOpen,    setAccountOpen]    = useState(false);
  const [catsOpen,       setCatsOpen]       = useState(false);
  const [mobileCatsOpen, setMobileCatsOpen] = useState(false);
  const [searchQuery,    setSearchQuery]    = useState("");

  const searchInputRef = useRef(null);
  const accountRef     = useRef(null);
  const catTimerRef    = useRef(null);

  // ── Catégories depuis l'API ─────────────────────────────────────────────────
  const { data: categories = [] } = useQuery({
    queryKey: ["nav-categories"],
    queryFn:  categoryApi.getAll,
    staleTime: 1000 * 60 * 10,
    retry: false,
  });

  const cats   = Array.isArray(categories) ? categories : [];
  const roots  = cats.filter((c) => !c.parent_id);

  // ── Fermer tout au changement de route ──────────────────────────────────────
  useEffect(() => {
    setMobileOpen(false);
    setAccountOpen(false);
    setSearchOpen(false);
    setCatsOpen(false);
  }, [location.pathname]);

  // ── Bloquer le scroll quand le drawer mobile est ouvert ─────────────────────
  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [mobileOpen]);

  // ── Fermer au clavier (Escape) ───────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        setSearchOpen(false);
        setAccountOpen(false);
        setCatsOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // ── Auto-focus sur le champ de recherche ────────────────────────────────────
  useEffect(() => {
    if (searchOpen) setTimeout(() => searchInputRef.current?.focus(), 50);
  }, [searchOpen]);

  // ── Fermer account en cliquant en dehors ────────────────────────────────────
  useEffect(() => {
    const onOutside = (e) => {
      if (accountRef.current && !accountRef.current.contains(e.target)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  // ── Handlers ────────────────────────────────────────────────────────────────
  const handleCatEnter = () => {
    clearTimeout(catTimerRef.current);
    setCatsOpen(true);
  };
  const handleCatLeave = () => {
    catTimerRef.current = setTimeout(() => setCatsOpen(false), 120);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearchOpen(false);
    setSearchQuery("");
    navigate(`${ROUTES.SEARCH}?q=${encodeURIComponent(q)}`);
  };

  // Sélection d'une suggestion → ferme le panneau et vide le champ
  const handleSearchPick = () => {
    setSearchOpen(false);
    setSearchQuery("");
  };

  const handleLogout = async () => {
    const rt = localStorage.getItem("refresh_token");
    if (rt) await authApi.logout(rt).catch(() => {});
    logout();
    navigate(ROUTES.LOGIN);
  };

  // ── Liens nav centraux ───────────────────────────────────────────────────────
  const navLinks = [
    { label: "Nouveautés",  to: ROUTES.NEW_ARRIVALS },
    { label: "Boutiques",   to: ROUTES.SHOPS },
  ];

  return (
    <>
      {/* ════════════════════════ NAVBAR PRINCIPALE ════════════════════════ */}
      <header className={cn(navClass(variant), className)}>
        {/* Bandeau d'annonce tournant */}
        <AnnouncementBar />

        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-6">

          {/* ── Gauche : hamburger (mobile) + Logo ─────────────────────────── */}
          <div className="flex items-center gap-4">
            {/* Hamburger — visible sur mobile uniquement */}
            <button
              onClick={() => setMobileOpen(true)}
              className={cn("md:hidden p-1 -ml-1", iconClass(variant))}
              aria-label="Menu"
            >
              <Menu size={22} strokeWidth={1.5} />
            </button>

            {/* Logo */}
            <Link
              to={ROUTES.HOME}
              className={cn(
                "text-base font-semibold tracking-[0.12em] uppercase transition-colors",
                textClass(variant)
              )}
            >
              <NavbarBrand />
            </Link>
          </div>

          {/* ── Centre : liens navigation (desktop) ────────────────────────── */}
          <nav className="hidden md:flex items-center gap-8 flex-1 justify-center">
            {navLinks.map(({ label, to }) => (
              <Link
                key={label}
                to={to}
                className={cn(
                  "text-xs tracking-[0.1em] uppercase transition-colors",
                  textClass(variant, true),
                  "hover:opacity-100",
                  variant === "transparent"
                    ? "hover:text-white"
                    : "hover:text-stone-900"
                )}
              >
                {label}
              </Link>
            ))}

            {/* Catégories — avec dropdown API ─────────────────────── */}
            <div
              className="relative"
              onMouseEnter={handleCatEnter}
              onMouseLeave={handleCatLeave}
            >
              <button
                className={cn(
                  "flex items-center gap-1 text-xs tracking-[0.1em] uppercase transition-colors",
                  textClass(variant, true),
                  variant === "transparent"
                    ? "hover:text-white"
                    : "hover:text-stone-900"
                )}
              >
                Catégories
                <ChevronDown
                  size={12}
                  strokeWidth={1.5}
                  className={cn(
                    "transition-transform duration-200",
                    catsOpen ? "rotate-180" : "rotate-0"
                  )}
                />
              </button>

              {/* Dropdown catégories */}
              <div
                className={cn(
                  "absolute top-full left-1/2 -translate-x-1/2 mt-3 w-56 bg-white border border-stone-100 shadow-lg py-2 transition-all duration-200",
                  catsOpen
                    ? "opacity-100 translate-y-0 pointer-events-auto"
                    : "opacity-0 -translate-y-2 pointer-events-none"
                )}
              >
                {roots.length === 0 ? (
                  /* Skeleton */
                  Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="px-4 py-2.5">
                      <div className="h-3 bg-stone-100 rounded animate-pulse w-3/4" />
                    </div>
                  ))
                ) : (
                  roots.map((cat) => (
                    <Link
                      key={cat.id}
                      to={ROUTES.CATEGORY(toSlug(cat.name))}
                      className="block px-4 py-2 text-xs font-medium text-stone-700 hover:text-stone-900 hover:bg-stone-50 tracking-wide transition-colors"
                    >
                      {cat.name}
                    </Link>
                  ))
                )}

                <div className="border-t border-stone-100 mt-1 pt-1">
                  <Link
                    to={ROUTES.CATEGORIES}
                    className="flex items-center justify-between px-4 py-2.5 text-xs text-stone-400 hover:text-stone-900 tracking-wide transition-colors"
                  >
                    Voir toutes les catégories <ArrowRight size={11} strokeWidth={1.5} />
                  </Link>
                </div>
              </div>
            </div>
          </nav>

          {/* ── Droite : icônes actions ─────────────────────────────────────── */}
          <div className="flex items-center gap-4">

            {/* Recherche */}
            <button
              onClick={() => setSearchOpen((v) => !v)}
              className={cn("p-1 transition-colors", iconClass(variant))}
              aria-label="Rechercher"
            >
              {searchOpen ? (
                <X size={20} strokeWidth={1.5} />
              ) : (
                <Search size={20} strokeWidth={1.5} />
              )}
            </button>

            {/* Compte */}
            {user ? (
              <div className="relative hidden md:block" ref={accountRef}>
                <button
                  onClick={() => setAccountOpen((v) => !v)}
                  className={cn(
                    "flex items-center gap-1.5 text-xs tracking-wide transition-colors",
                    textClass(variant, true),
                    variant === "transparent"
                      ? "hover:text-white"
                      : "hover:text-stone-900"
                  )}
                >
                  <User size={18} strokeWidth={1.5} />
                  <span className="hidden lg:inline">{user.first_name}</span>
                  <ChevronDown
                    size={11}
                    strokeWidth={1.5}
                    className={cn(
                      "transition-transform duration-200",
                      accountOpen ? "rotate-180" : ""
                    )}
                  />
                </button>

                {/* Dropdown compte */}
                <div
                  className={cn(
                    "absolute right-0 top-full mt-3 w-48 bg-white border border-stone-100 shadow-lg py-1 transition-all duration-200",
                    accountOpen
                      ? "opacity-100 translate-y-0 pointer-events-auto"
                      : "opacity-0 -translate-y-2 pointer-events-none"
                  )}
                >
                  {(user?.role === "owner" || user?.role === "admin") && (
                    <>
                      <Link
                        to={user?.role === "admin" ? ROUTES.ADMIN : ROUTES.DASHBOARD}
                        className="flex items-center gap-2 px-4 py-2.5 text-xs text-stone-700 font-medium hover:text-stone-900 hover:bg-stone-50 tracking-wide transition-colors"
                      >
                        <LayoutDashboard size={13} strokeWidth={1.5} />
                        Mon Dashboard
                      </Link>
                      <div className="border-t border-stone-100" />
                    </>
                  )}
                  <Link
                    to={ROUTES.ACCOUNT_PROFILE}
                    className="block px-4 py-2.5 text-xs text-stone-600 hover:text-stone-900 hover:bg-stone-50 tracking-wide transition-colors"
                  >
                    Mon compte
                  </Link>
                  <Link
                    to={ROUTES.ACCOUNT_ADDRESSES}
                    className="block px-4 py-2.5 text-xs text-stone-600 hover:text-stone-900 hover:bg-stone-50 tracking-wide transition-colors"
                  >
                    Mes adresses
                  </Link>
                  <Link
                    to={ROUTES.ACCOUNT_ORDERS}
                    className="block px-4 py-2.5 text-xs text-stone-600 hover:text-stone-900 hover:bg-stone-50 tracking-wide transition-colors"
                  >
                    Mes commandes
                  </Link>
                  <div className="border-t border-stone-100 mt-1 pt-1">
                    <button
                      onClick={handleLogout}
                      className="w-full text-left px-4 py-2.5 text-xs text-red-400 hover:text-red-600 hover:bg-stone-50 tracking-wide transition-colors"
                    >
                      Déconnexion
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <Link
                to={ROUTES.LOGIN}
                className={cn(
                  "hidden md:flex items-center gap-1.5 text-xs tracking-wide transition-colors",
                  textClass(variant, true),
                  variant === "transparent"
                    ? "hover:text-white"
                    : "hover:text-stone-900"
                )}
              >
                <User size={18} strokeWidth={1.5} />
                <span className="hidden lg:inline">Connexion</span>
              </Link>
            )}

            {/* Panier */}
            <button
              onClick={openCart}
              data-cart-trigger
              className={cn("relative p-1 transition-colors", iconClass(variant))}
              aria-label={`Panier${cartCount > 0 ? ` — ${cartCount} article${cartCount > 1 ? "s" : ""}` : ""}`}
              aria-haspopup="dialog"
            >
              <ShoppingBag size={20} strokeWidth={1.5} />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[1.1rem] h-[1.1rem] px-0.5 rounded-full text-[9px] font-bold flex items-center justify-center bg-accent-500 text-white">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* ── Barre de recherche dépliable ───────────────────────────────────── */}
        <div
          className={cn(
            "overflow-hidden transition-all duration-300 bg-white border-t border-stone-100",
            searchOpen ? "max-h-16 opacity-100" : "max-h-0 opacity-0"
          )}
        >
          <form
            onSubmit={handleSearchSubmit}
            className="max-w-7xl mx-auto px-6 h-14 flex items-center gap-3"
          >
            <Search size={16} strokeWidth={1.5} className="text-stone-400 flex-shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un produit, une boutique…"
              className="flex-1 bg-transparent text-sm text-stone-800 placeholder-stone-400 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="text-stone-400 hover:text-stone-700 transition-colors"
              >
                <X size={14} strokeWidth={1.5} />
              </button>
            )}
            <button
              type="submit"
              className="text-[11px] tracking-[0.2em] uppercase text-stone-500 hover:text-stone-900 transition-colors"
            >
              Rechercher
            </button>
          </form>
        </div>

        {/* ── Suggestions live (produits + boutiques) ──────────────────────── */}
        <SearchSuggestions
          open={searchOpen}
          query={searchQuery}
          inputRef={searchInputRef}
          onPick={handleSearchPick}
        />
      </header>

      {/* ════════════════════════ DRAWER MOBILE ════════════════════════════ */}

      {/* Overlay sombre */}
      <div
        onClick={() => setMobileOpen(false)}
        className={cn(
          "fixed inset-0 z-40 bg-black/50 transition-opacity duration-300 md:hidden",
          mobileOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        )}
      />

      {/* Panel drawer */}
      <div
        className={cn(
          "fixed top-[var(--qa-h)] bottom-0 left-0 z-50 w-[300px] bg-white flex flex-col transition-transform duration-300 md:hidden",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {/* Header drawer */}
        <div className="flex items-center justify-between px-5 h-16 border-b border-stone-100">
          <Link
            to={ROUTES.HOME}
            className="text-sm font-semibold tracking-[0.12em] uppercase text-stone-900 flex items-center"
          >
            <NavbarBrand />
          </Link>
          <button
            onClick={() => setMobileOpen(false)}
            className="text-stone-500 hover:text-stone-900 p-1"
          >
            <X size={20} strokeWidth={1.5} />
          </button>
        </div>

        {/* Recherche mobile */}
        <div className="px-5 py-4 border-b border-stone-100">
          <form
            onSubmit={handleSearchSubmit}
            className="flex items-center gap-2 border border-stone-200 px-3 py-2.5"
          >
            <Search size={14} strokeWidth={1.5} className="text-stone-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher…"
              className="flex-1 text-sm text-stone-800 placeholder-stone-400 focus:outline-none bg-transparent"
            />
          </form>
        </div>

        {/* Liens et catégories */}
        <nav className="flex-1 overflow-y-auto px-5 py-4">
          <Link
            to={ROUTES.NEW_ARRIVALS}
            className="block py-3 text-xs tracking-[0.15em] uppercase text-stone-700 border-b border-stone-100"
          >
            Nouveautés
          </Link>
          <Link
            to={ROUTES.SHOPS}
            className="block py-3 text-xs tracking-[0.15em] uppercase text-stone-700 border-b border-stone-100"
          >
            Boutiques
          </Link>

          {/* Catégories dépliables */}
          <button
            onClick={() => setMobileCatsOpen((v) => !v)}
            className="w-full flex items-center justify-between py-3 text-xs tracking-[0.15em] uppercase text-stone-700 border-b border-stone-100"
          >
            Catégories
            <ChevronDown
              size={13}
              strokeWidth={1.5}
              className={cn(
                "transition-transform duration-200",
                mobileCatsOpen ? "rotate-180" : ""
              )}
            />
          </button>

          <div
            className={cn(
              "overflow-hidden transition-all duration-300",
              mobileCatsOpen ? "max-h-[70vh] overflow-y-auto" : "max-h-0"
            )}
          >
            {roots.map((cat) => (
              <Link
                key={cat.id}
                to={ROUTES.CATEGORY(toSlug(cat.name))}
                className="flex items-center justify-between pl-4 py-2.5 text-xs font-medium text-stone-600 hover:text-stone-900 border-b border-stone-50 transition-colors"
              >
                {cat.name}
              </Link>
            ))}
          </div>
        </nav>

        {/* Footer drawer — compte */}
        <div className="border-t border-stone-100 px-5 py-4">
          {user ? (
            <>
              <p className="text-[11px] text-stone-400 uppercase tracking-wider mb-3">
                {user.first_name} {user.last_name}
              </p>
              {(user?.role === "owner" || user?.role === "admin") && (
                <Link
                  to={user?.role === "admin" ? ROUTES.ADMIN : ROUTES.DASHBOARD}
                  className="flex items-center gap-2 py-2 text-xs font-medium text-stone-700 hover:text-stone-900 transition-colors"
                >
                  <LayoutDashboard size={13} strokeWidth={1.5} />
                  Mon Dashboard
                </Link>
              )}
              <Link
                to={ROUTES.ACCOUNT_PROFILE}
                className="block py-2 text-xs text-stone-600 hover:text-stone-900 transition-colors"
              >
                Mon compte
              </Link>
              <Link
                to={ROUTES.ACCOUNT_ORDERS}
                className="block py-2 text-xs text-stone-600 hover:text-stone-900 transition-colors"
              >
                Mes commandes
              </Link>
              <button
                onClick={handleLogout}
                className="mt-2 text-xs text-red-400 hover:text-red-600 transition-colors"
              >
                Déconnexion
              </button>
            </>
          ) : (
            <Link
              to={ROUTES.LOGIN}
              className="flex items-center gap-2 text-xs tracking-[0.15em] uppercase text-stone-700"
            >
              <User size={15} strokeWidth={1.5} />
              Se connecter
            </Link>
          )}
        </div>
      </div>
    </>
  );
}
