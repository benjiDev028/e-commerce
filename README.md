# Zariha — marketplace multi-vendeurs

> **EN:** Zariha is a multi-vendor marketplace built solo since March 2026: a React front end and 7 FastAPI microservices (one PostgreSQL database each, RabbitMQ events, Redis cache), shipped through per-service CI/CD to separate QA and production environments. Payments go through MaishaPay, with refunds and versioned client service fees.

Zariha permet à des vendeurs d'ouvrir leur boutique et à des clients d'acheter dans plusieurs boutiques à la fois, avec paiement en ligne. Je la conçois, la développe et l'exploite seul, du serveur à l'interface, jusqu'au déploiement.

## Fonctionnalités clés

- **Multi-vendeurs** : candidature vendeur avec pièce d'identité, approbation par le propriétaire de la plateforme, fermeture de boutique avec anonymisation des comptes.
- **Panier et commandes par boutique** : un panier découpé par vendeur. C'est la boutique qui confirme la commande, avec un rappel à 24 h et une alerte admin à 48 h.
- **Paiement MaishaPay** par carte Visa (mobile money en préparation) : liens de paiement, webhooks, en USD.
- **Remboursements** : demande sous 7 jours, décision par l'admin.
- **Frais de service client** : taux versionnés que l'admin programme à l'avance sans redéployer. Les frais sont figés sur chaque commande, pour que les factures et les remboursements restent justes, et affichés clairement au panier et au paiement.
- **Tableaux de bord** propriétaire, admin et vendeur, factures, notifications par e-mail et SMS, alertes de baisse de prix sur les favoris.

## Architecture

```
                 React 19 (Nginx)
                        │
    ┌───────┬───────┬───┴───┬───────┬────────┬──────────────┐
  user   tenant  catalog   cart   order   payment   notification (+ worker)
    │       │       │       │       │        │              │
    └── une base PostgreSQL par service ─────┘              │
                        │                                   │
           RabbitMQ (événements entre services) ────────────┘
           Redis (cache)
```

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

## Côté production

- **CI/CD par service** (GitHub Actions) : build, test de démarrage (smoke test), image publiée sur GHCR puis déploiement. La branche `release/*` part en QA, et `master` en production seulement après validation manuelle.
- **Environnements QA et prod séparés** sur VPS, avec HTTPS derrière un Nginx d'entrée.
- **Migrations Alembic** appliquées automatiquement au démarrage.
- **Sauvegardes** des bases avec test de restauration (`scripts/backup-db.sh`, `scripts/test-restore.sh`).
- **Tests de charge** avec Locust, lancés sur le serveur : 400 visiteurs simultanés pour un p95 de 120 ms, aucune erreur jusqu'à 800 visiteurs (`load_test/`).
- **Test de paiement de bout en bout** en QA (`scripts/qa_payment_e2e.py`) en plus des tests unitaires pytest de chaque service.

## Comment je travaille avec l'IA

Je développe avec Claude Code comme avec un développeur à qui je délègue l'exécution, pas les décisions. Avant chaque chantier, l'agent récapitule le besoin et son plan, et c'est moi qui tranche les choix d'affaires. Le travail est découpé en petites étapes, chacune avec ses tests et son commit, puis validé à la main en QA avant d'aller en production. Un vrai paiement en QA a par exemple montré que le fournisseur prenait 4 % au lieu des 3,5 % configurés, une erreur qu'aucun test unitaire ne pouvait voir.

## Démarrage rapide

Prérequis : Docker et Docker Compose v2.

```bash
git clone https://github.com/benjiDev028/e-commerce.git
cd e-commerce
docker compose up -d --build
```

Le front tourne sur http://localhost:3000. Les ports des API, les routes, Postman, les bases de données et le dépannage sont détaillés dans [docs/dev-setup.md](docs/dev-setup.md).

## Documentation

- [Guide développeur](docs/dev-setup.md) : installation locale, routes, dépannage
- [Déploiement](docs/deploy.md)
- [Environnement QA](docs/qa.md)
- [Intégration MaishaPay](docs/maishapay-integration.md)
- [Sauvegardes](docs/backups.md)
