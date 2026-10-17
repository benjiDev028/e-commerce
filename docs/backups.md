# Sauvegardes

Ce qui est sauvegardé : les 7 bases Postgres (`pg_dump -Fc`) et les fichiers envoyés
(photos produits, logos, pièces d'identité des vendeurs).

| Où | Quoi | Conservation |
|---|---|---|
| VPS `/opt/backups/prod` | chaque nuit à 02:30 | 14 jours |
| VPS `/opt/backups/qa` | chaque nuit à 03:15 | 3 jours |
| PC `~/zariha-backups/prod` | `scripts/pull-backups.sh` | 30 jours |

La copie sur le PC est la seule qui survit à une panne du VPS : lancer `pull-backups.sh`
au moins une fois par semaine.

## Installation (une fois, depuis le PC)

```bash
./scripts/install-backups.sh        # scripts + cron sur le VPS, puis une sauvegarde QA de test
```

## Vérifier

```bash
ssh benjivps@217.77.6.90 'tail -20 /opt/backups/backup-prod.log; ls /opt/backups/prod'
```

Une ligne `ÉCHEC` dans le log = une base ou un dossier non sauvegardé ce jour-là.

## Restaurer

Sur le VPS (arrête les API concernées, remplace les données, demande de taper `RESTAURER`) :

```bash
ENV=qa /opt/backups/bin/restore-db.sh --list
ENV=qa /opt/backups/bin/restore-db.sh 2026-10-16_0315              # tout
ENV=qa /opt/backups/bin/restore-db.sh 2026-10-16_0315 order payment # bases choisies
```

Depuis la copie du PC : la renvoyer d'abord dans `/opt/backups/prod/` (`scp -r`).

Tester une restauration sur la QA de temps en temps : une sauvegarde jamais restaurée
n'est pas une sauvegarde vérifiée.
