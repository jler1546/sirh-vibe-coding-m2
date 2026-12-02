# Synapse 360

Synapse 360 est un SIRH de démonstration développé pour un projet de Master 2. Il couvre le socle RH et la gestion des temps, les entretiens et la performance, ainsi que l’administration du personnel. Tous les jeux de données fournis avec le dépôt sont fictifs.

**Application en ligne :** [synapse360.vercel.app](https://synapse360.vercel.app)

**Prérequis de développement :** Node.js 22.x

> En ligne, la démonstration est en lecture seule. N’y importez pas de données réelles ni de données de test identifiantes.

## Démarrage local

```sh
npm ci
npm run dev
```

Ouvrir [http://localhost:5173](http://localhost:5173). `npm run dev` lance le bac à sable ADP avec des données fictives isolées. Les fichiers créés pendant la démonstration sont conservés dans le stockage local prévu à cet effet, ignoré par Git. Le port par défaut peut être remplacé avec `SYNAPSE_PORT`.

| Commande | Usage |
| --- | --- |
| `npm run dev` | Bac à sable de démonstration isolé |
| `npm run dev:core` | Lancer le Core RH |
| `npm run demo:adp` | Lancer la recette ADP |
| `npm test` | Exécuter les tests automatisés |
| `npm audit` | Vérifier les dépendances |
| `npm run verifier:donnees` | Vérifier le référentiel et les données de démonstration |
| `npm run export:collaborateurs` | Régénérer l’export CSV du référentiel |
| `npm run prepare:core-accounts` | Préparer les comptes locaux fictifs |
| `npm run import:core-roster` | Réimporter le référentiel local — remplace les données locales existantes |

Utilisez uniquement des données fictives en local. Les commandes d’import et de préparation de comptes peuvent modifier le stockage local ; vérifiez leur portée avant de les lancer.

La CI exécute `npm test` et `npm audit` sous Node 22 sur les pull requests, `main` et la branche de recette. Voir [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

## Données et déploiement

En local, les données d’exécution (sessions, comptes de démonstration, imports, documents et photos) sont stockées dans des répertoires locaux ignorés par Git. En ligne, l’application utilise Supabase pour les données persistantes et les espaces de stockage privés. Les clés Supabase et les clés d’envoi d’e-mails doivent rester dans l’environnement serveur ou dans les secrets de l’hébergeur — jamais dans le navigateur ni dans le dépôt.

La configuration Supabase, les migrations et les procédures d’import sont décrites dans [`supabase/README.md`](supabase/README.md). Pour la synchronisation du référentiel depuis le Drive, voir [`automation/README.md`](automation/README.md).

Limites connues de l’hébergement : les fichiers envoyés sont limités à 3 Mo ; les e-mails de test adressés aux domaines fictifs ne sont pas distribués à de vraies personnes.

## Repères dans le code

| Chemin | Rôle |
| --- | --- |
| `server.mjs`, `api/index.mjs` | Serveur local et point d’entrée Vercel |
| `core-auth.mjs`, `staff-policy.mjs` | Sessions, authentification et règles d’accès |
| `core-data.mjs`, `data-source.mjs` | Stockage local, bac à sable et sélection de la source de données |
| `core-rh.html`, `core-rh.js` | Interface Core RH |
| `leave-*.mjs`, `ep-api.mjs`, `ged-api.mjs` | API des absences, entretiens et GED |
| `adp-*.mjs`, `analytics-*.mjs` | Règles ADP et analyses |
| `supabase/migrations/` | Schéma et évolutions de la base |
| `tests/` | Tests automatisés |

## Documentation

- [Recette de l’application](docs/RECETTE-ETAPE-12.md)
- [Environnement de recette](docs/ENVIRONNEMENT-RECETTE.md)
- [Rôles, droits et habilitations](docs/ROLES-DROITS-HABILITATIONS.md)
- [Conformité ADP](docs/CONFORMITE_ADP.md)
- [Analyses Synapse](docs/ANALYSES-SYNAPSE.md)
- [Démonstration ADP](adp/DEMO_SANS_EFFORT.md)
- [Charte de conception](design/CHARTE-UI.md)

## Contribution

Pour une évolution, décrire le besoin et ses critères de validation dans une issue, travailler sur la branche prévue, lancer les tests concernés (`npm test` si la modification touche le comportement applicatif), puis ouvrir une pull request vers `main` avec les résultats réellement observés. Les changements de schéma, d’autorisations et de données communes doivent être coordonnés avec les personnes qui maintiennent les modules concernés.
