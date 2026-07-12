import { useEffect, useRef } from "react";
import { useAuthStore } from "../store/authStore";

const INACTIVITY_EVENTS = ["mousemove", "mousedown", "keydown", "scroll", "touchstart", "click"];

/**
 * Déconnecte l'utilisateur après `minutes` minutes d'inactivité.
 * - S'arrête si l'utilisateur se déconnecte (token → null)
 * - Redémarre automatiquement après reconnexion (token → nouvelle valeur)
 */
export function useInactivityTimer(minutes = 20) {
  const timerRef = useRef(null);
  // Réactif au token : l'effet redémarre à chaque login/logout
  const token = useAuthStore((s) => s.token);

  useEffect(() => {
    if (!token) {
      clearTimeout(timerRef.current);
      return; // pas connecté, rien à faire
    }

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
  }, [token, minutes]);
}
