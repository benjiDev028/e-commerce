# Environnement de test (QA)

Copie complète de l'application, isolée de la production, pour valider le code avant de le livrer.

| | QA | Production |
|---|---|---|
| Site | http://217.77.6.90:9105 | http://217.77.6.90:9005 |
| API | ports 9100 à 9106 | ports 9000 à 9006 |
| Branche | `release/1.0.0-dev` | `master` |
| Images | `ghcr.io/benjidev028/multi-*:qa` | `…:latest` |
| Dossier serveur | `/opt/e-commerce-qa` | `/opt/e-commerce` |
| Fichier compose | `docker-compose.qa.yml` (généré) | `docker-compose.prod.yml` |

## Circuit

1. Push sur `release/1.0.0-dev` → le CI construit les images `:qa` et les déploie sur le QA.
2. Validation sur le QA.
3. Fusion dans `master` → le CI déploie en production.

La production ne reçoit plus rien sans validation sur le QA.

## Isolation

- Bases, RabbitMQ, Redis, volumes et réseau propres au QA (projet compose `multi-qa`).
- Secrets propres au QA (JWT, clés internes) : un jeton du QA n'ouvre rien en production.
- Les conteneurs s'appellent `multi_qa_*` ; leurs noms de production (`multi_catalog_api`…)
  sont des alias limités au réseau QA, donc les fichiers `.env` gardent les mêmes adresses internes.
- Paiements MaishaPay en mode test ; e-mails tous redirigés (`EMAIL_REDIRECT_TO`, objet
  « [QA → destinataire réel] ») ; SMS seulement journalisés ; pages jamais référencées
  (`SEO_INDEXABLE=false`, robots.txt « Disallow: / ») ; bandeau « ENVIRONNEMENT DE TEST » sur le site.
- Un seul processus par service (économie de ressources sur le serveur partagé).

## Maintenance

- Après toute modification de `docker-compose.prod.yml` : `python3 scripts/gen_qa_compose.py`,
  puis copier `docker-compose.qa.yml` dans `/opt/e-commerce-qa` (le CI ne copie pas les fichiers compose).
- Les fichiers `.env.*` du QA sont dans `/opt/e-commerce-qa` (droits 600), dérivés de ceux de la
  production avec des secrets régénérés.
