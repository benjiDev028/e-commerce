import paymentClient from "./paymentClient";

// Owner — le JWT ne contient pas le tenant : tenant_id est passé explicitement.
export const financeApi = {
  // Taux de commission en vigueur (fixé par l'admin).
  getCommission: () =>
    paymentClient.get("/v1/finances/commission").then((r) => r.data),

  getBalance: (tenantId) =>
    paymentClient.get("/v1/finances/me/balance", { params: { tenant_id: tenantId } }).then((r) => r.data),

  getTransactions: (tenantId, params) =>
    paymentClient
      .get("/v1/finances/me/transactions", { params: { tenant_id: tenantId, ...params } })
      .then((r) => r.data),

  getPayouts: (tenantId, params) =>
    paymentClient
      .get("/v1/finances/me/payouts", { params: { tenant_id: tenantId, ...params } })
      .then((r) => r.data),

  requestPayout: (tenantId, data) =>
    paymentClient
      .post("/v1/finances/me/payouts", data, { params: { tenant_id: tenantId } })
      .then((r) => r.data),
};

export const adminFinanceApi = {
  getOverview: () =>
    paymentClient.get("/v1/admin/finances/overview").then((r) => r.data),

  getRevenue: (days = 30) =>
    paymentClient.get("/v1/admin/finances/revenue", { params: { days } }).then((r) => r.data),

  getTransactions: (params) =>
    paymentClient.get("/v1/admin/finances/transactions", { params }).then((r) => r.data),

  getPayouts: (params) =>
    paymentClient.get("/v1/admin/finances/payouts", { params }).then((r) => r.data),

  getSettings: () =>
    paymentClient.get("/v1/admin/finances/settings").then((r) => r.data),

  updateSettings: (data) =>
    paymentClient.patch("/v1/admin/finances/settings", data).then((r) => r.data),

  reviewPayout: (id, data) =>
    paymentClient.patch(`/v1/admin/finances/payouts/${id}/review`, data).then((r) => r.data),

  // Clients débités deux fois (deux tentatives validées) : à rembourser
  getDuplicateCharges: () =>
    paymentClient.get("/v1/admin/finances/duplicate-charges").then((r) => r.data),

  markDuplicateRefunded: (paymentId, data) =>
    paymentClient.post(`/v1/admin/finances/duplicate-charges/${paymentId}/refunded`, data).then((r) => r.data),
};
