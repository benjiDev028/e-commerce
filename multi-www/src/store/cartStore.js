import { create } from "zustand";
import { persist } from "zustand/middleware";

export const useCartStore = create(
  persist(
    (set, get) => ({
      items: [], // [{ product, shopSlug, quantity }]

      addItem: (product, shopSlug, qty = 1) => {
        // Clé unique : produit + variante (si applicable)
        const key = (i) =>
          i.product.id + (i.product.variant?.id ?? "");
        const itemKey = product.id + (product.variant?.id ?? "");

        // Stock effectif : variante > produit
        const stock = product.variant?.stock ?? product.stock ?? Infinity;

        const items = get().items;
        const existing = items.find((i) => key(i) === itemKey);
        if (existing) {
          const newQty = Math.min(existing.quantity + qty, stock);
          set({
            items: items.map((i) =>
              key(i) === itemKey ? { ...i, quantity: newQty } : i
            ),
          });
        } else {
          set({ items: [...items, { product, shopSlug, quantity: Math.min(qty, stock) }] });
        }
      },

      removeItem: (productId, variantId = null) =>
        set({
          items: get().items.filter((i) =>
            !(i.product.id === productId && (i.product.variant?.id ?? null) === variantId)
          ),
        }),

      updateQuantity: (productId, quantity, variantId = null) => {
        if (quantity <= 0) return get().removeItem(productId, variantId);
        set({
          items: get().items.map((i) => {
            if (i.product.id !== productId || (i.product.variant?.id ?? null) !== variantId) return i;
            const stock = i.product.variant?.stock ?? i.product.stock ?? Infinity;
            return { ...i, quantity: Math.min(quantity, stock) };
          }),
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
    }),
    { name: "cart" }
  )
);
