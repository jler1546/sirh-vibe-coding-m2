# Connexion Supabase — Synapse360-dev

## État actuel

Le projet Supabase **Synapse360-dev** est un environnement de développement isolé, dans la région Europe (Irlande). Le schéma Core RH et la migration `sexe` ont été appliqués. Le workflow GitHub Actions **#6** a validé puis importé avec succès les 250 dossiers de démonstration. L'application lit encore son référentiel JSON local : cet import ne la raccorde pas à Supabase et ne crée pas de comptes Supabase Auth.

L’entreprise fictive est **SYNAPSE** ; **Synapse360** désigne l’outil SIRH.

Le référentiel métier est le [Fichier collaborateurs SYNAPSE](https://docs.google.com/spreadsheets/d/1yY866bkUstHpOO-wXp-B29cm-9Z4RHxX45QS0RIP57w/edit), onglet `Collaborateurs`. La copie CSV utilisée par le workflow de cette branche doit être confrontée à cette feuille avant un nouvel import.

Pour se connecter, un collaborateur doit être présent, disposer d’un compte actif et avoir un contrat toujours en cours. La date de fin du contrat est vérifiée à chaque demande de connexion et lors de la lecture de la session.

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

## Page de connexion (charte « Ardoise et argile », lot 1)

La page de connexion propose deux onglets : **Mot de passe** et **Code par e-mail**, plus « Mot de passe oublié ? », « Activer mon compte » et « Besoin d’aide ? ». Ce que chaque parcours demande côté serveur :

| Parcours | Fonctionne si | Sinon |
| --- | --- | --- |
| Mot de passe (adresse personnelle vérifiée) | `SYNAPSE_SUPABASE_URL`, `SYNAPSE_SUPABASE_SECRET_KEY`, `SYNAPSE_SUPABASE_PUBLISHABLE_KEY` | Bac à sable (`npm run dev`, Bolt) : comptes locaux fictifs, adresse professionnelle. Ailleurs : connexion refusée (503). |
| Code à 6 chiffres sur un nouvel appareil | Supabase + `SYNAPSE_OTP_EMAIL_API_KEY` et `SYNAPSE_OTP_EMAIL_FROM` (Resend) | Message d’erreur explicite, aucune session. |
| Onglet « Code par e-mail » (sans mot de passe) | Supabase + Resend | Onglet affiché avec une explication, bouton désactivé. |
| Mot de passe oublié | Supabase (lien envoyé par Supabase Auth) | La fenêtre indique de contacter les RH. |
| Activer mon compte | Supabase + Resend | Message explicite dans la fenêtre. |
| Besoin d’aide ? | Toujours : message enregistré côté serveur (`data/…/.core-runtime/support-messages.json`, ignoré par Git) | Envoi par e-mail en plus si `SYNAPSE_SUPPORT_EMAIL_TO` et Resend sont configurés. |

Variables facultatives : `SYNAPSE_SUPPORT_EMAIL_TO` (adresse de l’équipe RH), `SYNAPSE_PUBLIC_URL` (URL publique de l’application, pour le retour après réinitialisation), `SYNAPSE_RESET_LINK_MINUTES` (durée affichée du lien, 60 par défaut). `SYNAPSE_ALLOW_LOCAL_FALLBACK=1` est réservé aux tests automatisés.

### Réglages à faire dans le dashboard Supabase

1. **Authentication › Providers › Email** : fournisseur activé, inscription publique (« Allow new users to sign up ») désactivée.
2. **Authentication › URL Configuration** : *Site URL* = URL publique de l’application ; ajouter `https://<url-publique>/index.html` dans *Redirect URLs* (lien « Mot de passe oublié »).
3. **Authentication › Emails › SMTP** : un service d’envoi personnalisé est recommandé (le service intégré de Supabase est très limité en volume). Le modèle « Reset password » peut être traduit en français.
4. **Durée du lien de réinitialisation** (*Email OTP Expiration*) : 1 heure par défaut ; la maquette prévoit 30 minutes. Si vous la changez, reportez la valeur dans `SYNAPSE_RESET_LINK_MINUTES`.
5. **Table `sirh_employee_private_data`** : chaque collaborateur qui se connecte doit y avoir son `email_personnel` (c’est l’identifiant Supabase Auth). Un compte Auth est créé par le parcours « Activer mon compte ».
