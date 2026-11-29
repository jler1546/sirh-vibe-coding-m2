-- NE PAS APPLIQUER (décision du 29/11/2026) : remplacée par 20261129120000_entretiens_performance_schema_supabase.sql.
/*
# Nettoyage des anciens entretiens de test (à valider avant exécution)

Les 3 entretiens de la migration 20261108110229 ont été construits sur l'ancien fichier
collaborateurs-test.csv (100 profils). Dans le Fichier collaborateurs SYNAPSE, les identifiants
1001, 1003 et 1004 désignent d'autres personnes : compétences et évaluateurs sont faux.
La suppression en cascade retire aussi leurs compétences, objectifs et notifications.

Les entretiens du mode démo (DEMO-01 / DEMO-02) sont conservés.

Les fichiers data/.performance-reviews.json et data/.performance-potentiels.json du dépôt sont
remplacés par data/entretiens/05_entretiens.csv et data/entretiens/09_potentiels.csv.
Ils ont été supprimés : l'application lit désormais data/entretiens/ via entretiens-store.mjs.
*/
DELETE FROM entretiens WHERE id IN (
  '00000000-0000-4000-8000-000000000101',
  '00000000-0000-4000-8000-000000000102',
  '00000000-0000-4000-8000-000000000103'
);
