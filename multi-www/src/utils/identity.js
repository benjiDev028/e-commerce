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

// ─── Saisie d'un mobile RDC (champs PhoneInput / DrcPhoneInput) ──────────────

// Chiffres nationaux tapés ou collés (9 max) : « 0812… », « +243 81… », « 00243… »
function drcTypedDigits(raw) {
  let d = (raw ?? "").replace(/\D/g, "");
  if (d.startsWith("00243")) d = d.slice(5);
  else if (d.startsWith("243") && d.length > 9) d = d.slice(3);
  if (d.startsWith("0")) d = d.slice(1);
  return d.slice(0, 9);
}

// Chiffres nationaux de la valeur du champ (« +243812345 » → « 812345 »).
// Le préfixe +243 se retire tel quel : un numéro en cours de saisie (≤ 6 chiffres)
// ne doit pas être relu comme « 243… » tapé par l'utilisateur.
export function drcFieldDigits(value) {
  if ((value ?? "").startsWith("+243")) return value.slice(4).replace(/\D/g, "").slice(0, 9);
  return drcTypedDigits(value);
}

// « 812345678 » → « 81 234 5678 », au fil de la saisie
export function drcFieldDisplay(digits) {
  return [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5)].filter(Boolean).join(" ");
}

// Chiffres après une frappe dans le champ. Effacer une espace de mise en forme
// efface le chiffre qui la précède (sinon la touche ne fait rien).
export function drcInputDigits(e, currentDigits) {
  const raw = e.target.value;
  const d = drcTypedDigits(raw);
  if (d !== currentDigits || raw.length >= drcFieldDisplay(currentDigits).length) return d;
  const before = raw.slice(0, e.target.selectionStart ?? raw.length).replace(/\D/g, "").length;
  return before > 0 ? d.slice(0, before - 1) + d.slice(before) : d;
}

// Opérateur détecté d'après le numéro, ou null
export function drcOperator(value) {
  const d = drcNationalDigits(value);
  return d ? DRC_MOBILE_PREFIXES[d.slice(0, 2)] : null;
}

// ─── Téléphone du compte : RDC ou international ──────────────────────────────
// (le numéro Mobile Money de paiement, lui, reste RDC : isValidDrcMobile)

export const PHONE_ERROR = "Numéro invalide : choisissez le pays et saisissez le numéro complet";

// Indicatifs proposés (RDC d'abord, puis voisins, diaspora et partenaires fréquents)
export const PHONE_COUNTRIES = [
  { code: "243", flag: "🇨🇩", name: "RD Congo" },
  { code: "242", flag: "🇨🇬", name: "Congo-Brazzaville" },
  { code: "244", flag: "🇦🇴", name: "Angola" },
  { code: "250", flag: "🇷🇼", name: "Rwanda" },
  { code: "257", flag: "🇧🇮", name: "Burundi" },
  { code: "256", flag: "🇺🇬", name: "Ouganda" },
  { code: "255", flag: "🇹🇿", name: "Tanzanie" },
  { code: "260", flag: "🇿🇲", name: "Zambie" },
  { code: "236", flag: "🇨🇫", name: "Centrafrique" },
  { code: "237", flag: "🇨🇲", name: "Cameroun" },
  { code: "241", flag: "🇬🇦", name: "Gabon" },
  { code: "254", flag: "🇰🇪", name: "Kenya" },
  { code: "27", flag: "🇿🇦", name: "Afrique du Sud" },
  { code: "234", flag: "🇳🇬", name: "Nigeria" },
  { code: "225", flag: "🇨🇮", name: "Côte d'Ivoire" },
  { code: "221", flag: "🇸🇳", name: "Sénégal" },
  { code: "33", flag: "🇫🇷", name: "France" },
  { code: "32", flag: "🇧🇪", name: "Belgique" },
  { code: "41", flag: "🇨🇭", name: "Suisse" },
  { code: "44", flag: "🇬🇧", name: "Royaume-Uni" },
  { code: "49", flag: "🇩🇪", name: "Allemagne" },
  { code: "1", flag: "🇺🇸", name: "États-Unis / Canada" },
  { code: "971", flag: "🇦🇪", name: "Émirats arabes unis" },
  { code: "90", flag: "🇹🇷", name: "Turquie" },
  { code: "86", flag: "🇨🇳", name: "Chine" },
  { code: "91", flag: "🇮🇳", name: "Inde" },
];

// Numéro international déjà complet : « +33 6 12… », « 0033 6… » → « +33612… », sinon null
function intlE164(value) {
  let d = (value ?? "").replace(/[\s\-.()/]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else return null;
  return /^[1-9]\d{7,14}$/.test(d) ? `+${d}` : null;
}

// RDC (formats nationaux acceptés) ou international avec indicatif — mêmes règles que normalize_phone
export function normalizePhone(value) {
  if (!(value ?? "").trim()) return null;
  const drc = normalizeDrcMobile(value);
  if (drc) return drc;
  const intl = intlE164(value);
  return intl && !intl.startsWith("+243") ? intl : null;
}

export function isValidPhone(value) {
  return normalizePhone(value) !== null;
}

// Affichage : « +243 81 234 5678 », sinon « +33 612345678 »
export function formatPhone(value) {
  if (isValidDrcMobile(value)) return formatDrcMobile(value);
  const e164 = normalizePhone(value);
  if (!e164) return value ?? "";
  const c = countryOfPhone(e164);
  return c ? `+${c.code} ${e164.slice(c.code.length + 1)}` : e164;
}

// Pays (de PHONE_COUNTRIES) d'un numéro « +… », indicatif le plus long d'abord ; null si inconnu
export function countryOfPhone(value) {
  if (!(value ?? "").startsWith("+")) return null;
  return [...PHONE_COUNTRIES].sort((a, b) => b.code.length - a.code.length)
    .find((c) => value.startsWith(`+${c.code}`)) ?? null;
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
