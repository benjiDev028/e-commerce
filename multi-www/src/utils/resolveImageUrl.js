const BUILD_CATALOG_URL = (process.env.REACT_APP_CATALOG_URL || "").replace(/\/$/, "");

/**
 * Retourne le préfixe catalog à utiliser pour résoudre les images.
 * - Si REACT_APP_CATALOG_URL est vide (prod via nginx proxy) → ""
 * - Si build avec "localhost" mais qu'on tourne sur un vrai serveur → dérive depuis window.location
 * - Sinon → utilise la valeur build-time
 */
function getCatalogBase() {
  if (!BUILD_CATALOG_URL) return "";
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
 * - Chemin relatif (/uploads/...) → préfixe avec l'URL catalog (vide si proxy nginx)
 * - Ancienne URL absolue localhost → remplace le host par l'URL catalog réelle
 * - URL absolue externe → retourne telle quelle
 */
export function resolveImageUrl(url) {
  if (!url) return null;
  const base = getCatalogBase();
  if (url.startsWith("/")) return `${base}${url}`;
  if (/https?:\/\/localhost(:\d+)?/.test(url)) {
    return url.replace(/https?:\/\/localhost(:\d+)?/, base);
  }
  return url;
}
