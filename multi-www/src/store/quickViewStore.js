import { create } from "zustand";

export const useQuickViewStore = create((set) => ({
  productId: null,
  open:  (id) => set({ productId: id }),
  close: ()   => set({ productId: null }),
}));
