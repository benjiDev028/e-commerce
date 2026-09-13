import { create } from "zustand";

const INITIAL_NOTIFICATIONS = [
  {
    id: "notif-1",
    type: "new_order",
    title: "Nouvelle commande reçue",
    desc: "Commande #ZRH-20260906-0042 — 2 articles — 45 500 CDF",
    link: "/dashboard/orders/ZRH-20260906-0042",
    read: false,
    date: new Date(Date.now() - 1000 * 60 * 15).toISOString(), // 15 min ago
  },
  {
    id: "notif-2",
    type: "low_stock",
    title: "Stock faible — T-shirt Bio Homme",
    desc: "Il ne reste que 3 unités en stock. Pensez à réapprovisionner.",
    link: "/dashboard/products/edit/tshirt-bio-homme",
    read: false,
    date: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(), // 2h ago
  },
  {
    id: "notif-3",
    type: "order_shipped",
    title: "Commande expédiée",
    desc: "Commande #ZRH-20260905-0018 a été remise au transporteur.",
    link: "/dashboard/orders/ZRH-20260905-0018",
    read: true,
    date: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(), // 1 jour
  },
  {
    id: "notif-4",
    type: "new_review",
    title: "Nouvel avis client",
    desc: "Marie K. a laissé un avis 5★ sur « Sac en cuir artisanal »",
    link: "/dashboard/products/edit/sac-cuir-artisanal#reviews",
    read: true,
    date: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(), // 2 jours
  },
  {
    id: "notif-5",
    type: "payout_ready",
    title: "Paiement disponible",
    desc: "127 800 CDF sont prêts à être virés sur votre compte.",
    link: "/dashboard/finances",
    read: true,
    date: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(), // 3 jours
  },
];

export const useNotificationStore = create((set, get) => ({
  notifications: INITIAL_NOTIFICATIONS,

  unreadCount: () => get().notifications.filter((n) => !n.read).length,

  markAsRead: (id) =>
    set((s) => ({
      notifications: s.notifications.map((n) =>
        n.id === id ? { ...n, read: true } : n
      ),
    })),

  markAllAsRead: () =>
    set((s) => ({
      notifications: s.notifications.map((n) => ({ ...n, read: true })),
    })),

  // Méthodes pour l'intégration temps réel (WebSocket, SSE, polling)
  addNotification: (notification) =>
    set((s) => ({
      notifications: [
        { ...notification, id: `notif-${Date.now()}`, read: false },
        ...s.notifications,
      ],
    })),

  removeNotification: (id) =>
    set((s) => ({
      notifications: s.notifications.filter((n) => n.id !== id),
    })),

  // Pour tests / développement
  resetToInitial: () =>
    set(() => ({ notifications: INITIAL_NOTIFICATIONS })),
}));