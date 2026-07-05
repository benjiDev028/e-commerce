import paymentClient from "./paymentClient";

export const paymentApi = {
  /**
   * Initie un paiement pour une commande.
   * @param {Object} data - { order_id, user_id?, tenant_id, amount, currency, payment_method, payment_timing, phone_number?, operator?, card_type? }
   */
  initiate: (data) =>
    paymentClient.post("/v1/payments", data).then((r) => r.data),

  /**
   * Récupère le paiement lié à une commande.
   * @param {string} orderId
   */
  getByOrder: (orderId) =>
    paymentClient.get(`/v1/payments/order/${orderId}`).then((r) => r.data),

  /**
   * Récupère un paiement par son ID.
   * @param {string} paymentId
   */
  getById: (paymentId) =>
    paymentClient.get(`/v1/payments/${paymentId}`).then((r) => r.data),

  /**
   * Liste les paiements de l'utilisateur connecté.
   * @param {number} page
   * @param {number} limit
   */
  listMine: (page = 1, limit = 20) =>
    paymentClient
      .get("/v1/payments/me", { params: { page, limit } })
      .then((r) => r.data),
};
