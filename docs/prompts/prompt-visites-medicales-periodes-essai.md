# Prompt : visites médicales et périodes d'essai, saisie au dossier, historique, alertes communes

Reprends Synapse 360 dans le dépôt `jler1546/sirh-vibe-coding-m2`, sur la branche **`environnement-recette---NE-PAS-SUPPRIMER`**.
Vérifie que cette branche est bien sélectionnée avant toute modification. Ne crée pas de nouvelle branche.

---

## 0. Cadre de travail (obligatoire)

1. Lis d'abord `README.md`, `BOLT-PROMPT.md`, `CLAUDE.md`, `navigation.js`, `design/CHARTE-UI.md` et `tokens.css`, puis les fichiers cités dans ce prompt.
2. Installe et lance le projet comme d'habitude : `npm ci`, `npm run import:core-roster`, `npm run prepare:core-accounts`, `npm run dev`.
3. **Commence par un plan, sans modifier aucun fichier.** Le plan donne :
   - les fichiers modifiés et les fichiers créés ;
   - pour chaque fichier existant modifié, ce qui change et pourquoi ;
   - la façon de rester compatible avec les données déjà enregistrées ;
   - les tests ajoutés.
   Attends ma validation avant de coder.
4. **Ne casse rien de l'existant.** Restent intacts :
   - la connexion (OTP Supabase, e-mail et mot de passe) ;
   - le suivi des décisions (fins de CDD, de stage et d'essai) ;
   - l'onglet « Visites médicales » ;
   - les tuiles de l'accueil ;
   - la cloche ;
   - les exports CSV et Excel ;
   - l'historique de la fiche.
   Les modifications de fichiers existants sont limitées au strict nécessaire. **Les formats d'API et de stockage actuels restent lisibles** : on ajoute des champs, on n'en retire pas et on n'en renomme pas.
5. Charte « Ardoise et argile » : couleurs uniquement par les jetons `--color-*`, police Instrument Sans, aucune couleur en dur. Vérifie chaque écran modifié dans les deux thèmes (clair-vif et sombre-vif).
6. **Droits vérifiés côté serveur** pour chaque nouvelle action, pas seulement dans l'interface.
7. Pas de données réelles. Ne modifie pas `data/adp-demo/collaborateurs.csv` (données partagées). Les données de démonstration vont dans un fichier séparé ou dans le stockage d'exécution.
8. Travaille **en deux lots, l'un après l'autre**. Lot A : visites médicales. Lot B : périodes d'essai. Fais une pause pour validation entre les deux.

---

## 1. L'existant (à réutiliser, pas à réécrire)

### Visites médicales
- `adp-medical.mjs` :
  - `readVisits` et `updateVisits` gèrent le stockage dans `adp-visites.json`, ou dans le stockage JSON Supabase via `roster-store.mjs` ;
  - `saveVisit` garde **une seule visite par collaborateur** (la saisie écrase la précédente) ;
  - `listVisits` calcule l'échéance (périodique = +60 mois) et le statut (`overdue`, `upcoming` à 90 jours ou moins, `ok`, `missing`).
- Types actuels : `embauche`, `périodique`, `reprise`. Valeur de repli lue dans la fiche importée : `date_derniere_visite_medicale`, `type_visite_medicale`.
- API dans `server.mjs` : `GET` et `POST /api/adp/visites`, exports `/api/adp/visites.csv` et `/api/adp/visites.xlsx` (`adp-medical-export.mjs`). Réservée au RH.
- Écran dans `core-rh.js`, fonction `buildMedicales`, et `core-rh.html` :
  - onglet Administration du personnel → « Visites médicales » ;
  - fenêtre `#med-dialog` avec date, type et prochaine échéance facultative.
- Remontée actuelle : tuile « Visites médicales » de `accueil-tuiles.js` seulement. **Les visites ne passent pas par le moteur d'alertes commun.**

### Périodes d'essai
- `periodeEssaiAlertService.js` :
  - calcule la fin d'essai **uniquement pour les CDI**, à partir de `date_embauche` et de la classification (Employé 2 mois, TAM 3, Cadre 4, dans `alert-config.js`) ;
  - lit `date_fin_essai_renouvelee` et `date_confirmation_essai`.
- Suivi des décisions dans `alert-decision-rules.js` et `alert-decisions.mjs` :
  - décisions confirmer, renouveler ou rompre ;
  - délai de prévenance, renouvellement unique, durée maximale ;
  - le manager propose, la RH valide, puis la fiche est mise à jour (`self-profile.mjs`, `ALERT_DECISION_FIELDS`).
- Écriture en base dans `supabase-roster-write.mjs` (table `sirh_employment_details`).
- Moteur d'alertes commun :
  - `alert-services.js` : `computeAllAlerts`, `alertResponse`, avec les types `finContrat`, `periodeEssai`, `anciennete` ;
  - `alert-common.js` : `makeAlert`, `computeUrgence`, `sortedUnique`.
- Cloche : `notifications-api.mjs`, fonction `contractItems`, avec relances à J-30, J-15 et J-7 (`ALERT_CONFIG.decision.reminders`).
- Fiche administrative dans `core-rh.js` : `openDossier(id, section)`, `renderDetail`, blocs `fiche-block`, bouton « Historique ». Aujourd'hui, la fiche n'affiche que « Fin d'essai simulée (source CSV) ».

---

## 2. Lot A : visites médicales

### A1. Saisie depuis le dossier collaborateur
- Dans la fiche administrative (Administration du personnel → Dossiers), ajoute un bloc **« Suivi médical »**, visible et modifiable **par le RH uniquement**. Il contient :
  - le type de suivi du collaborateur ;
  - la prochaine échéance et son statut, avec le même libellé et le même code couleur que l'onglet Visites médicales ;
  - l'historique des visites ;
  - un bouton **« Ajouter une visite »**.
- **Réutilise la même fenêtre de saisie** que l'onglet Visites médicales, en l'enrichissant (voir A3). Pas de deuxième formulaire.
- Rends `openDossier(id, 'medical')` possible pour qu'une alerte ouvre directement ce bloc.
- La ligne de l'onglet « Visites médicales » garde son bouton « Saisir / Modifier » et ajoute un lien « Voir le dossier ».

### A2. Historique des visites
- Une saisie **ajoute** une visite au lieu d'écraser la précédente. Chaque visite contient :
  - `id`, `empId`, `type`, `statut` (`planifiée` ou `réalisée`), `datePrevue`, `dateRealisee` ;
  - `avis`, facultatif : `sans-objet`, `apte`, `apte-amenagements`, `inapte` ;
  - `amenagements`, facultatif, en texte court ;
  - `serviceSante`, facultatif ;
  - `nextDateManuelle`, facultative ;
  - `createdAt`, `createdBy`, `updatedAt`, `updatedBy`.
- **Compatibilité** :
  - l'ancien format (une entrée `{empId, date, type, nextDate}` par personne) doit être lu et converti à la volée en une visite réalisée ;
  - la valeur de repli de la fiche importée reste utilisée si rien n'a été saisi ;
  - le `POST /api/adp/visites` actuel continue de fonctionner (il crée une visite réalisée).
- Ajoute la **modification** et la **suppression** d'une visite (RH uniquement), tracées dans le journal existant (`audit-log.mjs` ou l'historique de fiche, selon ce qui est déjà utilisé).
- `GET /api/adp/visites` garde **exactement les mêmes champs** par ligne (`empId, nom, prenom, poste, date, type, nextDate, days, status`) et peut en ajouter (`suivi`, `planned`, `count`). Les exports restent identiques et peuvent gagner une colonne « Type de suivi ».
- Nouvelle route pour l'historique d'une personne, par exemple `GET /api/adp/visites/:empId`, plus des routes de modification et de suppression. **Droits vérifiés côté serveur.**

### A3. Types de visite
Garde les clés existantes et ajoute les nouvelles :

| Clé | Libellé |
|---|---|
| `embauche` (existant) | Visite d'information et de prévention (VIP) initiale |
| `périodique` (existant) | VIP périodique |
| `reprise` (existant) | Visite de reprise |
| `pre-reprise` | Visite de pré-reprise |
| `mi-carriere` | Visite de mi-carrière |
| `demande` | Visite à la demande (salarié, employeur ou médecin) |
| `aptitude` | Examen médical d'aptitude (suivi individuel renforcé) |
| `intermediaire` | Visite intermédiaire (suivi individuel renforcé) |

Dans la fenêtre de saisie, propose seulement les types cohérents avec le type de suivi du collaborateur. Par exemple, `aptitude` et `intermediaire` ne sont proposés qu'en suivi renforcé.

### A4. Périodicité selon le type de suivi
- Nouveau champ par collaborateur : **type de suivi**, avec les valeurs `simple` (par défaut), `adapte` (travail de nuit, travailleur handicapé, pension d'invalidité, femme enceinte ou allaitante…) et `renforce` (postes à risques particuliers). Il est modifiable depuis le bloc « Suivi médical ».
- Le stocker **sans modifier le schéma existant** : dans le même stockage que les visites (par exemple une entrée `suivis` dans `adp-visites.json`), ou dans un nouveau champ ajouté au référentiel si c'est la pratique du projet. Le plan doit le justifier.
- Règles dans **`alert-config.js`**, nouvelle clé `medical`. Ce sont des valeurs paramétrables, **à faire valider par l'équipe RH**, pas codées dans la logique :
  - suivi simple : prochaine VIP au plus tard **60 mois** après la dernière VIP (`embauche` ou `périodique`) ;
  - suivi adapté : au plus tard **36 mois** ;
  - suivi renforcé : examen d'aptitude au plus tard **48 mois** après le précédent, avec une **visite intermédiaire au plus tard 24 mois** après l'examen. L'échéance retenue est la plus proche des deux ;
  - VIP initiale : dans les **3 mois** suivant l'embauche, en l'absence de visite (en suivi renforcé, l'examen d'aptitude doit avoir lieu **avant** l'affectation) ;
  - visite de reprise, de pré-reprise et à la demande : elles **ne décalent pas** l'échéance périodique ;
  - mi-carrière : une alerte d'information l'année des **45 ans**, sauf autre âge prévu par accord de branche (paramétrable), si aucune visite de mi-carrière n'est enregistrée ;
  - une échéance saisie à la main (`nextDateManuelle`) est prioritaire sur le calcul.
- `listVisits` utilise ces règles. Le +60 mois actuel reste le comportement du suivi `simple`, ce qui garantit la non-régression.

### A5. Remontée dans les alertes communes et dans la cloche
- Crée **`visiteMedicaleAlertService.js`** sur le modèle de `periodeEssaiAlertService.js` : `computeAlerts(salaries, today, visits)` renvoie des alertes de type **`visiteMedicale`** au format de `makeAlert`. La fonction est pure et testable, sans lecture de fichier.
- Branche-le dans `alert-services.js` :
  - `computeAllAlerts` reçoit un paramètre **facultatif** `visits` ; sans lui, le comportement est **identique** à aujourd'hui ;
  - `alertResponse` et la validation du filtre `type` dans `server.mjs` acceptent `visiteMedicale` ;
  - ajoute le libellé dans `ALERT_TYPE_LABELS` : « Visite médicale ».
- **Retards** : aujourd'hui, `computeUrgence` renvoie `null` quand l'échéance est dépassée. Pour les visites, une échéance dépassée **reste une alerte rouge** avec `retard: true` jusqu'à ce qu'une visite soit réalisée. Ne change pas ce comportement pour les autres types.
- Une visite **planifiée** avant l'échéance passe l'alerte en « planifiée le JJ/MM » (orange au plus). Une visite **réalisée** fait disparaître l'alerte partout.
- **Pas de circuit de décision** manager → RH pour les visites. L'action proposée est « Planifier » ou « Saisir la visite », qui ouvre `openDossier(id, 'medical')`.
- **Cloche** (`notifications-api.mjs`) :
  - pour le RH : un élément « N visites médicales à organiser, dont X en retard », avec relances aux paliers de `ALERT_CONFIG.decision.reminders` et lien vers l'onglet Visites médicales ;
  - pour le manager : seulement les échéances de son équipe (« visite à prévoir pour… »), **sans avis ni aménagement détaillé**, et sans lien vers l'onglet RH.
- Mets à jour l'onglet **Alertes** d'Administration du personnel (filtre « Visites médicales », colonnes Type de suivi, Dernière visite, Échéance, Jours) et la tuile **« Alertes »** de l'accueil RH. La tuile « Visites médicales » garde son contenu ; vérifie que ses compteurs restent identiques à ceux de l'onglet.

### A6. Confidentialité
- **Aucune donnée médicale** (diagnostic, pathologie, traitement, motif d'arrêt). Seulement des dates, des types, l'avis et les aménagements de poste.
- RH : lecture et écriture. Manager : échéance et statut de son équipe, plus les aménagements de poste. Collaborateur : rien de nouveau dans ce lot.
- Mets à jour `rgpd-policy.js` si les durées de conservation ou les champs y sont listés, et l'anonymisation dans `settings-admin.mjs`, qui doit aussi effacer l'historique des visites de la personne anonymisée.

---

## 3. Lot B : périodes d'essai (même logique)

### B1. Saisie depuis le dossier collaborateur
- Dans la fiche administrative, ajoute un bloc **« Période d'essai »** (RH : lecture et écriture ; manager direct : lecture). Il affiche :
  - le type de contrat et la catégorie ;
  - la date de début (date d'embauche par défaut) ;
  - la durée ;
  - la fin initiale, la fin après renouvellement ;
  - la date limite de décision et le délai de prévenance (`decisionDeadline`) ;
  - le statut : En cours · Renouvelée · Confirmée · Rompue · Terminée sans décision · Sans période d'essai.
- Actions RH : « Modifier la période d'essai » (durée contractuelle, sans période d'essai), « Confirmer », « Renouveler », « Mettre fin ».
- **Confirmer, renouveler et mettre fin passent obligatoirement par les règles et l'enregistrement du suivi des décisions existant** (`alert-decision-rules.js`, `alert-decisions.mjs`) : renouvellement unique, durée maximale, délai de prévenance, ouverture des démarches de sortie en cas de rupture. Pas de second chemin d'écriture.
- Rends `openDossier(id, 'essai')` possible pour qu'une alerte ouvre ce bloc.

### B2. Historique
- Le bloc affiche une **frise** : début, renouvellement (date, nouvelle fin, auteur), confirmation, rupture, modifications de durée, propositions du manager et validations du RH.
- Elle est construite à partir des enregistrements existants (`alert-decisions.mjs`, journal de la fiche) plus les nouveaux événements. **Rien ne s'écrase** : chaque changement est une entrée datée, avec son auteur.

### B3. Autres cas de période d'essai
Le calcul ne couvre que les CDI. Ajoute, avec des valeurs paramétrables dans `alert-config.js` (`probation`) **à faire valider par l'équipe RH** :
- **CDI** : règles actuelles. Ajoute la catégorie **« Ouvrier »**, traitée comme « Employé » (2 mois, 4 mois au maximum), car `normalizedCategory` ne la reconnaît pas aujourd'hui.
- **CDD** : 1 jour par semaine de contrat, avec un plafond de **2 semaines** si le contrat dure 6 mois ou moins, et de **1 mois** au-delà. Sans renouvellement.
- **Contrat d'apprentissage** : rupture libre pendant les **45 premiers jours**, consécutifs ou non, de formation pratique en entreprise. À traiter comme une échéance d'information.
- **Contrat de professionnalisation** : mêmes règles que le CDD ou le CDI correspondant.
- **Stage** : pas de période d'essai, aucune alerte.
- **Durée contractuelle** : si une durée est saisie dans la fiche, elle prime sur la durée par défaut, dans la limite des maximums. Au-delà, le message est bloquant, comme pour le renouvellement aujourd'hui.
- **Sans période d'essai** (case à cocher) : aucune alerte.
- Stocke les nouveaux champs (`duree_essai_contractuelle`, `unite_duree_essai`, `sans_periode_essai`) **comme les champs d'essai existants**, c'est-à-dire avec le mapping de `supabase-roster-write.mjs` et la lecture de `supabase-roster.mjs`. Si une colonne manque, prévois une **migration additive** (`supabase/migrations/…`, uniquement `ADD COLUMN IF NOT EXISTS`, sans toucher aux colonnes existantes) et signale-la dans le plan.

### B4. Remontée dans les alertes et dans la cloche
- `periodeEssaiAlertService.computeAlerts` couvre les nouveaux cas. Les alertes CDI calculées aujourd'hui doivent rester **identiques** (test de non-régression sur les données de démonstration).
- **Fin d'essai dépassée sans décision** : aujourd'hui, l'alerte disparaît le jour de l'échéance. Ajoute une alerte d'information « Période d'essai terminée sans décision : confirmer au dossier », visible par le RH jusqu'à l'enregistrement de la confirmation.
- Les alertes continuent de passer par le suivi des décisions (manager → RH), l'onglet Alertes, la tuile « Fins d'essai » de l'accueil, la tuile « Alertes » et la cloche (`contractItems`). Vérifie que chacune les affiche, y compris pour les CDD et les apprentis.
- Mon espace : la carte « nouvel arrivant » (fin de période d'essai) continue d'afficher la bonne date pour les nouveaux cas.

---

## 4. Tests

- Lance `npm test` **avant** de commencer et note les tests déjà en échec. Aucun nouveau test ne doit échouer à la fin.
- Ajoute des tests `node --test` dans `tests/` :
  - **visites** :
    - conversion de l'ancien format ;
    - ajout sans écrasement ;
    - calcul de l'échéance pour chaque type de suivi ;
    - VIP initiale à 3 mois ;
    - mi-carrière ;
    - échéance manuelle prioritaire ;
    - alertes `visiteMedicale` (seuils, retard, planifiée, réalisée) ;
    - droits (manager refusé en écriture, ne voit ni l'avis ni l'historique détaillé) ;
  - **essai** :
    - CDI inchangé (non-régression) ;
    - catégorie Ouvrier ;
    - CDD de 3 mois et de 8 mois ;
    - apprentissage ;
    - stage sans alerte ;
    - durée contractuelle et plafond ;
    - sans période d'essai ;
    - terminée sans décision ;
  - **moteur commun** : `computeAllAlerts` sans le paramètre `visits` renvoie exactement le même résultat qu'avant ;
  - **cloche** : éléments RH et manager pour les visites.
- Fais tourner en particulier `visites-export`, `alert-decisions`, `notification-services`, `otp-supabase`, `personal-space` et `rgpd-archivage`.
- Teste à la main les parcours RH, manager et collaborateur, dans les deux thèmes, sur ordinateur et sur téléphone.

---

## 5. Données de démonstration

Ajoute, sans modifier `data/adp-demo/collaborateurs.csv`, quelques cas pour la recette :
- **visites** :
  - une VIP en retard ;
  - une à J-20 ;
  - une visite planifiée ;
  - un suivi adapté ;
  - un suivi renforcé avec une visite intermédiaire due ;
  - un nouvel embauché sans VIP depuis plus de 3 mois ;
  - une personne de 45 ans sans visite de mi-carrière ;
- **essai** :
  - un CDI à J-10 ;
  - un CDD de 4 mois ;
  - un apprenti ;
  - un essai terminé sans décision ;
  - un essai renouvelé.

---

## 6. Critères d'acceptation

- [ ] Le RH saisit, modifie et supprime une visite **depuis le dossier** et depuis l'onglet Visites médicales. C'est la même fenêtre, et les deux affichent les mêmes données.
- [ ] L'historique conserve toutes les visites ; les anciennes données restent visibles après la mise à jour.
- [ ] Les 8 types de visite sont disponibles selon le type de suivi.
- [ ] L'échéance suit le type de suivi (60, 36, 48 et 24 mois), et le suivi simple donne le même résultat qu'avant.
- [ ] Les visites apparaissent dans l'onglet Alertes, la tuile Alertes, la tuile Visites médicales et la cloche. Les compteurs sont cohérents partout et sans doublon.
- [ ] Une visite réalisée fait disparaître l'alerte partout ; une visite en retard reste rouge.
- [ ] Le RH gère la période d'essai depuis le dossier, avec la frise complète ; confirmer, renouveler et mettre fin respectent les règles existantes.
- [ ] Les CDD, les apprentis et la catégorie Ouvrier ont leurs alertes ; un stage ou un contrat « sans période d'essai » n'en a pas.
- [ ] Les alertes d'essai CDI existantes sont inchangées.
- [ ] Le manager ne voit que son équipe et jamais l'avis médical ; les droits sont vérifiés côté serveur.
- [ ] Connexion OTP, accueil, Mon espace, suivi des décisions et exports fonctionnent comme avant.
- [ ] `npm test` : aucun nouvel échec.

---

## 7. Restitution attendue

À la fin de chaque lot, indique :
- les fichiers modifiés et créés ;
- les tests réellement exécutés et leurs résultats ;
- les limites restantes et les règles à faire valider par l'équipe RH.

Documente le prompt et les résultats dans le journal des échanges du projet.

Commence par le plan (section 0.3) et attends ma validation.
