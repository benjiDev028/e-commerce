// Teintes des valeurs de couleur : la teinte choisie par le vendeur
// (attribute.swatches) prime, sinon une correspondance par nom.
// Couleurs CSS communes → hex pour les swatches
const COLOR_MAP = {
  noir: "#1a1a1a", black: "#1a1a1a",
  blanc: "#ffffff", white: "#ffffff",
  rouge: "#ef4444", red: "#ef4444",
  bleu: "#3b82f6", blue: "#3b82f6",
  vert: "#22c55e", green: "#22c55e",
  jaune: "#eab308", yellow: "#eab308",
  orange: "#f97316",
  rose: "#ec4899", pink: "#ec4899",
  violet: "#a855f7", purple: "#a855f7",
  gris: "#6b7280", grey: "#6b7280", gray: "#6b7280",
  marine: "#1e3a5f", navy: "#1e3a5f",
  beige: "#d4b896",
  marron: "#92400e", brown: "#92400e",
  or: "#d97706", gold: "#d97706",
  argent: "#9ca3af", silver: "#9ca3af",
  "bleu marine": "#1F2A44", "bleu ciel": "#8EC5E8", kaki: "#7A7445", bordeaux: "#6D1A2C",
  "doré": "#C9A227", "argenté": "#B8BCC2",
  "écru": "#F3EBD8", nude: "#D9A98C", corail: "#F26B5B", prune: "#5E2750", transparent: "#F5F5F4",
  // Cheveux (codes couleur standards des perruques et mèches)
  "noir naturel (1b)": "#2B1D14", "noir (1)": "#111111", "brun foncé (2)": "#3B2417", "châtain (4)": "#5A3825",
  "blond miel (27)": "#B8763E", "blond (613)": "#E8D3A0", "bordeaux (99j)": "#5B1A2A",
};

export function getColor(val) {
  if (val.startsWith("#")) return val;
  return COLOR_MAP[val.toLowerCase()] ?? null;
}

export function isLight(hex) {
  if (!hex) return false;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 128;
}


export function swatchFor(attribute, value) {
  return attribute?.swatches?.[value] ?? getColor(value);
}
