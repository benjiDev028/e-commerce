/**
 * Convertit un nom en slug URL-safe.
 * "Électronique" → "electronique"
 * "Mode & Sport" → "mode-sport"
 */
export function toSlug(name = "") {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

// ─── Adresses publiques lisibles ─────────────────────────────────────────────
// Boutique : /shops/12-mama-sarah  — le numéro fait foi, le nom n'est que décoratif.
// Produit  : /shops/12-mama-sarah/robe-wax-longue-<uuid>  — l'uuid final fait foi.
// Les anciennes adresses (/shops/12, /shops/mama-sarah/<uuid>) restent lisibles.

const UUID_AT_END = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

// Slug d'adresse : tirets multiples fusionnés (« mama - sarah » → « mama-sarah »)
function urlSlug(text, max = 80) {
  return toSlug(text ?? "").replace(/-+/g, "-").slice(0, max).replace(/^-|-$/g, "");
}

export function shopSegment(id, name) {
  if (id == null) return urlSlug(name) || "boutique";
  const slug = urlSlug(name);
  return slug ? `${id}-${slug}` : String(id);
}

export function productSegment(id, title) {
  const slug = urlSlug(title);
  return slug ? `${slug}-${id}` : String(id);
}

// « 12-mama-sarah » ou « 12 » → 12 ; sinon NaN
export function parseShopId(segment) {
  return /^\d+/.test(segment ?? "") ? parseInt(segment, 10) : NaN;
}

// « robe-wax-longue-<uuid> » ou « <uuid> » → uuid ; sinon le segment tel quel
export function parseProductId(segment) {
  return (segment ?? "").match(UUID_AT_END)?.[1] ?? segment;
}
