// Boutique en cours de commande : un panier se commande boutique par boutique.
// Gardée aussi en sessionStorage car la connexion / l'inscription ne
// conservent que le chemin de la page (pas son state).
const KEY = "zariha_checkout_tenant";

export function setCheckoutShop(tenantId) {
  try { sessionStorage.setItem(KEY, String(tenantId)); } catch { /* stockage indisponible */ }
}

export function getCheckoutShop() {
  try {
    const v = parseInt(sessionStorage.getItem(KEY) ?? "", 10);
    return Number.isNaN(v) ? null : v;
  } catch {
    return null;
  }
}

/** Groupe de boutique à commander : celui demandé s'il est encore dans le
 *  panier, sinon l'unique boutique du panier, sinon null (choisir au panier). */
export function resolveCheckoutGroup(tenants, requestedId) {
  const list = tenants ?? [];
  const wanted = requestedId ?? getCheckoutShop();
  return list.find((t) => t.tenant_id === wanted) ?? (list.length === 1 ? list[0] : null);
}
