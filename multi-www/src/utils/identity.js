// Mise en forme des noms, e-mails et téléphones — mêmes règles que l'API
// (app/core/identity.py dans multi-user, multi-tenant, multi-order, multi-payment).

// Préfixes mobiles RDC (2 premiers chiffres après +243) → opérateur
export const DRC_MOBILE_PREFIXES = {
  81: "mpesa", 82: "mpesa", 83: "mpesa",
  97: "airtel", 98: "airtel", 99: "airtel",
  80: "orange", 84: "orange", 85: "orange", 89: "orange",
  90: "africell",
};

export const OPERATOR_LABELS = {
  mpesa: "M-Pesa (Vodacom)", airtel: "Airtel Money", orange: "Orange Money", africell: "Africell",
};

export const DRC_PHONE_ERROR = "Numéro invalide : mobile RDC attendu, ex. 0812345678 ou +243 81 234 5678";

// Pendant la saisie : majuscule en début de mot, sans toucher aux espaces (le curseur ne saute pas)
export function titleNameLive(value) {
  return (value ?? "").toLowerCase().replace(/(^|[\s\-'’])(\p{L})/gu, (_, sep, c) => sep + c.toUpperCase());
}

// À l'enregistrement : espaces superflus retirés en plus
export function titleName(value) {
  return titleNameLive((value ?? "").trim().replace(/\s+/g, " "));
}

export function normalizeEmail(value) {
  return (value ?? "").trim().toLowerCase();
}

// 0812345678, 812345678, +243 81 234 5678, 00243… → « 812345678 » (9 chiffres), sinon null
export function drcNationalDigits(value) {
  let d = (value ?? "").replace(/[\s\-.()/]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  if (!/^\d+$/.test(d)) return null;
  if (d.length === 12 && d.startsWith("243")) d = d.slice(3);
  else if (d.length === 10 && d.startsWith("0")) d = d.slice(1);
  else if (d.length !== 9) return null;
  return DRC_MOBILE_PREFIXES[d.slice(0, 2)] ? d : null;
}

export function isValidDrcMobile(value) {
  return drcNationalDigits(value) !== null;
}

// « +243812345678 » pour l'API ; vide → null
export function normalizeDrcMobile(value) {
  const d = drcNationalDigits(value);
  return d ? `+243${d}` : null;
}

// Affichage lisible : « +243 81 234 5678 » (valeur brute renvoyée si ce n'est pas un mobile RDC)
export function formatDrcMobile(value) {
  const d = drcNationalDigits(value);
  return d ? `+243 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}` : value ?? "";
}

// Opérateur détecté d'après le numéro, ou null
export function drcOperator(value) {
  const d = drcNationalDigits(value);
  return d ? DRC_MOBILE_PREFIXES[d.slice(0, 2)] : null;
}

// Met en forme la saisie directement dans le champ, curseur conservé (les
// transformations gardent la même longueur) ; renvoie la nouvelle valeur.
// Utilisable dans un onChange contrôlé : setState(formatInPlace(e, titleNameLive)).
export function formatInPlace(e, format) {
  const el = e.target;
  const next = format(el.value);
  if (next !== el.value) {
    const pos = el.selectionStart;
    el.value = next;
    try {
      if (pos != null) el.setSelectionRange(pos, pos);
    } catch {
      // type="email" ne gère pas la sélection : le curseur reste en fin de champ
    }
  }
  return next;
}

// Champ react-hook-form (register) mis en forme au fil de la saisie
export function liveFormat(field, format) {
  return {
    ...field,
    onChange: (e) => {
      formatInPlace(e, format);
      return field.onChange(e);
    },
  };
}
