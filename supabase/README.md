# Connexion Supabase — Synapse360-dev

## État actuel

Le projet Supabase **Synapse360-dev** est un environnement de développement isolé, dans la région Europe (Irlande). Le schéma Core RH et la migration `sexe` ont été appliqués. Le workflow GitHub Actions **#6** a validé puis importé avec succès les 250 dossiers de démonstration. L'application lit encore son référentiel JSON local : cet import ne la raccorde pas à Supabase et ne crée pas de comptes Supabase Auth.

L’entreprise fictive est **SYNAPSE** ; **Synapse360** désigne l’outil SIRH.

## Fichiers ajoutés

- `supabase/migrations/20261110183000_core_rh_initial_schema.sql` : tables Core RH, séparation annuaire / coordonnées privées / rémunération, soldes datés et protections RLS.
- `scripts/import-supabase-core.mjs` : contrôle et import du fichier enrichi des collaborateurs (effectif variable, 251 fiches à ce jour). Sans `--apply`, il ne fait qu’une simulation à blanc.
- Source de référence : `01_collaborateurs_ENRICHI_250.csv` dans le dossier Drive `Synapse360_250` (55 colonnes). Apps Script le synchronise vers `data/adp-demo/collaborateurs.csv`, qui est le fichier d'entrée du workflow. L'ancien `data/collaborateurs.csv` à 19 colonnes n'est pas lu par ce workflow.

## Étapes de raccordement

1. Dans Supabase, ouvre **Project Settings → API Keys** (ou **Connect**, selon l’interface) et récupère l’URL du projet ainsi qu’une clé `sb_secret_...` (recommandée). La clé publique `sb_publishable_...` ne donne pas les droits nécessaires à cet import. Si tu n’as que l’ancienne clé JWT `service_role`, le script la prend aussi en charge.
2. Dans une copie locale du dépôt, crée un fichier `.env.local` non versionné avec :
   ```env
   SUPABASE_URL=https://<project-ref>.supabase.co
   SUPABASE_SECRET_KEY=<clé-sb_secret-serveur>
   SYNAPSE_SUPABASE_CONFIRM=Synapse360-dev
   ```
   Pour l’ancienne clé uniquement : utilise `SUPABASE_SERVICE_ROLE_KEY=<clé-service_role>` à la place de `SUPABASE_SECRET_KEY`.
   Ne mets jamais cette clé dans le navigateur, dans une variable `NEXT_PUBLIC_...`, dans le code, dans GitHub, ni dans le journal de prompts. La nouvelle clé `sb_secret_...` est envoyée uniquement en en-tête `apikey` ; l’ancienne clé JWT `service_role` utilise aussi l’en-tête `Authorization`.
3. **Déjà effectué dans Synapse360-dev le 11/11/2026** : schéma Core RH et migration `sexe` appliqués. Vérifie le schéma dans Supabase ; ne relance pas ces migrations sur cet environnement. Pour recréer un environnement de développement vierge, appliquer chaque migration une seule fois, dans l’ordre.
4. Télécharge le CSV enrichi Drive dans la copie locale. Lance d’abord la simulation :
   ```sh
   node --env-file=.env.local scripts/import-supabase-core.mjs ./chemin/01_collaborateurs_ENRICHI_250.csv
   ```
   Le résultat attendu correspond au fichier : 251 lignes à ce jour, 241 présents, 10 sortis, 29 services, 2 établissements et des soldes référencés au 31/10/2026. La simulation n’écrit rien.
5. Après vérification du nom de projet et du résumé, relance avec `--apply` pour autoriser l’écriture. Le script requiert aussi `SYNAPSE_SUPABASE_CONFIRM=Synapse360-dev`. Il effectue des upserts par identifiant ; en cas d’échec partiel, il indique la table en erreur et une relance après correction ne crée pas de doublons.

## Accès et limites de cette étape

Le script écrit avec une clé serveur, qui contourne les règles RLS. Il ne doit donc être lancé que depuis un environnement de confiance, sur le projet de développement. L’application ne doit pas encore lire cette base : avant cela, il faut ajouter les contrôles serveur issus de la matrice de droits, notamment la séparation de certains comptes RH_ADMIN pour les rémunérations et l’administration complète.

Cet import concerne uniquement les données Core RH. Il ne crée pas les comptes Auth et ne déclenche aucun e-mail. L’inscription publique reste fermée. Les coordonnées et salaires de démonstration proviennent d’un jeu fictif ; ne pas les remplacer par des données réelles.
