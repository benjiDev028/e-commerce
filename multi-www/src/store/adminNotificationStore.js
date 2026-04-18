import { create } from "zustand";

const INITIAL = [
  {
    id: "an1",
    type: "tenant_pending",
    title: "Nouvelle boutique à valider",
    desc: "La boutique \"Atelier du Nord\" attend votre validation.",
    link: "/admin/dashboard/tenants",
    read: false,
    date: "2026-04-18T08:30:00Z",
    priority: "high",
  },
  {
    id: "an2",
    type: "refund_pending",
    title: "Remboursement à traiter",
    desc: "Une demande de remboursement de 187,50 $ CAD est en attente.",
    link: "/admin/dashboard/finances/refunds",
    read: false,
    date: "2026-04-17T14:20:00Z",
    priority: "high",
  },
  {
    id: "an3",
    type: "tenant_pending",
    title: "Nouvelle boutique à valider",
    desc: "La boutique \"BioMarché Québec\" attend votre validation.",
    link: "/admin/dashboard/tenants",
    read: false,
    date: "2026-04-17T10:05:00Z",
    priority: "high",
  },
  {
    id: "an4",
    type: "owner_promoted",
    title: "Nouveau vendeur promu",
    desc: "Un utilisateur a été promu au rôle owner.",
    link: "/admin/dashboard/users",
    read: true,
    date: "2026-04-16T09:00:00Z",
    priority: "low",
  },
  {
    id: "an5",
    type: "payment_failed",
    title: "Paiement échoué",
    desc: "Erreur de paiement détectée sur la commande #5B1D72AA.",
    link: "/admin/dashboard/orders",
    read: true,
    date: "2026-04-15T16:45:00Z",
    priority: "high",
  },
];

export const useAdminNotificationStore = create((set, get) => ({
  notifications: INITIAL,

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
}));
