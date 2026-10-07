// ─── Téléphone ────────────────────────────────────────────────────────────────

// Accepte uniquement le format (xxx) xxx-xxxx avec exactement 10 chiffres
export const phoneRegex = /^\(\d{3}\)\s\d{3}-\d{4}$/;

export function isValidPhone(value) {
  const digits = value.replace(/\D/g, "");
  return digits.length === 10 && phoneRegex.test(value);
}

// Formate la saisie en temps réel → (514) 123-4567
export function formatPhone(raw) {
  const v = raw.replace(/\D/g, "").slice(0, 10);
  let fmt = "";
  if (v.length > 0) fmt = "(" + v.slice(0, 3);
  if (v.length >= 4) fmt += ") " + v.slice(3, 6);
  if (v.length >= 7) fmt += "-" + v.slice(6, 10);
  return fmt;
}

// Numéro international (comptes clients) : mêmes règles que l'API, séparateurs tolérés
export function isValidIntlPhone(value) {
  return /^\+?[0-9]{8,15}$/.test((value ?? "").replace(/[\s\-.()]/g, ""));
}

// ─── Mot de passe ─────────────────────────────────────────────────────────────

// bcrypt ne prend que 72 octets (une lettre accentuée en compte 2)
export function fitsPasswordLimit(value) {
  return new TextEncoder().encode(value ?? "").length <= 72;
}

const COMMON_PASSWORDS = new Set([
  "password", "123456", "12345678", "azerty", "qwerty", "motdepasse",
  "password1", "abc123", "111111", "123456789", "iloveyou", "admin",
  "letmein", "welcome", "monkey", "dragon", "master", "sunshine",
]);

function hasSequentialChars(value) {
  for (let i = 0; i < value.length - 2; i++) {
    const a = value.charCodeAt(i);
    const b = value.charCodeAt(i + 1);
    const c = value.charCodeAt(i + 2);
    if (b === a + 1 && c === b + 1) return true; // abc, 123
    if (b === a - 1 && c === b - 1) return true; // cba, 321
  }
  return false;
}

function hasRepeatedChars(value) {
  return /(.)\1{2,}/.test(value); // aaa, 111
}

// Retourne "weak" | "medium" | "strong"
export function getPasswordStrength(value) {
  if (!value) return "weak";

  // Pénalités
  if (COMMON_PASSWORDS.has(value.toLowerCase())) return "weak";
  if (value.length < 6) return "weak";
  if (hasRepeatedChars(value)) return "weak";

  let score = 0;
  if (value.length >= 8)  score++;
  if (value.length >= 12) score++;
  if (/[A-Z]/.test(value)) score++;
  if (/[0-9]/.test(value)) score++;
  if (/[^A-Za-z0-9]/.test(value)) score++;
  if (!hasSequentialChars(value)) score++;

  if (score <= 2) return "weak";
  if (score <= 4) return "medium";
  return "strong";
}