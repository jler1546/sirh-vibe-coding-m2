# Environnement de recette Synapse 360

Un déploiement distinct de la production, relié à une **copie** de la base ne contenant que des données fictives.
Les recettes (import CSV, RGPD, indicateurs…) s'y font sans risque pour la production.

| | Production | Recette |
|---|---|---|
| Adresse | synapse360.vercel.app (branche `main`) | prévisualisation Vercel de la branche `recette` |
| Base Supabase | projet `kkdsvdwwohynoraqkqez` | projet Supabase **séparé** (copie) |
| E-mails | envoyés aux destinataires | détournés vers une boîte de test, sinon non envoyés |
| Repère visuel | — | bandeau « ENVIRONNEMENT DE RECETTE » sur toutes les pages, onglet « [RECETTE] … » |

## Garde-fous (dans le code)

- `SYNAPSE_ENV=recette` active le mode recette (`recette-env.mjs`).
- **Base** : si `SYNAPSE_SUPABASE_URL` pointe sur la production (`kkdsvdwwohynoraqkqez`, ou la liste
  `SYNAPSE_PRODUCTION_SUPABASE_REFS`), le serveur refuse **toutes** les requêtes (erreur 503). Aucune donnée ne peut
  donc être lue ni écrite en production depuis la recette.
- **E-mails** : codes de connexion, e-mails RGPD et « Besoin d'aide ? » partent uniquement vers
  `SYNAPSE_RECETTE_EMAIL_TO`, avec l'objet préfixé « [RECETTE] » et le destinataire prévu en clair. Sans cette
  variable, rien n'est envoyé (e-mail RGPD simulé, code de connexion indisponible). Les codes passent toujours par le
  serveur, jamais par Supabase Auth.
- **Bandeau** sur chaque page servie, et titre d'onglet préfixé.

## Mise en place (une seule fois)

1. **Créer le projet Supabase de recette** (compte Supabase de l'équipe, offre gratuite) : nom « Synapse360-recette »,
   région Europe. Noter sa référence (sous-domaine de `https://<ref>.supabase.co`), la clé publique et la clé secrète.
2. **Créer le schéma** : dans l'éditeur SQL du projet, exécuter dans l'ordre les fichiers de `supabase/migrations/`
   (ou `supabase db push` avec la CLI Supabase reliée à ce projet).
3. **Créer la branche `recette`** depuis `main` et la pousser sur GitHub.
4. **Vercel → Settings → Environment Variables**, environnement *Preview*, **branche `recette` uniquement** :
   - `SYNAPSE_ENV` = `recette`
   - `SYNAPSE_SUPABASE_URL` = `https://<ref-recette>.supabase.co`
   - `SYNAPSE_SUPABASE_PUBLISHABLE_KEY` et `SYNAPSE_SUPABASE_SECRET_KEY` = clés du projet de **recette**
   - `SYNAPSE_RECETTE_EMAIL_TO` = boîte de test de l'équipe (facultatif)
   - les variables Resend (`SYNAPSE_OTP_EMAIL_API_KEY`, `SYNAPSE_OTP_EMAIL_FROM`) si l'on veut recevoir les codes.
   Les variables de production restent attachées à *Production* uniquement.
5. **Charger les données fictives** (étape suivante), puis redéployer la branche `recette`.

## Réinitialiser la base avant chaque recette

```bash
SYNAPSE_ENV=recette \
SYNAPSE_SUPABASE_URL=https://<ref-recette>.supabase.co \
SYNAPSE_SUPABASE_SECRET_KEY=<clé secrète de recette> \
SYNAPSE_RECETTE_CONFIRM=<ref-recette> \
npm run recette:reset -- --apply
```

Sans `--apply`, le script affiche seulement ce qu'il ferait. Il refuse de s'exécuter si `SYNAPSE_ENV` n'est pas
`recette`, si l'adresse est celle de la production, ou si `SYNAPSE_RECETTE_CONFIRM` ne reprend pas la référence du
projet visé. Il vide les tables (sauf l'organisation), puis recharge `data/adp-demo/collaborateurs.csv`, les entretiens,
les congés, les visites médicales et les référentiels. La GED repart vide.

## Faire une recette

1. Réinitialiser la base (ci-dessus).
2. Mettre `main` à jour dans `recette` (fusion de `main` dans `recette`), attendre le déploiement Vercel.
3. Ouvrir l'adresse de prévisualisation de la branche `recette` : le bandeau orange doit être visible.
4. Dérouler la fiche de recette ; les fiches de test peuvent être créées et effacées librement.
