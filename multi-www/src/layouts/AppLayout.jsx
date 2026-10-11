import { useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useCartCount } from "../hooks/useCart";
import { Truck, RefreshCw, ShieldCheck } from "lucide-react";
import Header from "./Header";
import Footer from "./Footer";
import { authApi } from "../lib/api/auth.api";
import { useAuthStore } from "../store/authStore";
import SessionExpiredModal from "../components/ui/SessionExpiredModal";
import { useInactivityTimer } from "../hooks/useInactivityTimer";
import CartDrawer from "../features/cart/components/CartDrawer";
import QuickViewModal from "../components/ui/QuickViewModal";

const REASSURANCE = [
  { Icon: Truck,        label: "Livraison à Kinshasa" },
  { Icon: RefreshCw,   label: "Retours 30 jours" },
  { Icon: ShieldCheck, label: "Paiement sécurisé SSL" },
];

export default function AppLayout() {
  const location = useLocation();
  const isHome = location.pathname === "/";
  const [scrolled, setScrolled] = useState(false);
  const [cartAnnouncement, setCartAnnouncement] = useState("");
  const cartCount    = useCartCount();
  const prevCountRef = useRef(cartCount);

  useEffect(() => {
    const prev = prevCountRef.current;
    if (cartCount > prev) {
      setCartAnnouncement(`Article ajouté. ${cartCount} article${cartCount > 1 ? "s" : ""} dans votre panier.`);
    } else if (cartCount < prev && prev > 0) {
      setCartAnnouncement("Article supprimé de votre panier.");
    }
    prevCountRef.current = cartCount;
  }, [cartCount]);

  useEffect(() => {
    const { token: t, setUser: su } = useAuthStore.getState();
    if (t) {
      authApi.me().then(su).catch(() => {});
    }
  }, []);

  useInactivityTimer(20);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    if (!isHome) return;
    setScrolled(false);
    const handleScroll = () => setScrolled(window.scrollY > 80);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [isHome]);

  const navVariant = isHome && !scrolled ? "transparent" : "default";

  return (
    <div className="min-h-screen flex flex-col">
      {/* Skip to main content — WCAG 2.4.1 */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-session-modal focus:bg-white focus:text-stone-900 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-accent-500"
      >
        Aller au contenu principal
      </a>

      {/* ARIA live region — annonces panier pour lecteurs d'écran */}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {cartAnnouncement}
      </div>

      <SessionExpiredModal />
      <Header variant={navVariant} />

      {/* ── Bandeau réassurance (toutes pages sauf accueil) ── */}
      {!isHome && (
        <div className="bg-stone-50 border-b border-stone-100">
          <div className="max-w-7xl mx-auto px-6 py-2.5 flex items-center justify-center gap-8 sm:gap-14">
            {REASSURANCE.map(({ Icon, label }) => (
              <div key={label} className="flex items-center gap-1.5">
                <Icon size={12} strokeWidth={1.5} className="text-accent-500 shrink-0" />
                <span className="text-[11px] text-stone-500 tracking-wide hidden sm:inline">{label}</span>
                <span className="text-[11px] text-stone-500 tracking-wide sm:hidden">{label.split(" ")[0]}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <main id="main-content" className="flex-1">
        <div key={location.pathname} className="animate-fade-in">
          <Outlet />
        </div>
      </main>
      <Footer />
      <CartDrawer />
      <QuickViewModal />
    </div>
  );
}
