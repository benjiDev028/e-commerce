/**
 * Formate un montant selon la devise donnée.
 * @param {number} amount
 * @param {string} currency  Code ISO 4217 (USD, CDF ; anciennes : EUR, GBP, MAD, CAD, CHF)
 * @returns {string} ex: "29,99 €" / "$29.99"
 */
export function formatPrice(amount, currency = "EUR") {
  // CDF : « 25 000 FC » à la congolaise
  const locale = currency === "CDF" ? "fr-CD" : ["EUR", "MAD", "CHF"].includes(currency) ? "fr-FR" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}
