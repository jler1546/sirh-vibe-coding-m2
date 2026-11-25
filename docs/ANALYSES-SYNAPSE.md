# Analyses Synapse (bêta)

Première nouveauté proposée dans **Administration → Nouveautés à tester**. L'administrateur RH pose une question en français. Un agent croise les données du SIRH et répond par des indicateurs, des graphiques et une courte lecture.

La fonction est réservée aux comptes RH qui l'ont activée. Elle est refusée pendant une consultation « en tant que ».

## 1. Nouveautés à tester

| Élément | Où |
|---|---|
| Registre des nouveautés (identifiant, nom, statut `beta` / `bientot` / `livree`, fin de test, responsable) | `preview-features.mjs` |
| Activation, « me prévenir », nouveautés vues (par compte RH) | `data/…/.core-runtime/preview-features.json` |
| Avis des testeurs (note de 1 à 5, commentaire) | `data/…/.core-runtime/preview-feedback.jsonl` |
| Bandeau en haut de la page Administration, illustration dans le style des avatars | `settings-advanced.js`, `preview-illustration.js` |
| Badge « Nouveau » sur l'entrée Administration du menu | `navigation.js` (`previewUnseen` dans `/api/core/context`) |

Règles :
- une nouveauté non activée est invisible pour le compte, et ses API renvoient 403 ;
- une nouveauté passée à `livree` sort du bandeau et devient une fonction normale ;
- l'activation, la désactivation, « me prévenir » et chaque avis sont tracés au journal (module « Administration »).

## 2. Le datalake (`analytics-lake.mjs`)

Lecture seule, reconstruit à la demande, avec un cache de 3 minutes.

| Table | Source | Sensibilité |
|---|---|---|
| collaborateurs | Référentiel | personnelle (salaire : agrégé seulement) |
| absences | Temps & activités (arrêts) | santé (motif médical jamais exposé) |
| conges | Temps & activités | personnelle |
| entretiens, objectifs, competences | Entretiens & performance | personnelle |
| visites | Administration du personnel | santé |
| documents | GED (métadonnées, jamais le contenu) | personnelle |
| arrivees, imports, journal | Collaborateurs, Administration | publique |

**Axes de regroupement :**
- organisation : direction, service, équipe de manager (numérotée, sans le nom du manager), établissement, structure juridique ;
- contrat, classification, sexe, tranche d'âge, ancienneté ;
- situation de la personne : dernier entretien annuel, arrêt de plus de 10 jours, départ dans l'année, visite médicale ;
- mois, compétence.

**Mesures :**
- effectif, personnes ;
- taux d'absentéisme, jours d'arrêt ;
- turnover, départs ;
- entretiens non signés (nombre et part), objectifs atteints, note des compétences ;
- salaire médian, écart salarial femmes-hommes ;
- visites en retard, documents déposés, jours de congés.

L'absentéisme et le turnover réutilisent les formules de `hr-rates.js`.

## 3. Une analyse = un plan validé

```json
{ "title": "…", "dims": ["service", "mois"], "measures": ["taux_absenteisme", "part_entretiens_non_signes"],
  "filters": [{ "dim": "tranche_anciennete", "values": ["Moins de 2 ans"] }], "period": { "months": 6 }, "view": "heatmap" }
```

`validatePlan` refuse :
- tout champ, axe ou mesure inconnu ;
- plus de 3 axes, ou plus d'un axe de temps ou de compétence ;
- un filtre vide ;
- une période de plus de 36 mois ;
- au-delà de 600 groupes à croiser.

Aucune écriture n'est possible.

## 4. L'agent (`analytics-agent.mjs`)

1. **Refus préalable.** Une question qui cite une personne (prénom et nom, nom seul ou matricule) est refusée avant tout appel.
2. **Plan.** L'agent reçoit la question et le dictionnaire des tables. Il ne reçoit aucune donnée.
3. **Exécution.** Le serveur exécute le plan sur le datalake.
4. **Lecture.** L'agent reçoit les seuls résultats agrégés des groupes non masqués. Il rédige 3 à 4 phrases, rappelle qu'une corrélation n'est pas une causalité et propose une question de suite.

**Modèle.** API Claude, appelée côté serveur. La clé se règle dans la variable d'environnement `SYNAPSE_ANALYSES_API_KEY` et le modèle dans `SYNAPSE_ANALYSES_MODEL` (par défaut `claude-sonnet-5-5`). La clé n'est jamais envoyée au navigateur.

**Mode démonstration.** Il s'applique sans clé, et toujours en démo. Les questions proposées ont des plans préparés, et les variantes simples sont comprises par mots-clés. L'écran affiche « Mode démonstration : réponses préparées ».

**Règle des 5 personnes.** Un groupe de moins de 5 personnes est masqué (« < 5 pers. »). C'est aussi le cas quand moins de 5 personnes ont réellement une valeur (notes, salaires, entretiens, objectifs). L'écart salarial femmes-hommes exige au moins 5 personnes de chaque sexe.

## 5. L'écran (`analyses-view.js`)

- **Saisie :** un champ de question, des suggestions cliquables, et la liste « Mes analyses épinglées ».
- **Indicateurs clés :** valeurs globales, groupe le plus haut, corrélation entre les deux premières mesures.
- **Vues** (selon le résultat) : carte de chaleur, barres, courbes avec zone de confiance (moyenne mobile ± écart type), bulles, flux (Sankey), mosaïque, radar, établissements, et toujours une vue **Tableau** équivalente.
- **Interactions :**
  - animations d'entrée ;
  - survol avec mise en évidence de la ligne et de la colonne ;
  - **clic sur un groupe** : zoom dessus (filtre, puis axe suivant : direction → service → équipe) ;
  - filtres retirables.
- **Transparence :** « Lecture de l'agent » et « Comment c'est calculé » (sources, période, groupes masqués, plan JSON).
- **Actions :**
  - Image (PNG) et CSV, tous deux tracés au journal ;
  - Épingler ;
  - Partager : un lien relançable, que le destinataire voit avec ses propres droits.
- **Accessibilité :** la vue Tableau, un résumé textuel lu par les lecteurs d'écran, des couleurs de la charte (thème clair ou sombre) et l'arrêt des animations si `prefers-reduced-motion`.

**Graphiques.** Apache ECharts 5.6.0 (licence Apache 2.0), en copie locale dans `vendor/echarts/`, chargée au premier dépliage du widget, sans CDN. Elle ajoute environ 1 Mo au dépôt.

## 6. Journal des modifications

| Type | Contenu de la ligne |
|---|---|
| `analysis-run` | question, tables utilisées, nombre de groupes agrégés, mode (agent ou démonstration) |
| `analysis-export` | question, format, nombre de groupes ; aucune donnée |
| `preview-toggle`, `preview-feedback` | nouveauté, action ; note et commentaire pour un avis |

Les résultats ne sont jamais écrits au journal.

## 7. Limites de la bêta

- **Sans clé d'API, compréhension limitée.** Seules les questions proposées et leurs variantes simples sont comprises.
- **Pas de départs « prévus ».** Le SIRH ne connaît que les départs passés (12 mois) et les fins de contrat.
- **Pas de vraie carte des établissements.** La vue « Établissements » est un classement en barres : il n'y a que deux sites dans la démo, et aucun fond de carte hors ligne.
- **Vues à conforter.** Les vues sont choisies selon le résultat, et certaines combinaisons (beaucoup de groupes masqués) restent peu lisibles. La vue Tableau fait foi.
- **Mesures par cellule.** Elles sont recalculées à chaque analyse (moins d'une seconde sur la démo de 250 profils).
