# Connexion Supabase — Synapse360-dev

## État actuel

Le projet Supabase **Synapse360-dev** est un environnement de développement isolé, dans la région Europe (Irlande). La branche CORE-RH-FUSION contient le schéma et le script d’import, mais **la migration n’a pas été appliquée** et l’application continue à lire son référentiel JSON local. Aucun compte Supabase Auth, e-mail ou donnée n’a été créé dans la base.

L’entreprise fictive est **SYNAPSE** ; **Synapse360** désigne l’outil SIRH.

## Fichiers ajoutés

- `supabase/migrations/20261110183000_core_rh_initial_schema.sql` : tables Core RH, séparation annuaire / coordonnées privées / rémunération, soldes datés et protections RLS.
- `scripts/import-supabase-core.mjs` : contrôle et import du fichier enrichi des collaborateurs (effectif variable, 251 fiches à ce jour). Sans `--apply`, il ne fait qu’une simulation à blanc.
- Source prévue : `01_collaborateurs_ENRICHI_250.csv` dans le dossier Drive `Synapse360_250`. Le CSV minimal à 19 colonnes ne transporte pas les statuts et coordonnées supplémentaires.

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
3. Dans Supabase **SQL Editor**, ouvre le fichier de migration ci-dessus depuis GitHub, vérifie son contenu puis exécute-le sur le projet **Synapse360-dev**. Cela crée les tables ; cela ne charge aucun profil.
4. Télécharge le CSV enrichi Drive dans la copie locale. Lance d’abord la simulation :
   ```sh
   node --env-file=.env.local scripts/import-supabase-core.mjs ./chemin/01_collaborateurs_ENRICHI_250.csv
   ```
   Le résultat attendu correspond au fichier : 251 lignes à ce jour, 241 présents, 10 sortis, 29 services, 2 établissements et des soldes référencés au 31/10/2026. La simulation n’écrit rien.
5. Après vérification du nom de projet et du résumé, relance avec `--apply` pour autoriser l’écriture. Le script requiert aussi `SYNAPSE_SUPABASE_CONFIRM=Synapse360-dev`. Il effectue des upserts par identifiant ; en cas d’échec partiel, il indique la table en erreur et une relance après correction ne crée pas de doublons.

## Accès et limites de cette étape

Le script écrit avec une clé serveur, qui contourne les règles RLS. Il ne doit donc être lancé que depuis un environnement de confiance, sur le projet de développement. L’application ne doit pas encore lire cette base : avant cela, il faut ajouter les contrôles serveur issus de la matrice de droits, notamment la séparation de certains comptes RH_ADMIN pour les rémunérations et l’administration complète.

Cet import concerne uniquement les données Core RH. Il ne crée pas les comptes Auth et ne déclenche aucun e-mail. L’inscription publique reste fermée. Les coordonnées et salaires de démonstration proviennent d’un jeu fictif ; ne pas les remplacer par des données réelles.
