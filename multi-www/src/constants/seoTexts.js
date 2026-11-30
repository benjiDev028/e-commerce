// Textes visés par la recherche Google (achat en ligne à Kinshasa / en RDC).
// ⚠️ Identiques côté serveur : multi-catalog/app/services/seo_service.py
export const DEFAULT_TITLE = "Zariha — Achat en ligne à Kinshasa et en RDC";
export const DEFAULT_DESCRIPTION =
  "Achetez en ligne à Kinshasa et en RDC : mode, beauté, électronique, maison… auprès de boutiques congolaises. Paiement Mobile Money ou carte.";

// Présentation des catégories principales (clé = slug)
export const CATEGORY_INTROS = {
  alimentation: "Épicerie, boissons, produits frais et produits locaux comme le fufu ou la chikwangue : faites vos courses en ligne auprès des commerçants de Kinshasa et de RDC.",
  beaute: "Soins du visage et du corps, maquillage, parfums, mèches et perruques : les produits de beauté des boutiques de Kinshasa et de RDC, à commander en ligne.",
  electronique: "Téléphones, tablettes, ordinateurs, TV, accessoires et énergie solaire : l'électronique des boutiques de Kinshasa et de RDC, à commander en ligne.",
  maison: "Cuisine, vaisselle, décoration et équipement : tout pour la maison, vendu par des boutiques de Kinshasa et de RDC.",
  mode: "Vêtements, pagne et wax, chaussures et accessoires pour femme, homme et enfant : la mode des créateurs et boutiques de Kinshasa et de RDC.",
  sport: "Vêtements, chaussures et équipements de sport, vendus par des boutiques de Kinshasa et de RDC.",
};

export const categoryTitle = (name, parent) =>
  parent ? `${name} (${parent}) en ligne à Kinshasa` : `${name} en ligne à Kinshasa et en RDC`;

export const categoryDescription = (name) =>
  `${name} : achetez en ligne auprès de boutiques de Kinshasa et de RDC sur Zariha. Paiement Mobile Money ou carte, livraison à domicile.`;
