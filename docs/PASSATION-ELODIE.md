# Passation — périmètre d'Élodie (connexion, Mon espace, Annuaire, Administration du personnel)

Document de passation pour Hugo, le 1er décembre 2026. Il dit ce qui part dans `main`, comment le vérifier, et quelles branches on peut supprimer ensuite.

## 1. Deux PR, dans cet ordre

| Ordre | PR | Contenu | Pour la démo |
| --- | --- | --- | --- |
| **1** | `recette/elodie-espace-annuaire-adp` → `main` | Mes 4 parties, finalisées et corrigées, avec le studio avatar enrichi | **Indispensable** |
| **2** | `design/harmonie-globale-elodie` → `main` | Le reste de mon design, appliqué à toute l'application (couleurs, arrondis, harmonie des pages des autres modules) | Confort visuel ; touche les modules de chacun : à regarder ensemble |

La PR 2 contient la PR 1. Après la fusion de la 1, elle ne montre plus que le design global.

## 2. Ce que contient la PR 1

### Connexion
- La page « Activer mon accès » a enfin la mise en forme de la connexion (elle s'affichait sans style).

### Mon espace
- Le bloc « Mes raccourcis » revient : demande RH, absences, documents, entretiens, équipe, annuaire, plus des tuiles selon le rôle.
- Les messages de confirmation restent lisibles.
- Le code postal est contrôlé (5 chiffres en France).
- **Studio avatar** (travail fait avec ChatGPT, vérifié) :
  - **184 nouvelles options** (coiffures, vêtements, accessoires, animaux, motifs…) ;
  - comparaison avant/après ;
  - enregistrement partagé : l'avatar se retrouve sur tous les appareils, et deux personnes qui enregistrent en même temps ne s'écrasent plus.
  - **Aucun avatar existant ne change** : les 251 avatars par défaut et les 320 dessins d'options existantes sont identiques à avant (comparaison automatique).

### Annuaire
- Fiche au graphisme vert de ma version design.
- Filtres Direction et Site.
- Message utile quand la liste est vide.
- Le lien « Entretiens et performance » est fonctionnel.
- Vues Liste et Cartes, onglets Profil, Équipe et Intégration, parcours d'arrivée à cocher.
- Actions RH reprises de `main` (PR #110).

### Administration du personnel et GED
- Poste de travail RH, dossiers et taux de complétion juste.
- 21 modèles de documents.
- Envois groupés fiabilisés (double clic, confirmation de l'e-mail).
- Dépôt, remplacement, retrait, visibilité des documents.
- Alertes et visites médicales.
- L'archivage automatique ne peut plus effacer de documents.

### Harmonie graphique
- Limitée à ces pages (`harmonie-espace-annuaire-adp.css`), vérifiée par un test.

### Fichiers partagés avec d'autres modules
Cinq petits ajustements, **sans changement visible chez les autres** :
- `ui-kit.js` : confirmations ;
- `board.js` : focus clavier ;
- 3 lignes dans les Entretiens (à faire relire par Anaïs) ;
- `core-auth.mjs` : site de travail dans l'annuaire ;
- `ged-api.mjs` : archivage sûr.

## 3. Vérifier avant de fusionner

1. **Tests automatiques** : `npm test` → **228/228**.
2. **Recette dans le navigateur** : lancer `npm run dev`, puis :

| Script | Ce qu'il vérifie | Résultat |
| --- | --- | --- |
| `node scripts/recette-adp.cjs` | Dossier, GED, fiche et historique, lien d'activation, génération, visite médicale, poste RH | 18/18 |
| `node scripts/recette-envois-groupes.cjs` | Envois groupés de bout en bout | 33/33 |
| `node scripts/recette-annuaire-avatar.cjs` | Annuaire (cartes, onglets, parcours d'arrivée) et studio avatar | 11/11 |

   Ces scripts ne fonctionnent qu'en local, sur des données fictives. Les autres parcours ont aussi été joués : connexion 16/16, activation 12/12, Mon espace 27/27, raccourcis 31/31, Annuaire 24/24, recette groupée 38/38, affichage 48/48.
3. **Sécurité Supabase** (éditeur SQL, 2 minutes) :
   ```sql
   -- Attendu : true partout
   select relname, relrowsecurity from pg_class
   where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'sirh_%' order by 1;
   -- Attendu : aucune ligne
   select grantee, table_name, privilege_type from information_schema.role_table_grants
   where table_schema = 'public' and grantee in ('anon', 'authenticated');
   ```

## 4. Vérifier après la fusion, sur Vercel (10 minutes, prêt pour la démo)

Avec un vrai compte RH, puis un compte collaborateur :

| Page | À vérifier |
| --- | --- |
| Connexion | Mot de passe ; bascule clair/sombre ; « Activer mon accès » mis en forme (créer un lien depuis une fiche) |
| Mon espace | Bandeau « Bonjour », **Mes raccourcis** (chaque tuile ouvre sa page), demande de mise à jour des coordonnées avec message de confirmation, studio avatar (nouvelles options, enregistrer, recharger sur un autre navigateur) |
| Annuaire | Recherche, filtres Site et Direction, vues Liste et Cartes, fiche verte, onglets Profil / Équipe / Intégration, « Entretiens et performance » |
| Administration du personnel | Poste de travail RH (6 tuiles), un dossier à 100 %, générer une attestation, ouvrir « Envois groupés » jusqu'à la liste nominative (sans générer en production), alertes |

En ligne, le mode **Démo** est en lecture seule : `/api/adp/visites` y répond 403, volontairement (données de santé).

## 5. Ménage des branches, une fois les PR fusionnées

Tout mon travail sera dans `main`. On peut supprimer :

| Branche | Pourquoi on peut la supprimer |
| --- | --- |
| `recette/elodie-espace-annuaire-adp` | Fusionnée (PR 1) |
| `design/harmonie-globale-elodie` | Fusionnée (PR 2) |
| `test-amélioration-DESIGN-FINAL` | Ma branche de travail design. Tout est repris, sauf deux choses écartées volontairement : l'Organigramme sans cadre (on garde le cadre fixe de la PR #107) et l'ancien « Accueil en tuiles » en test (remplacé par la PR #102) |
| `codex/studio-avatar-looks-memoire`, `codex/catalogue-studio-avatar` | Travail ChatGPT sur le studio avatar, entièrement repris dans la PR 1 |
| `feature/otp-supabase-authentification`, `feature/otp-supabase-authentification-marie` | Déjà entièrement dans `main` |
| `Design-ergonomie-charte-graphique` | Ses 8 commits sont déjà dans `main` sous une autre forme |
| `Anais-VF-Entretien-et-performance`, `Gestion-des-temps-(Socle-de-bse)`, `feat/accueil-tuiles-par-defaut`, `feat/annuaire-actions-rh`, `fix/…` | Déjà entièrement dans `main` |
| `Connexion,-accueil-et-éléments-communs-(CORE-RH-FUSION)` | **À voir avec Marie** : contient un export Word de conversation absent de `main` |

## 6. Volontairement hors périmètre (à décider en équipe)

- **Alertes de fin d'alternance** : règle du module d'alertes. Aucun cas avant juillet 2027.
- **Contact d'urgence** : absent du modèle de données.
- **Studio avatar** : ChatGPT continue d'ajouter des options. Ces ajouts arriveront dans une nouvelle PR, partie de `main` après la fusion de la PR 1.

## 7. Documents utiles

- `docs/RECETTE-PERIMETRE-ELODIE.md` : cahier de recette détaillé, avec les anomalies trouvées et corrigées.
- `tests/recette-perimetre-elodie.test.mjs` : les 22 tests propres à ce périmètre.
- `scripts/recette-*.cjs` : les recettes rejouables dans le navigateur.
