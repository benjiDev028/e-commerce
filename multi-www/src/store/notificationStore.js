import { create } from "zustand";

// Mock — sera remplacé par GET /notifications quand le service sera prêt
const INITIAL = [
  {
    id: "n1",
    type: "new_order",
    title: "Nouvelle commande",
    desc: "Commande #7F3A91BC — 187,50 $ CAD reçue.",
<<<<<<< HEAD
    link: "/owner/dashboard/orders/ord-7f3a91bc",
=======
    link: "/dashboard/orders/ord-7f3a91bc",
>>>>>>> 3c3546ec (fastest www)
    read: false,
    date: "2026-04-17T09:14:00Z",
  },
  {
    id: "n2",
    type: "payment_confirmed",
    title: "Paiement confirmé",
    desc: "Paiement de 64,00 $ CAD traité pour la commande #2C8E04DF.",
<<<<<<< HEAD
    link: "/owner/dashboard/orders/ord-2c8e04df",
=======
    link: "/dashboard/orders/ord-2c8e04df",
>>>>>>> 3c3546ec (fastest www)
    read: false,
    date: "2026-04-16T14:35:00Z",
  },
  {
    id: "n3",
    type: "refund_requested",
    title: "Remboursement demandé",
    desc: "Une demande de remboursement a été initiée pour la commande #9A0E38C1.",
<<<<<<< HEAD
    link: "/owner/dashboard/finances/refunds",
=======
    link: "/dashboard/finances/refunds",
>>>>>>> 3c3546ec (fastest www)
    read: false,
    date: "2026-04-15T10:00:00Z",
  },
  {
    id: "n4",
    type: "tenant_activated",
    title: "Boutique activée",
    desc: "Votre boutique a été activée par un administrateur. Vous pouvez maintenant vendre.",
    link: null,
    read: true,
    date: "2026-04-10T09:00:00Z",
  },
  {
    id: "n5",
    type: "payment_confirmed",
    title: "Paiement confirmé",
    desc: "Paiement de 128,00 $ CAD traité pour la commande #C4A7B290.",
<<<<<<< HEAD
    link: "/owner/dashboard/orders/ord-c4a7b290",
=======
    link: "/dashboard/orders/ord-c4a7b290",
>>>>>>> 3c3546ec (fastest www)
    read: true,
    date: "2026-04-12T10:05:00Z",
  },
  {
    id: "n6",
    type: "new_order",
    title: "Nouvelle commande",
    desc: "Commande #E1F9D53B — 89,00 $ CAD reçue.",
<<<<<<< HEAD
    link: "/owner/dashboard/orders/ord-e1f9d53b",
=======
    link: "/dashboard/orders/ord-e1f9d53b",
>>>>>>> 3c3546ec (fastest www)
    read: true,
    date: "2026-04-11T13:50:00Z",
  },
];

export const useNotificationStore = create((set, get) => ({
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
