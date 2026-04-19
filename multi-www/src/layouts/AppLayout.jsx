import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Header from "./Header";
import Footer from "./Footer";
import { authApi } from "../lib/api/auth.api";
import { useAuthStore } from "../store/authStore";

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
      <Header variant={navVariant} />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
