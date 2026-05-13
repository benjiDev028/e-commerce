import { create } from "zustand";

export const useAuthStore = create((set) => ({
  user: null,
  token: localStorage.getItem("access_token") || null,
  sessionExpired: false,

  setTokens: (accessToken, refreshToken) => {
    localStorage.setItem("access_token", accessToken);
    localStorage.setItem("refresh_token", refreshToken);
    set({ token: accessToken });
  },

  setUser: (user) => set({ user }),

  setSessionExpired: (val) => set({ sessionExpired: val }),

  logout: () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    set({ user: null, token: null, sessionExpired: false });
  },
}));
