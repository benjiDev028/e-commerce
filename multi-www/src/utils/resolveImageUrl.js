const CATALOG_URL = (process.env.REACT_APP_CATALOG_URL || "").replace(/\/$/, "");

/**
 * Résout une URL d'image produit :
 * - Chemin relatif (/uploads/...) → préfixe avec l'URL du catalog
 * - Ancienne URL absolue localhost → remplace le host par l'URL du catalog
 * - URL absolue externe → retourne telle quelle
 */
export function resolveImageUrl(url) {
  if (!url) return null;
  if (url.startsWith("/")) return `${CATALOG_URL}${url}`;
  if (/https?:\/\/localhost(:\d+)?/.test(url)) {
    return url.replace(/https?:\/\/localhost(:\d+)?/, CATALOG_URL);
  }
  return url;
}
