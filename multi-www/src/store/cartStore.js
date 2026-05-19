import { create } from "zustand";

export const useCartStore = create((set) => ({
  cartToken: localStorage.getItem("cart_token") ?? null,

  setCartToken: (token) => {
    localStorage.setItem("cart_token", token);
    set({ cartToken: token });
  },

  clearCartToken: () => {
    localStorage.removeItem("cart_token");
    set({ cartToken: null });
  },
}));
