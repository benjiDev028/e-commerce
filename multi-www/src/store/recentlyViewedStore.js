import { create } from "zustand";
import { persist } from "zustand/middleware";

export const useRecentlyViewedStore = create(
  persist(
    (set, get) => ({
      items: [],
      addItem: (product) => {
        const filtered = get().items.filter((p) => p.id !== product.id);
        set({ items: [product, ...filtered].slice(0, 8) });
      },
      clear: () => set({ items: [] }),
    }),
    { name: "recently-viewed" }
  )
);
