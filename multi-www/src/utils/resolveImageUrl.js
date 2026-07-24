const BUILD_CATALOG_URL = (process.env.REACT_APP_CATALOG_URL || "").replace(/\/$/, "");
const BUILD_TENANT_URL  = (process.env.REACT_APP_TENANT_URL  || "").replace(/\/$/, "");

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

function getTenantBase() {
  if (!BUILD_TENANT_URL) return "";
  if (
    typeof window !== "undefined" &&
    BUILD_TENANT_URL.includes("localhost") &&
    !window.location.hostname.includes("localhost")
  ) {
    return `${window.location.protocol}//${window.location.hostname}:9001`;
  }
  return BUILD_TENANT_URL;
}

/**
 * Résout une URL d'image produit (service catalog).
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

/**
 * Résout une URL d'image boutique (logo/bannière — service tenant).
 * - Chemin relatif (/uploads/...) → préfixe avec l'URL tenant (vide si proxy nginx)
 * - Ancienne URL absolue localhost → remplace le host par l'URL tenant réelle
 * - URL absolue externe → retourne telle quelle
 */
export function resolveTenantImageUrl(url) {
  if (!url) return null;
  const base = getTenantBase();
  if (url.startsWith("/")) return `${base}${url}`;
  if (/https?:\/\/localhost(:\d+)?/.test(url)) {
    return url.replace(/https?:\/\/localhost(:\d+)?/, base);
  }
  return url;
}
