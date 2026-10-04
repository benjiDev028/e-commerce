import { create } from "zustand";

export const useAuthStore = create((set) => ({
  user: null,
  token: localStorage.getItem("access_token") || null,
  tenantId: localStorage.getItem("tenant_id") ? Number(localStorage.getItem("tenant_id")) : null,
  sessionExpired: false,

  setTokens: (accessToken, refreshToken) => {
    localStorage.setItem("access_token", accessToken);
    localStorage.setItem("refresh_token", refreshToken);
    set({ token: accessToken, sessionExpired: false });
  },

  setUser: (user) => set({ user }),

  setTenantId: (tenantId) => {
    if (tenantId != null) {
      localStorage.setItem("tenant_id", String(tenantId));
    } else {
      localStorage.removeItem("tenant_id");
    }
    set({ tenantId });
  },

  setSessionExpired: (val) => set({ sessionExpired: val }),

  logout: () => {
    // Évite la reconnexion automatique Google juste après une déconnexion.
    window.google?.accounts?.id?.disableAutoSelect?.();
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("tenant_id");
    set({ user: null, token: null, tenantId: null, sessionExpired: false });
  },
}));
