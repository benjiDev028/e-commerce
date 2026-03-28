/**
 * Formate un montant en euros.
 * @param {number} amount
 * @returns {string} ex: "29,99 €"
 */
export function formatPrice(amount) {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
  }).format(amount);
}
