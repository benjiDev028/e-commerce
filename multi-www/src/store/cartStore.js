import { create } from "zustand";

export const useCartStore = create((set, get) => ({
  items: [], // [{ product, shopSlug, quantity }]

  addItem: (product, shopSlug) => {
    const items = get().items;
    const existing = items.find((i) => i.product.id === product.id);
    if (existing) {
      set({
        items: items.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        ),
      });
    } else {
      set({ items: [...items, { product, shopSlug, quantity: 1 }] });
    }
  },

  removeItem: (productId) =>
    set({ items: get().items.filter((i) => i.product.id !== productId) }),

  updateQuantity: (productId, quantity) => {
    if (quantity <= 0) return get().removeItem(productId);
    set({
      items: get().items.map((i) =>
        i.product.id === productId ? { ...i, quantity } : i
      ),
    });
  },

  clearCart: () => set({ items: [] }),

  get totalItems() {
    return get().items.reduce((acc, i) => acc + i.quantity, 0);
  },

  get totalPrice() {
    return get().items.reduce(
      (acc, i) => acc + i.product.price * i.quantity,
      0
    );
  },
}));
