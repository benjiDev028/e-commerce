# Zariha — marketplace multi-vendeurs

Zariha permet à des vendeurs d'ouvrir leur boutique et à des clients d'acheter dans plusieurs boutiques à la fois, avec paiement en ligne.

## Fonctionnalités clés

- **Multi-vendeurs** : candidature vendeur avec pièce d'identité, approbation par le propriétaire de la plateforme, fermeture de boutique avec anonymisation des comptes.
- **Panier et commandes par boutique** : un panier découpé par vendeur. C'est la boutique qui confirme la commande, avec un rappel à 24 h et une alerte admin à 48 h.
- **Paiement MaishaPay** par carte Visa (mobile money en préparation) : liens de paiement, webhooks, en USD.
- **Remboursements** : demande sous 7 jours, décision par l'admin.
- **Frais de service client** : taux versionnés que l'admin programme à l'avance sans redéployer. Les frais sont figés sur chaque commande, pour que les factures et les remboursements restent justes, et affichés clairement au panier et au paiement.
- **Tableaux de bord** propriétaire, admin et vendeur, factures, notifications par e-mail et SMS, alertes de baisse de prix sur les favoris.

## Architecture

| Service | Rôle |
| --- | --- |
| `multi-user` | Comptes, authentification JWT, adresses, favoris |
| `multi-tenant` | Boutiques, candidatures vendeurs |
| `multi-catalog` | Catégories, produits, images, prix client |
| `multi-cart` | Paniers client et invité, découpés par boutique |
| `multi-order` | Commandes, factures, remboursements |
| `multi-payment` | Intégration MaishaPay, frais de service |
| `multi-notification` | E-mails et SMS, consommateurs RabbitMQ |
| `multi-www` | Front React (sans TypeScript) |

**Stack :** Python 3.12, FastAPI, SQLAlchemy 2, Alembic, PostgreSQL, RabbitMQ, Redis, React 19, Tailwind, Docker Compose, GitHub Actions, Nginx.
