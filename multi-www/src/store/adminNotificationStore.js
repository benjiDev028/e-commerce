import { create } from "zustand";

const INITIAL_ADMIN_NOTIFICATIONS = [
  {
    id: "an-1",
    type: "tenant_pending",
    title: "Nouvelle demande de boutique",
    desc: "« Atelier du Nord » — Mode & accessoires — attend votre validation.",
    link: "/admin/dashboard/tenants",
    read: false,
    date: new Date(Date.now() - 1000 * 60 * 30).toISOString(), // 30 min ago
    priority: "high",
  },
  {
    id: "an-2",
    type: "refund_pending",
    title: "Remboursement à traiter",
    desc: "Demande #REF-20260906-001 — 87 500 CDF — Commande #ZRH-20260905-0023",
    link: "/admin/dashboard/finances/refunds",
    read: false,
    date: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(), // 2h ago
    priority: "high",
  },
  {
    id: "an-3",
    type: "tenant_pending",
    title: "Nouvelle demande de boutique",
    desc: "« BioMarché Kinshasa » — Alimentation bio — attend votre validation.",
    link: "/admin/dashboard/tenants",
    read: false,
    date: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(), // 5h ago
    priority: "high",
  },
  {
    id: "an-4",
    type: "owner_promoted",
    title: "Nouveau vendeur promu",
    desc: "Jean Mukendi (jean.mukendi@email.com) a été promu au rôle owner.",
    link: "/admin/dashboard/users",
    read: true,
    date: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(), // 1 jour
    priority: "low",
  },
  {
    id: "an-5",
    type: "payment_failed",
    title: "Échec de paiement détecté",
    desc: "Commande #ZRH-20260904-0012 — Mobile Money (Airtel) — Échec technique",
    link: "/admin/dashboard/orders",
    read: true,
    date: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(), // 2 jours
    priority: "high",
  },
  {
    id: "an-6",
    type: "order_new",
    title: "Nouvelle commande importante",
    desc: "Commande #ZRH-20260906-0058 — 1 250 000 CDF — 15 articles",
    link: "/admin/dashboard/orders/ZRH-20260906-0058",
    read: false,
    date: new Date(Date.now() - 1000 * 60 * 10).toISOString(), // 10 min ago
    priority: "high",
  },
  {
    id: "an-7",
    type: "tenant_approved",
    title: "Boutique validée",
    desc: "« Élégance Africaine » — Mode femme — a été activée.",
    link: "/admin/dashboard/tenants",
    read: true,
    date: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(), // 3 jours
    priority: "low",
  },
];

export const useAdminNotificationStore = create((set, get) => ({
  notifications: INITIAL_ADMIN_NOTIFICATIONS,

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

  // Méthodes pour l'intégration temps réel
  addNotification: (notification) =>
    set((s) => ({
      notifications: [
        { ...notification, id: `an-${Date.now()}`, read: false },
        ...s.notifications,
      ],
    })),

  removeNotification: (id) =>
    set((s) => ({
      notifications: s.notifications.filter((n) => n.id !== id),
    })),

  // Pour tests / développement
  resetToInitial: () =>
    set(() => ({ notifications: INITIAL_ADMIN_NOTIFICATIONS })),
}));