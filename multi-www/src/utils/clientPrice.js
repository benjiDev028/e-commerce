/**
 * Prix affiché au client : frais de service (paiement + plateforme) inclus.
 * Calculé par le serveur (client_price) ; repli sur le prix vendeur pour les
 * anciennes données (cache, favoris enregistrés avant les frais client).
 */
export function clientPrice(item) {
  if (!item) return 0;
  const v = item.client_price ?? item.price;
  return v == null ? null : Number(v);
}

export function clientMinVariantPrice(item) {
  const v = item?.client_min_variant_price ?? item?.min_variant_price;
  return v == null ? null : Number(v);
}
