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

// ─── Mot de passe ─────────────────────────────────────────────────────────────

// Retourne "weak" | "medium" | "strong"
export function getPasswordStrength(value) {
  let strength = 0;
  if (value.length >= 8) strength++;
  if (value.length >= 12) strength++;
  if (/[A-Z]/.test(value) && /[0-9]/.test(value)) strength++;
  if (/[^A-Za-z0-9]/.test(value)) strength++;
  if (strength <= 1) return "weak";
  if (strength <= 2) return "medium";
  return "strong";
}