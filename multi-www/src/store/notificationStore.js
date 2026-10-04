import { create } from "zustand";

// Vide tant que le backend n'expose pas d'API de notifications in-app.
const INITIAL_NOTIFICATIONS = [];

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