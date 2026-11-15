// Recherche tolérante côté client (boutiques) : accents, majuscules et petites
// fautes de frappe ignorés. Même idée que pg_trgm côté catalogue.

export function normalize(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function trigrams(word) {
  const padded = `  ${word} `;
  const set = new Set();
  for (let i = 0; i < padded.length - 2; i += 1) set.add(padded.slice(i, i + 3));
  return set;
}

function similarity(a, b) {
  const ta = trigrams(a);
  const tb = trigrams(b);
  let common = 0;
  ta.forEach((t) => { if (tb.has(t)) common += 1; });
  return common / (ta.size + tb.size - common || 1);
}

const FUZZY_THRESHOLD = 0.3;

// Score 0..1 : 1 = tous les mots présents tels quels ; sinon ressemblance du
// mot le plus proche (moyenne sur les mots recherchés). 0 = sans rapport.
export function matchScore(query, text) {
  const words = normalize(query).split(" ").filter(Boolean);
  const hay = normalize(text);
  if (!words.length || !hay) return 0;
  if (words.every((w) => hay.includes(w))) return 1;
  const hayWords = hay.split(" ");
  const score = words.reduce(
    (sum, w) => sum + Math.max(...hayWords.map((h) => similarity(w, h))), 0
  ) / words.length;
  return score >= FUZZY_THRESHOLD ? score : 0;
}

// Boutiques correspondant à la recherche, les plus proches d'abord.
export function searchShops(shops, query, limit = 6) {
  return (shops ?? [])
    .map((s) => ({ shop: s, score: matchScore(query, `${s.name} ${(s.categories ?? []).join(" ")}`) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((r) => r.shop);
}
