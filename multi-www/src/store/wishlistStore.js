import { create } from "zustand";
import { persist } from "zustand/middleware";
import { userApi } from "../lib/api/user.api";

// Aperçu gardé pour l'affichage (même forme côté navigateur et côté compte)
export const toWishlistSnapshot = (p) => ({
  id:          p.id,
  title:       p.title,
  price:       p.price,
  client_price: p.client_price ?? null,   // affiché (frais inclus)
  currency:    p.currency,
  main_image:  p.main_image ?? null,
  tenant_id:   p.tenant_id ?? null,
  tenant_name: p.tenant_name ?? null,
  category:    p.category?.name ? { id: p.category.id ?? null, name: p.category.name } : null,
  stock:       p.stock ?? null,
});

// Non connecté : favoris dans le navigateur.
// Connecté (synced) : le compte fait foi ; chaque clic est appliqué tout de suite
// puis envoyé au serveur (annulé en cas d'échec).
export const useWishlistStore = create(
  persist(
    (set, get) => ({
      items: [], // [{ id, title, price, currency, main_image, tenant_id, tenant_name, category, stock }]
      synced: false,

      toggleItem: (product) => {
        const prev = get().items;
        const exists = prev.some((p) => p.id === product.id);
        const snapshot = toWishlistSnapshot(product);
        set({ items: exists ? prev.filter((p) => p.id !== product.id) : [snapshot, ...prev] });

        if (!get().synced) return;
        const request = exists
          ? userApi.removeFromWishlist(product.id)
          : userApi.addToWishlist(snapshot);
        request.catch(() => set({ items: prev }));
      },

      isInWishlist: (id) => get().items.some((p) => p.id === id),

      removeItem: (id) => {
        const prev = get().items;
        set({ items: prev.filter((p) => p.id !== id) });
        if (get().synced) userApi.removeFromWishlist(id).catch(() => set({ items: prev }));
      },

      // Connexion : les favoris du navigateur rejoignent ceux du compte
      syncWithAccount: async () => {
        const items = await userApi.mergeWishlist(get().items.map(toWishlistSnapshot));
        set({ items, synced: true });
      },

      // Déconnexion : rien ne reste pour la personne suivante sur l'appareil
      clear: () => set({ items: [], synced: false }),
    }),
    { name: "wishlist" }
  )
);
