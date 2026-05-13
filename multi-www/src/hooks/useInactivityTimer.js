import { useEffect, useRef } from "react";
import { useAuthStore } from "../store/authStore";

const INACTIVITY_EVENTS = ["mousemove", "mousedown", "keydown", "scroll", "touchstart", "click"];

/**
 * Déconnecte l'utilisateur après `minutes` minutes d'inactivité.
 * Ne fait rien si l'utilisateur n'est pas connecté.
 */
export function useInactivityTimer(minutes = 20) {
  const timerRef = useRef(null);

  useEffect(() => {
    const { token } = useAuthStore.getState();
    if (!token) return; // pas connecté, rien à faire

    const reset = () => {
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        const { token: t, logout, setSessionExpired } = useAuthStore.getState();
        if (!t) return; // déjà déconnecté
        logout();
        setSessionExpired(true);
      }, minutes * 60 * 1000);
    };

    reset();
    INACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, reset, { passive: true }));

    return () => {
      clearTimeout(timerRef.current);
      INACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [minutes]);
}
