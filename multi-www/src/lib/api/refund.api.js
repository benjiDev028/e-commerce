import orderClient from "./orderClient";

// Réclamations / remboursements (service commandes)
// Le client axios envoie du JSON par défaut : il faut le dire pour un envoi de fichiers
const MULTIPART = { headers: { "Content-Type": "multipart/form-data" } };

const asForm = ({ reason, message, photos = [] }) => {
  const form = new FormData();
  form.append("reason", reason);
  form.append("message", message ?? "");
  photos.forEach((file) => form.append("photos", file));
  return form;
};

export const refundApi = {
  // Client connecté
  getForOrder: (orderId) =>
    orderClient.get(`/orders/${orderId}/refund-request`).then((r) => r.data),
  create: (orderId, data) =>
    orderClient.post(`/orders/${orderId}/refund-request`, asForm(data), MULTIPART).then((r) => r.data),

  // Invité (code commande + e-mail)
  getForGuest: ({ order_code, email }) =>
    orderClient.get("/orders/guest/refund-request", { params: { order_code, email } }).then((r) => r.data),
  createForGuest: ({ order_code, email }, data) => {
    const form = asForm(data);
    form.append("order_code", order_code);
    form.append("email", email);
    return orderClient.post("/orders/guest/refund-request", form, MULTIPART).then((r) => r.data);
  },

  // Photo (client de la commande, boutique, admin) → URL locale à révoquer
  photoUrl: (refundId, index) =>
    orderClient
      .get(`/refunds/${refundId}/photos/${index}`, { responseType: "blob" })
      .then((r) => URL.createObjectURL(r.data)),

  // Boutique
  listForTenant: (params) =>
    orderClient.get("/orders/tenant/refunds", { params }).then((r) => r.data),
  comment: (refundId, comment) =>
    orderClient.post(`/orders/tenant/refunds/${refundId}/comment`, { comment }).then((r) => r.data),

  // Admin
  listAdmin: (params) =>
    orderClient.get("/admin/refunds", { params }).then((r) => r.data),
  getAdmin: (refundId) =>
    orderClient.get(`/admin/refunds/${refundId}`).then((r) => r.data),
  decide: (refundId, data) =>
    orderClient.post(`/admin/refunds/${refundId}/decision`, data).then((r) => r.data),
  complete: (refundId, data) =>
    orderClient.post(`/admin/refunds/${refundId}/complete`, data).then((r) => r.data),
};

export const REFUND_REASONS = [
  { value: "NOT_RECEIVED",     label: "Je n'ai pas reçu le produit" },
  { value: "DAMAGED",          label: "Le produit est abîmé" },
  { value: "NOT_AS_DESCRIBED", label: "Le produit ne correspond pas à la description" },
  { value: "OTHER",            label: "Autre problème" },
];
