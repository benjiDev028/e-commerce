import { create } from "zustand";

export const useAuthStore = create((set) => ({
  user: null,
  token: localStorage.getItem("access_token") || null,

  setAuth: (token) => {
    localStorage.setItem("access_token", token);
    set({ token });
  },

  setUser: (user) => set({ user }),

  logout: () => {
    localStorage.removeItem("access_token");
    set({ user: null, token: null });
  },
}));
