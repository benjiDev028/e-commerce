import paymentClient from "./paymentClient";

function getPaiement(token) {
  return paymentClient.get(`/v1/payments/paiement/${token}`).then((r) => r.data);
}

export const paymentApi = {
  /**
   * Nouvelle tentative d'un paiement immédiat non abouti (connecté ou invité).
   * Carte : renvoie une nouvelle `payment_page_url` à ouvrir.
   * @param {Object} body - { phone_number?, operator?, card_type? }
   */
  retry: (paymentId, body = {}) =>
    paymentClient.post(`/v1/payments/${paymentId}/retry`, body).then((r) => r.data),
  retryByOrder: (orderId, body = {}) =>
    paymentClient.post(`/v1/payments/order/${orderId}/retry`, body).then((r) => r.data),

  /** Statut au retour de MaishaPay (sans compte requis). */
  getReturnStatus: (paymentId) =>
    paymentClient.get(`/v1/payments/return/${paymentId}`).then((r) => r.data),

  /**
   * Initie un paiement pour une commande.
   * v2/v3 sont asynchrones : retourne status PENDING (bientôt PAYED via callback).
   * Pour la carte PAY_NOW, `payment_page_url` (v3) donne le lien sécurisé à ouvrir.
   * @param {Object} data - { order_id, user_id?, tenant_id, amount, currency, payment_method, payment_timing, phone_number?, operator?, card_type?, … }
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

  /**
   * Données publiques d'un lien de paiement à la livraison (sans auth).
   * Utilisé par la page /paiement/:token — inclut le statut courant.
   * @param {string} token
   */
  getPaiement,

  /**
   * Déclenche le paiement v2 (mobile money) / v3 (carte) au moment du clic.
   * Idempotent côté serveur.
   * @param {string} token
   */
  // choice : { payment_method: "MOBILE_MONEY" | "CARD", phone_number?, operator?, card_type? }
  initiatePaiement: (token, choice) =>
    paymentClient.post(`/v1/payments/paiement/${token}/initiate`, choice ?? null).then((r) => r.data),

  /**
   * Statut courant d'un lien de paiement — alias de getPaiement (l'endpoint
   * renvoie le statut). Utilisé pour le polling après initiation.
   * @param {string} token
   */
  getPaiementStatus: getPaiement,
};