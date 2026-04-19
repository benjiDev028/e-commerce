import { create } from "zustand";
import { persist } from "zustand/middleware";

export const useWishlistStore = create(
  persist(
    (set, get) => ({
      items: [], // [{ id, title, price, currency, main_image, category, tenant_name }]

      toggleItem: (product) => {
        const items = get().items;
        const exists = items.some((p) => p.id === product.id);
        set({
          items: exists
            ? items.filter((p) => p.id !== product.id)
            : [...items, product],
        });
      },

      isInWishlist: (id) => get().items.some((p) => p.id === id),

      removeItem: (id) =>
        set({ items: get().items.filter((p) => p.id !== id) }),

      clear: () => set({ items: [] }),
    }),
    { name: "wishlist" }
  )
);
