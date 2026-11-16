import orderClient from "./orderClient";

export const orderApi = {
  // Facture PDF (commande payée) : client, vendeur ou admin.
  invoice: (id) =>
    orderClient.get(`/orders/${id}/invoice`, { responseType: "blob" }).then((r) => r.data),
  // Facture d'une commande sans compte : même vérification que le suivi.
  guestInvoice: ({ order_code, email }) =>
    orderClient
      .get("/orders/guest/invoice", { params: { order_code, email }, responseType: "blob" })
      .then((r) => r.data),

  create: (data) =>
    orderClient.post("/orders", data).then((r) => r.data),

  getMyOrders: (params) =>
    orderClient.get("/orders/me", { params }).then((r) => r.data),

  getById: (id) =>
    orderClient.get(`/orders/${id}`).then((r) => r.data),

  // Suivi guest (F7) : order_code + email → commande (endpoint public)
  trackGuest: (params) =>
    orderClient.get("/orders/guest/track", { params }).then((r) => r.data),

  // Statistiques de vente de la boutique (owner), période en jours.
  getTenantAnalytics: (days) =>
    orderClient.get("/orders/tenant/analytics", { params: { days } }).then((r) => r.data),

  getTenantOrders: (params) =>
    orderClient.get("/orders/tenant", { params }).then((r) => r.data),

  // Compteurs « à traiter » (pastilles du tableau de bord)
  getTenantAttention: () =>
    orderClient.get("/orders/tenant/attention").then((r) => r.data),

  getMyStats: () =>
    orderClient.get("/orders/tenant/stats").then((r) => r.data),

  transition: (id, data) =>
    orderClient.post(`/orders/${id}/transition`, data).then((r) => r.data),

  cancel: (id, data) =>
    orderClient.patch(`/orders/${id}/cancel`, data).then((r) => r.data),

  updateStatus: (id, data) =>
    orderClient.patch(`/orders/${id}/status`, data).then((r) => r.data),
};
