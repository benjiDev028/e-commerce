import paymentClient from "./paymentClient";
import orderClient from "./orderClient";

// Exports CSV / Excel générés côté serveur (historique complet, droits vérifiés).
// Les dates sont au format AAAA-MM-JJ ; vides = depuis le début / jusqu'à aujourd'hui.

const blob = (r) => r.data;

export const exportApi = {
  // Équipe (admin) — toutes boutiques
  adminFinance: (dataset, { format, from, to }) =>
    paymentClient
      .get(`/v1/admin/finances/export/${dataset}`, {
        params: { format, date_from: from || undefined, date_to: to || undefined },
        responseType: "blob",
      })
      .then(blob),
  adminOrders: (dataset, { format, from, to }) =>
    orderClient
      .get(`/admin/orders/export/${dataset}`, {
        params: { format, from: from || undefined, to: to || undefined },
        responseType: "blob",
      })
      .then(blob),

  // Boutique (owner) — ses propres données
  shopFinance: (tenantId, dataset, { format, from, to }) =>
    paymentClient
      .get(`/v1/finances/me/export/${dataset}`, {
        params: { tenant_id: tenantId, format, date_from: from || undefined, date_to: to || undefined },
        responseType: "blob",
      })
      .then(blob),
  shopOrders: (dataset, { format, from, to }) =>
    orderClient
      .get(`/orders/tenant/export/${dataset}`, {
        params: { format, from: from || undefined, to: to || undefined },
        responseType: "blob",
      })
      .then(blob),
};

export function saveBlob(data, filename) {
  const url = URL.createObjectURL(data);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
