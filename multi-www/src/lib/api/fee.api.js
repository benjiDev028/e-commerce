import paymentClient from "./paymentClient";

// Frais de service payés par le client (paiement MaishaPay + service Zariha).
export const feeApi = {
  /** Taux en vigueur + prochain changement programmé. */
  getCurrent: () => paymentClient.get("/v1/fees/current").then((r) => r.data),

  /** Aperçu d'un prix vendeur : prix client, frais, commission, montant reçu.
   *  maishapay_pct / zariha_pct : taux à simuler (admin). */
  preview: (price, rates = {}) =>
    paymentClient.get("/v1/fees/preview", { params: { price, ...rates } }).then((r) => r.data),
};

export const adminFeeApi = {
  history: () => paymentClient.get("/v1/admin/fees").then((r) => r.data),
  schedule: (data) => paymentClient.post("/v1/admin/fees", data).then((r) => r.data),
  cancel: (id) => paymentClient.delete(`/v1/admin/fees/${id}`),
};
