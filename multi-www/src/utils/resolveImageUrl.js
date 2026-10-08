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

/**
 * Miniature (400 px) d'une photo produit, pour les listes et cartes.
 * Créée par le catalogue à l'envoi : « …/abc.webp » → « …/abc-400.webp ».
 * Renvoie { src, onError } : si la miniature n'existe pas (photo ancienne), repli sur la photo complète.
 */
export function thumbnailProps(url) {
  const full = resolveImageUrl(url);
  if (!full || !url.includes("/uploads/products/")) return { src: full };
  return {
    src: resolveImageUrl(url.replace(/\.(jpe?g|png|webp)$/i, "-400.webp")),
    onError: (e) => {
      if (e.currentTarget.src !== full) e.currentTarget.src = full;
    },
  };
}
