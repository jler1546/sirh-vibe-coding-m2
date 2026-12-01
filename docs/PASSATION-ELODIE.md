# Passation — périmètre d'Élodie (connexion, Mon espace, Annuaire, Administration du personnel)

Document de passation pour Hugo, le 1er décembre 2026. Il dit ce qui part dans `main`, comment le vérifier, et quelles branches on peut supprimer ensuite.

## 0. Branche d'aide : `integration/elodie-vf`

À ta demande, une copie de `main` dans laquelle les deux PR sont déjà chargées (#114 puis #115), **sans conflit, 228/228 tests**.

- **Écart avec `main`** : https://github.com/jler1546/sirh-vibe-coding-m2/compare/main...integration/elodie-vf
- **Pour tester l'ensemble en local** : `git checkout integration/elodie-vf && npm test && npm run dev`.

Tant que `main` ne bouge pas, son contenu est identique à la PR #115, qui contient la #114.

**Comparaison déjà faite** : `docs/COMPARAISON-MAIN-VF.md`, et sa version illustrée avec les écrans côte à côte (https://claude.ai/artifact/Auk8azyCv59UxSKLuwEv4y). Verdict : aucun conflit, aucun test retiré, 108/108 vues propres ; chez les collègues, uniquement de l'apparence ou des corrections d'affichage.

**Mise à jour après la PR #116** : `main` (PR #116 : RGPD, import, environnement de recette) a été reprise dans les deux PR. Trois conflits de voisinage, résolus en gardant les deux côtés : `core-auth.mjs` (filtre RGPD de l'annuaire + filtre « Site »), `self-profile.mjs` (fiche archivée non modifiable + contrôle du code postal), `components.css` (styles RGPD + cibles de 44 px). Les deux PR fusionnent de nouveau **sans conflit** ; tests 246/246, recettes navigateur 18/18, 33/33 et 11/11.

**Uniquement sur `integration/elodie-vf` (pas dans les PR #114 et #115)** : Administration → « Annuaire : événements et actualités RH ». Les RH publient, modifient et suppriment les événements et actualités des tuiles de l'Annuaire, avec l'audience (tout le monde, managers et RH, RH seulement) ; chaque action est tracée dans le journal. Lien « Gérer » dans les tuiles, visible des RH seulement. Stockage : `portail-annuaire.json` (local) ou `sirh_app_records` (Supabase), au départ rempli avec les jeux de démonstration. À reprendre dans une PR si l'équipe le valide. Toujours sur cette branche seulement : l'Annuaire n'affiche plus le bloc « Raccourcis de l'annuaire » (nouveaux arrivants, événements, actualités) ; la liste et la fiche sont rééquilibrées (cartes de la fiche sur deux colonnes, liste à la même hauteur). Le bouton « Souhaiter la bienvenue » reste dans la fiche.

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
  - **lot « fun » de fin d'année** (`assets/avatar-options/fun.js`) : 13 options (bonnet de Père Noël, bois de renne, casque à oreilles de chat, lunettes 2027, badge Synapse 360, guirlande lumineuse, pull de Noël, mug de café, pingouin, bonhomme de neige, fonds flocons, orbites Synapse et post-it) et 4 looks prêts à porter ;
  - **lot « culte et bureau »** (`assets/avatar-options/culte.js`) : 16 options (clins d'œil au cinéma dessinés en archétypes, sans nom ni logo : lunettes et écharpe de jeune sorcier, chapeau d'aventurier, bure et sabre lumineux, petit extraterrestre, petit dinosaure, pluie de code, hyperespace, pellicule ; compagnons de bureau : plante, chat sur le clavier, agrafeuse ; pins d'ancienneté 1, 5 et 10 ans) et 7 looks ; les looks de saison passent en tête du studio au bon mois ;
  - comparaison avant/après ;
  - enregistrement partagé : l'avatar se retrouve sur tous les appareils, et deux personnes qui enregistrent en même temps ne s'écrasent plus.
  - **Aucun avatar existant ne change** : les 251 avatars par défaut et les 320 dessins d'options existantes sont identiques à avant (comparaison automatique, refaite après les lots « fun » et « culte » : 682 rendus identiques).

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

1. **Tests automatiques** : `npm test` → **246/246**.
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

## 5. Ménage des branches

### Tout de suite : 11 branches dont tout le contenu est déjà dans `main`

Vérifié le 1er décembre : aucun commit ni aucune modification absents de `main`. La session de Claude ne peut pas supprimer de branche (GitHub refuse), c'est donc à faire par toi, dans GitHub (onglet Branches → corbeille). En cas de besoin, une branche se restaure depuis son dernier commit :

| Branche | Dernier commit |
| --- | --- |
| `Anais-VF-Entretien-et-performance` | `4fd73d0585b1` |
| `Design-ergonomie-charte-graphique` | `cf4072756530` |
| `Gestion-des-temps-(Socle-de-bse)` | `e2361935a070` |
| `feat/accueil-tuiles-par-defaut` | `e31b8effaf61` |
| `feat/annuaire-actions-rh` | `9ba8a9aaa827` |
| `feature/otp-supabase-authentification` | `8e4750839e38` |
| `feature/otp-supabase-authentification-marie` | `3ea6c10817a4` |
| `fix/connexion-fiche-anonymisee` | `4e04398a1330` |
| `fix/filtres-et-proxy` | `4443f4ec21ac` |
| `fix/organigramme-hauteur-fixe` | `57612db6c021` |
| `fix/position-bouton-ajout` | `7d591a318c4c` |

### Après la fusion des PR #114 et #115

| Branche | Pourquoi la garder jusque-là |
| --- | --- |
| `recette/elodie-espace-annuaire-adp`, `design/harmonie-globale-elodie` | Ce sont les branches des PR #114 et #115 : les supprimer fermerait les PR |
| `integration/elodie-vf` | Branche d'aide à la comparaison |
| `test-amélioration-DESIGN-FINAL` | Ma branche design d'origine : son contenu n'arrive dans `main` que par les PR. Tout est repris, sauf deux choses écartées volontairement : l'Organigramme sans cadre (on garde ton cadre fixe, PR #107) et l'ancien « Accueil en tuiles » en test (remplacé par la PR #102) |
| `codex/studio-avatar-looks-memoire`, `codex/catalogue-studio-avatar` | Studio avatar, repris dans la PR #114 ; ChatGPT y travaille encore |

Une fois les deux PR fusionnées, ces 6 branches peuvent toutes être supprimées.

**À voir avec Marie** : `Connexion,-accueil-et-éléments-communs-(CORE-RH-FUSION)` contient un export Word de conversation absent de `main`.

## 6. Volontairement hors périmètre (à décider en équipe)

- **Alertes de fin d'alternance** : règle du module d'alertes. Aucun cas avant juillet 2027.
- **Contact d'urgence** : absent du modèle de données.
- **Studio avatar** : ChatGPT continue d'ajouter des options. Ces ajouts arriveront dans une nouvelle PR, partie de `main` après la fusion de la PR 1.

## 7. Documents utiles

- `docs/RECETTE-PERIMETRE-ELODIE.md` : cahier de recette détaillé, avec les anomalies trouvées et corrigées.
- `tests/recette-perimetre-elodie.test.mjs` : les 22 tests propres à ce périmètre.
- `scripts/recette-*.cjs` : les recettes rejouables dans le navigateur.
