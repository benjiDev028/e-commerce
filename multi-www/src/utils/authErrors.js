// Messages d'erreur de l'API utilisateurs (en anglais ou techniques) → texte client.
import { apiErrorMessage, isUserFacing } from "./apiErrors";

const MESSAGES = {
  "Invalid credentials": "E-mail ou mot de passe incorrect.",
  "Email already exists": "Un compte existe déjà avec cette adresse e-mail.",
  "Invalid code": "Code incorrect. Vérifiez le code reçu par e-mail.",
  "Code expired": "Ce code a expiré. Demandez-en un nouveau.",
  "Code already used": "Ce code a déjà été utilisé. Demandez-en un nouveau.",
  "User not found": "Compte introuvable.",
  "Verification notification could not be sent": "L'envoi du code a échoué. Réessayez dans un instant.",
  "Code could not be sent": "L'envoi du code a échoué. Réessayez dans un instant.",
  "Password must be at least 8 characters": "Le mot de passe doit contenir au moins 8 caractères.",
};

// Erreurs de validation (422) : un message par champ
const FIELD_MESSAGES = {
  email: "Adresse e-mail invalide.",
  phone_number: "Numéro de téléphone invalide : chiffres uniquement, ex. +243 81 234 5678.",
  first_name: "Prénom trop long (50 caractères maximum).",
  last_name: "Nom trop long (50 caractères maximum).",
  password: "Mot de passe invalide (8 caractères minimum).",
  new_password: "Mot de passe invalide (8 caractères minimum).",
  code: "Code invalide.",
};

function fieldMessage(item) {
  // Messages déjà rédigés en français côté API (« Value error, Mot de passe trop long… »)
  const custom = item?.msg?.startsWith("Value error, ") ? item.msg.slice("Value error, ".length) : null;
  if (custom) return custom;
  const field = item?.loc?.[item.loc.length - 1];
  return FIELD_MESSAGES[field] ?? "Une information saisie est invalide.";
}

export function authErrorMessage(error, fallback = "Une erreur est survenue. Réessayez.") {
  if (!error) return null;
  if (!error.response) return "Connexion impossible. Vérifiez votre connexion internet.";
  if (error.response.status === 429) return "Trop de tentatives. Patientez une minute puis réessayez.";

  const detail = error.response.data?.detail;
  if (Array.isArray(detail)) return [...new Set(detail.map(fieldMessage))].join(" ");
  if (typeof detail === "string" && MESSAGES[detail]) return MESSAGES[detail];
  // Message inconnu : affiché s'il est rédigé pour l'utilisateur, sinon message générique
  return apiErrorMessage(error, fallback);
}

// Formulaire de connexion / bouton Google : un 401 n'y est jamais une « session expirée ».
// Identifiants refusés → motif de l'API (ou fallback) ; 401 sur l'appel suivant
// (profil lu juste après la connexion) → invitation à réessayer.
export function loginErrorMessage(error, fallback) {
  if (error?.response?.status !== 401) return authErrorMessage(error, fallback);
  const detail = error.response.data?.detail;
  if (!/\/auth\/(login|google)/.test(error.config?.url ?? "")) return "La connexion n'a pas abouti. Réessayez.";
  if (typeof detail === "string" && MESSAGES[detail]) return MESSAGES[detail];
  return isUserFacing(detail) ? detail : fallback;
}
