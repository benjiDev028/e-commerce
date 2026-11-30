// Erreurs d'API → message clair pour l'utilisateur, en français.
// Les services renvoient leurs messages métier en français ; ce module couvre
// le reste : réseau, session, validation champ par champ, quotas, pannes, et
// tout message technique ou en anglais qui passerait encore.

// Validation (422) : libellé du champ concerné
const FIELD_LABELS = {
  email: "Adresse e-mail",
  phone_number: "Numéro de téléphone",
  phone: "Numéro de téléphone",
  first_name: "Prénom",
  last_name: "Nom",
  password: "Mot de passe",
  new_password: "Nouveau mot de passe",
  code: "Code",
  street: "Rue",
  number: "Numéro",
  city: "Ville",
  commune: "Commune",
  province: "Province",
  postal_code: "Code postal",
  title: "Titre",
  description: "Description",
  price: "Prix",
  stock: "Stock",
  qty: "Quantité",
  quantity: "Quantité",
  amount: "Montant",
  name: "Nom",
  rating: "Note",
  comment: "Commentaire",
  operator: "Opérateur",
  card_type: "Type de carte",
  reason: "Motif",
};

// Contraintes pydantic les plus courantes → texte lisible
function constraintText(item) {
  const ctx = item?.ctx ?? {};
  switch (item?.type) {
    case "missing": return "est obligatoire";
    case "string_too_short": return ctx.min_length > 1 ? `doit contenir au moins ${ctx.min_length} caractères` : "est obligatoire";
    case "string_too_long": return `ne doit pas dépasser ${ctx.max_length} caractères`;
    case "greater_than": return `doit être supérieur à ${ctx.gt}`;
    case "greater_than_equal": return `doit être au moins ${ctx.ge}`;
    case "less_than_equal": return `ne doit pas dépasser ${ctx.le}`;
    case "int_parsing":
    case "decimal_parsing":
    case "float_parsing": return "doit être un nombre";
    case "value_error":
    default: return "est invalide";
  }
}

function fieldMessage(item) {
  // Messages déjà rédigés en français côté API (« Value error, Numéro invalide… »)
  const msg = item?.msg ?? "";
  if (msg.startsWith("Value error, ")) return msg.slice("Value error, ".length);
  const field = item?.loc?.[item.loc.length - 1];
  const label = FIELD_LABELS[field];
  return label ? `${label} : ${constraintText(item)}.` : "Une information saisie est invalide.";
}

// Message déjà destiné à l'utilisateur (français) ? Sinon on ne l'affiche pas tel quel.
const FRENCH_HINT = /[éèêàâùûçôîœ]|\b(le|la|les|des|du|une?|vous|votre|vos|est|pas|aucun|impossible|introuvable|déjà|commande|panier|produit|boutique|paiement|compte|connexion|invalide|incorrecte?|passe)\b/i;

export function isUserFacing(detail) {
  return typeof detail === "string" && detail.length > 0 && detail.length < 300 && FRENCH_HINT.test(detail);
}

export function apiErrorMessage(error, fallback = "Une erreur est survenue. Réessayez.") {
  if (!error) return null;
  if (!error.response) {
    return error.code === "ECONNABORTED"
      ? "Le serveur met trop de temps à répondre. Réessayez dans un instant."
      : "Connexion impossible. Vérifiez votre connexion internet.";
  }

  const { status } = error.response;
  const detail = error.response.data?.detail;

  if (Array.isArray(detail)) return [...new Set(detail.map(fieldMessage))].join(" ");
  if (isUserFacing(detail)) return detail;

  if (status === 401) return "Votre session a expiré. Reconnectez-vous pour continuer.";
  if (status === 403) return "Vous n'avez pas l'autorisation d'effectuer cette action.";
  if (status === 404) return "Élément introuvable : il a peut-être été supprimé.";
  if (status === 413) return "Fichier trop volumineux.";
  if (status === 429) return "Trop de tentatives. Patientez une minute puis réessayez.";
  if (status >= 500) return "Le service est momentanément indisponible. Réessayez dans un instant.";
  return fallback;
}
