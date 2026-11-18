# Données du module C — Entretiens & performance

Jeu de données **fictif** (`donnee_test = true`) qui couvre les manques du cahier des charges (§7) :
campagnes, suivi des objectifs, historique des objectifs, potentiel 9-box, échelle d'évaluation à 5 niveaux,
relances et notifications.

- **Source :** Google Sheet « Fichier collaborateurs SYNAPSE » (251 collaborateurs). Les `id_collaborateur`
  et `id_manager` du Sheet relient chaque entretien à son collaborateur, à son évaluateur et à l'équipe.
- **Date de référence :** 18/11/2026 (les campagnes 2026 sont en cours à cette date).
- **Statut :** à valider par l'équipe. Les migrations ne sont pas appliquées sur Supabase et le code de
  l'application n'est pas encore branché sur ces tables.

> Attention : `data/adp-demo/collaborateurs.csv` n'a pas encore été mis à jour depuis le Sheet. Il contient
> d'autres rattachements managers, d'autres compétences et pas le collaborateur 1251. Tant que ce fichier n'est
> pas resynchronisé, les données ci-dessous ne correspondent pas aux équipes affichées par l'application.

## Fichiers

| Fichier | Table | Lignes | Exigence du CDC |
|---|---|---|---|
| `02_echelle_evaluation.csv` | `echelle_evaluation` | 5 | §7.2 section 5, §7.5 (axe performance de la 9-box) |
| `03_referentiel_competences.csv` | `referentiel_competences` | 147 | Libellés issus de `competences_cles`, doublons probables signalés |
| `04_campagnes.csv` | `campagnes` | 6 | §7.1 campagnes |
| `05_entretiens.csv` | `entretiens` | 1 085 | §7.1 à §7.3 |
| `06_entretien_competences.csv` | `entretien_competences` | 4 340 | §7.2 section 2 |
| `07_entretien_objectifs.csv` | `entretien_objectifs` | 2 464 | §7.2 section 3, §7.4 suivi |
| `08_objectif_suivis.csv` | `objectif_suivis` | 3 559 | §7.4 historique des mises à jour |
| `09_potentiels.csv` | `potentiels` | 195 | §7.5 potentiel défini par RH_ADMIN |
| `10_entretien_notifications.csv` | `entretien_notifications` | 262 | §7.1 relances, §7.3 notifications |

Structure et règles : `supabase/migrations/20261118100100_entretiens_performance_complements.sql`.
Suppression des 3 anciens entretiens de test (construits sur l'ancien fichier de 100 profils) :
`supabase/migrations/20261118100000_entretiens_suppression_anciens_tests.sql`.

Format : UTF-8, séparateur virgule, dates `AAAA-MM-JJ`, horodatages ISO (UTC), booléens `true`/`false`,
cellule vide = valeur absente.

## Campagnes

| Campagne | Période | Population | Statut |
|---|---|---|---|
| Entretien annuel 2023, 2024, 2025 | novembre → mi-décembre | CDI, CDD, Alternance | Clôturée |
| Entretien mi-année 2026 | 01/06 → 10/07/2026 | Tous | Clôturée |
| Entretien professionnel 2026 | 14/09 → 31/12/2026 | Directions DCOM et DOPS | En cours |
| Entretien annuel 2026 | 05/10 → 18/12/2026 | CDI, CDD, Alternance | En cours |

## Règles de génération

1. **Évaluateur** = `id_manager` du Sheet, pour 100 % des entretiens des campagnes en cours. Pour 2023-2025,
   quand le manager actuel n'était pas encore en poste, c'est le N+2 qui évalue (53 entretiens sur 1 085).
2. L'organigramme et les compétences actuels sont utilisés aussi pour les années passées : le Sheet ne contient
   pas d'historique.
3. **Population :** embauché avant le début de la campagne et présent jusqu'à la clôture. Le DG, sans manager,
   est exclu. Les personnes sorties sont exclues des campagnes en cours.
4. **Objectifs N+1** pour les entretiens annuels uniquement : 3 à 5 objectifs, somme des poids = 100 %.
5. **Évaluation globale** sur l'échelle du CDC. Elle varie d'au plus un niveau d'une année à l'autre.
   L'entretien professionnel n'a pas d'évaluation globale.
6. **Potentiel** saisi par 1002 (Responsable développement RH) le 20/01/2026. Celui de 1002 est saisi par le DRH 1012.
7. **9-box :** X = dernière évaluation d'un entretien annuel signé (1 = Insuffisant ou À améliorer,
   2 = Atteint, 3 = Dépasse les attentes ou Exceptionnel), Y = potentiel.

Règles contrôlées en base (triggers) : pas de passage en « Soumis » ou « Signé » sans 3 à 5 objectifs totalisant
100 %, entretien signé non modifiable, historique automatique des objectifs.

## Charger les données (base de développement)

1. Appliquer les deux migrations ci-dessus, dans l'ordre.
2. Depuis la racine du dépôt : `psql "$DATABASE_URL" -f scripts/entretiens/chargement_psql.sql`

Avec l'import CSV du tableau de bord Supabase, charger les fichiers dans l'ordre de leur numéro, après avoir
désactivé le trigger `entretiens_controle_objectifs_trg`, puis le réactiver (voir `scripts/entretiens/chargement_psql.sql`).

## Régénérer après une évolution du Sheet

    python3 -I scripts/entretiens/generer_donnees_entretiens.py sheet /tmp/entretiens

Relire le résultat (classeur `relecture_entretiens_performance.xlsx` et `controles.txt` produits dans le dossier
de sortie), puis copier les CSV 02 à 10 dans `data/entretiens/`. Chaque personne a sa propre graine aléatoire :
modifier une ligne du Sheet ne change que les données de cette personne. Script Python : il ne s'exécute pas
dans Bolt.

## Points à arbitrer

- Resynchroniser `data/adp-demo/collaborateurs.csv` depuis le Sheet. Cela concerne aussi les modules GTA et ADP :
  les soldes CP et RTT sont vides dans le Sheet.
- Doublons de compétences à harmoniser dans le Sheet (colonne `libelle_harmonise_propose`).
- `data/.performance-reviews.json` et `data/.performance-potentiels.json` sont remplacés par ces données, mais
  `performance-api.mjs` les lit encore : à retirer lors du branchement du code.
