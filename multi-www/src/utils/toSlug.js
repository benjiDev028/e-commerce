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
