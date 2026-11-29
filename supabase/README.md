# Connexion Supabase — Synapse360-dev

## État actuel

Le projet Supabase **Synapse360-dev** est un environnement de développement isolé, dans la région Europe (Irlande). Le schéma Core RH et la migration `sexe` ont été appliqués. Le workflow GitHub Actions **#6** a validé puis importé avec succès les 250 dossiers de démonstration. L'application lit encore son référentiel JSON local : cet import ne la raccorde pas à Supabase et ne crée pas de comptes Supabase Auth.

L’entreprise fictive est **SYNAPSE** ; **Synapse360** désigne l’outil SIRH.

Pour se connecter, un collaborateur doit être présent, disposer d’un compte actif et avoir un contrat toujours en cours. La date de fin du contrat est vérifiée à chaque demande de connexion et lors de la lecture de la session.

## Fichiers ajoutés

- `supabase/migrations/20261110183000_core_rh_initial_schema.sql` : tables Core RH, séparation annuaire / coordonnées privées / rémunération, soldes datés et protections RLS.
- `scripts/import-supabase-core.mjs` : contrôle et import du fichier enrichi des collaborateurs (effectif variable, 251 fiches à ce jour). Sans `--apply`, il ne fait qu’une simulation à blanc.
- Source de référence : le Google Sheet **Fichier collaborateurs SYNAPSE**, onglet `Collaborateurs`. Le workflow prend l’export RH sans mots de passe `data/adp-demo/referentiel-collaborateurs.csv`. Le raccordement du script à cette feuille est décrit dans [l'automatisation Drive](../automation/README.md).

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
4. Depuis la branche dont le CSV a été synchronisé, lance d’abord la simulation :
   ```sh
   node --env-file=.env.local scripts/import-supabase-core.mjs data/adp-demo/referentiel-collaborateurs.csv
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
| Mot de passe (adresse personnelle vérifiée) | Supabase configuré (3 variables ci-dessous) | Bac à sable (`npm run dev`, Bolt) : comptes locaux fictifs, adresse professionnelle. Ailleurs : connexion refusée (503). |
| Mot de passe + double authentification | Supabase + `two_factor_enabled = true` dans `sirh_employee_private_data` (choisi à l’activation ou dans Mon espace) | `false` : connexion directe. Préférence illisible : le code est exigé par prudence. |
| Onglet « Code par e-mail » (sans mot de passe) | Supabase configuré : le code est envoyé par Supabase Auth avec le SMTP Resend du projet | Onglet affiché avec une explication, bouton désactivé. |
| Mot de passe oublié | Supabase : code à 6 chiffres envoyé par Supabase Auth (modèle « Reset Password »), puis nouveau mot de passe saisi dans la même fenêtre. Fonctionne aussi pour un dossier RH qui n’a pas encore de compte Auth. | La fenêtre indique de contacter les RH. |
| Activer mon compte | Supabase configuré (code envoyé par Supabase Auth), puis choix du mode de connexion | Message explicite dans la fenêtre. |
| Besoin d’aide ? | Toujours : message enregistré côté serveur (`data/…/.core-runtime/support-messages.json`, ignoré par Git) | Envoi par e-mail en plus si `SYNAPSE_SUPPORT_EMAIL_TO` et `SYNAPSE_OTP_EMAIL_*` (Resend) sont configurés. |

**Variables serveur** (fichier `.env` ou secrets de l’hébergeur ; le serveur lit `.env` puis `.env.local` au démarrage, sans écraser une variable déjà définie) :

```env
SYNAPSE_SUPABASE_URL=https://<project-ref>.supabase.co
SYNAPSE_SUPABASE_PUBLISHABLE_KEY=<clé anon / sb_publishable_…>
SYNAPSE_SUPABASE_SECRET_KEY=<clé service_role / sb_secret_…>
```

Équivalents acceptés : `SUPABASE_URL` ou `VITE_SUPABASE_URL` pour l’URL, `SUPABASE_ANON_KEY` ou `VITE_SUPABASE_ANON_KEY` pour la clé publique, `SUPABASE_SECRET_KEY` ou `SUPABASE_SERVICE_ROLE_KEY` pour la clé secrète. La clé secrète n’a volontairement aucun équivalent `VITE_…` : ce préfixe est destiné au navigateur.

**Envoi des codes à 6 chiffres** : par défaut, Supabase Auth génère, envoie (SMTP Resend du projet) et vérifie le code ; le serveur Synapse garde le jeton en attente, 60 secondes entre deux envois et le verrouillage après 5 essais. Pour envoyer les codes par l’API Resend à la place, renseigner `SYNAPSE_OTP_EMAIL_API_KEY` et `SYNAPSE_OTP_EMAIL_FROM` (ou forcer avec `SYNAPSE_OTP_PROVIDER=resend|supabase`).

### Réglages à faire dans le dashboard Supabase

1. **Authentication › Providers › Email** : fournisseur activé, inscription publique (« Allow new users to sign up ») désactivée.
2. **Authentication › URL Configuration** : *Site URL* = URL publique de l’application. Aucun parcours n’utilise de lien de retour : connexion, activation et mot de passe oublié passent tous par un code à 6 chiffres (l’aperçu Bolt n’a pas d’adresse stable).
3. **Authentication › Emails › SMTP** : un service d’envoi personnalisé est recommandé (le service intégré de Supabase est très limité en volume).
4. **Code « Mot de passe oublié » dans l’e-mail** (indispensable) : **Authentication › Emails › Templates › Reset Password** — le modèle par défaut envoie un lien ; il doit afficher le code `{{ .Token }}`. Sujet : `Réinitialisation de votre mot de passe Synapse 360`. Corps :
   ```html
   <h2>Réinitialiser votre mot de passe Synapse 360</h2>
   <p>Saisissez ce code dans la fenêtre « Mot de passe oublié » :</p>
   <p style="font-size:28px;font-weight:700;letter-spacing:6px">{{ .Token }}</p>
   <p>Il expire dans 10 minutes. Si vous n’êtes pas à l’origine de cette demande, ignorez ce message : votre mot de passe reste inchangé.</p>
   ```
5. **Table `sirh_employee_private_data`** : chaque collaborateur qui se connecte doit y avoir son `email_personnel` (c’est l’identifiant Supabase Auth) et la colonne `two_factor_enabled` (migration `20261122014855_add_two_factor_enabled.sql`). Le compte Auth est créé, sans mot de passe, à la première demande de code (« Activer mon compte » ou onglet « Code par e-mail ») pour un dossier RH vérifié.
6. **Code à 6 chiffres dans l’e-mail** (indispensable) : **Authentication › Emails › Templates › Magic Link** — le modèle par défaut envoie un lien ; il doit afficher le code `{{ .Token }}`. Sujet : `Votre code de connexion Synapse 360`. Corps :
   ```html
   <h2>Votre code Synapse 360</h2>
   <p>Saisissez ce code dans Synapse 360 :</p>
   <p style="font-size:28px;font-weight:700;letter-spacing:6px">{{ .Token }}</p>
   <p>Il expire dans quelques minutes. Si vous n’êtes pas à l’origine de cette demande, ignorez ce message.</p>
   ```
   Faire de même pour **Confirm signup** si l’inscription publique est un jour rouverte.
7. **Authentication › Providers › Email** : *Email OTP Length* = **6** (certains projets Supabase sont créés à 8 : les codes reçus ne rentrent alors pas dans les 6 cases). L’écran annonce 5 minutes (10 pour l’activation et le mot de passe oublié) : c’est la limite appliquée par le serveur Synapse ; *Email OTP Expiration* doit être au moins égale.
8. **Authentication › Rate Limits** : avec le SMTP Resend, ajuster *Rate limit for sending emails* au volume attendu (une demande de code = un e-mail).

## Phase 1 de la finalisation Supabase (préparée le 29/11/2026, à appliquer après validation)

À coller une seule fois chacune, dans cet ordre, dans *SQL Editor* :

1. `supabase/migrations/20261129120000_entretiens_performance_schema_supabase.sql` : 9 tables et 3 vues Entretiens & performance.
2. `supabase/migrations/20261129120100_core_rh_complements.sql` : directions, structures juridiques, équipes et 10 colonnes Core RH.
3. `supabase/migrations/20261129120200_modules_connexion_stockage.sql` : 9 tables des autres modules et de la connexion, 3 espaces de stockage privés.

Ne pas appliquer `20261108110952_add_demo_entretiens.sql.sql` ni `20261118100000_entretiens_suppression_anciens_tests.sql` : la migration 1 les remplace sans données de démo obsolètes ni suppression.
