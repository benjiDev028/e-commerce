const BUILD_CATALOG_URL = (process.env.REACT_APP_CATALOG_URL || "").replace(/\/$/, "");

/**
 * Retourne l'URL de base du catalog en tenant compte du contexte runtime.
 * Si le build a été compilé avec "localhost" mais qu'on tourne sur un vrai serveur,
 * on dérive l'URL catalog depuis window.location (même host, port 9002).
 */
function getCatalogBase() {
  if (
    typeof window !== "undefined" &&
    BUILD_CATALOG_URL.includes("localhost") &&
    !window.location.hostname.includes("localhost")
  ) {
    return `${window.location.protocol}//${window.location.hostname}:9002`;
  }
  return BUILD_CATALOG_URL;
}

/**
 * Résout une URL d'image produit :
 * - Chemin relatif (/uploads/...) → préfixe avec l'URL du catalog
 * - Ancienne URL absolue localhost → remplace le host par l'URL catalog réelle
 * - URL absolue externe → retourne telle quelle
 */
export function resolveImageUrl(url) {
  if (!url) return null;
  const base = getCatalogBase();
  if (url.startsWith("/")) return `${base}${url}`;
  if (/https?:\/\/localhost(:\d+)?/.test(url)) {
    return url.replace(/https?:\/\/localhost:\d+/, base);
  }
  return url;
}
