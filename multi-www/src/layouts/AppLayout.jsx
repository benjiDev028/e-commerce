import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Header from "./Header";
import Footer from "./Footer";
import { authApi } from "../lib/api/auth.api";
import { useAuthStore } from "../store/authStore";
import SessionExpiredModal from "../components/ui/SessionExpiredModal";
import { useInactivityTimer } from "../hooks/useInactivityTimer";

export default function AppLayout() {
  const { token, setUser } = useAuthStore();
  const location = useLocation();
  const isHome = location.pathname === "/";
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (token) {
      authApi.me().then(setUser).catch(() => {});
    }
  }, []);

  // Déconnexion après 20 min d'inactivité (seulement si connecté)
  useInactivityTimer(20);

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
      <SessionExpiredModal />
      <Header variant={navVariant} />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
