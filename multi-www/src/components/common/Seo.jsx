import { useEffect } from "react";

export const SITE_NAME = "Zariha";
// Environnement de test : jamais référencé par Google
const IS_QA = process.env.REACT_APP_ENV === "qa";
export const DEFAULT_TITLE = "Zariha — La marketplace des boutiques indépendantes";
export const DEFAULT_DESCRIPTION =
  "Zariha — La marketplace des boutiques indépendantes au Congo. Des boutiques indépendantes, une seule plateforme.";

// Balise <meta>/<link> du <head>, créée au besoin (le serveur peut déjà l'avoir posée)
function headTag(selector, create) {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = create();
    document.head.appendChild(el);
  }
  return el;
}

function setMeta(name, content) {
  const el = headTag(`meta[name="${name}"]`, () => {
    const m = document.createElement("meta");
    m.setAttribute("name", name);
    return m;
  });
  el.setAttribute("content", content);
}

function setCanonical(href) {
  const existing = document.head.querySelector('link[rel="canonical"]');
  if (!href) {
    existing?.remove();
    return;
  }
  const el = existing ?? headTag('link[rel="canonical"]', () => {
    const l = document.createElement("link");
    l.setAttribute("rel", "canonical");
    return l;
  });
  el.setAttribute("href", href);
}

const clip = (text, max) => {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};

/**
 * Titre, description, adresse canonique et indexation de la page courante.
 * - title : sans le nom du site (ajouté : « Robe wax — Zariha ») ; absent → titre par défaut
 * - path : adresse canonique (« /shops/12-mama-sarah »), sans paramètres de filtre
 * - noindex : pages privées ou sans intérêt pour Google (panier, compte, recherche…)
 */
export default function Seo({ title, description, path, noindex: noindexProp = false }) {
  const noindex = noindexProp || IS_QA;
  useEffect(() => {
    document.title = title ? `${clip(title, 70)} — ${SITE_NAME}` : DEFAULT_TITLE;
    setMeta("description", clip(description || DEFAULT_DESCRIPTION, 160));
    setMeta("robots", noindex ? "noindex, nofollow" : "index, follow");
    setCanonical(path && !noindex ? `${window.location.origin}${path}` : null);
  }, [title, description, path, noindex]);

  // Retour aux valeurs par défaut en quittant la page
  useEffect(() => () => {
    document.title = DEFAULT_TITLE;
    setMeta("description", DEFAULT_DESCRIPTION);
    setMeta("robots", IS_QA ? "noindex, nofollow" : "index, follow");
    setCanonical(null);
  }, []);

  return null;
}

/**
 * Section privée (compte, dashboard, admin, panier, paiement, connexion) :
 * interdit l'indexation sans toucher au titre choisi par la page.
 */
export function NoIndex() {
  useEffect(() => {
    setMeta("robots", "noindex, nofollow");
    setCanonical(null);
    return () => setMeta("robots", IS_QA ? "noindex, nofollow" : "index, follow");
  }, []);
  return null;
}
