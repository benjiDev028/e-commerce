// Paiements carte d'un même checkout (une page MaishaPay par boutique).
// Gardés le temps de l'aller-retour vers MaishaPay (même onglet) pour que la
// page de retour propose de payer les commandes suivantes.
const KEY = "zariha_pending_card_payments";

export function savePendingCardPayments(payments) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(payments));
  } catch { /* stockage indisponible : la page de retour gère le cas */ }
}

export function loadPendingCardPayments() {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function clearPendingCardPayments() {
  try {
    sessionStorage.removeItem(KEY);
  } catch { /* rien à faire */ }
}
