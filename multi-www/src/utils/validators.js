// ─── Mot de passe ─────────────────────────────────────────────────────────────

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