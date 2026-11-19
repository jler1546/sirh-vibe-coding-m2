/*
# Chargement des données Entretiens & performance (psql), depuis la racine du dépôt

À lancer APRÈS les migrations 20261118100000 (suppression des anciens tests) et
20261118100100 (compléments de schéma), sur la base de développement uniquement :

  psql "$DATABASE_URL" -f scripts/entretiens/chargement_psql.sql

Les CSV sont dans data/entretiens/. Données fictives (donnee_test = true).

Ordre imposé par les clés étrangères : référentiels → campagnes → entretiens → compétences
→ objectifs → suivis → potentiels → notifications.
Le contrôle « 3 à 5 objectifs / 100 % » est suspendu pendant le chargement (les objectifs sont
chargés après les entretiens), puis réactivé. Les cellules vides deviennent NULL.
Avec l'import CSV du tableau de bord Supabase : respecter le même ordre et désactiver/réactiver
le trigger avec les deux ALTER TABLE ci-dessous dans l'éditeur SQL.
*/
BEGIN;
ALTER TABLE entretiens DISABLE TRIGGER entretiens_controle_objectifs_trg;
\copy echelle_evaluation (libelle, valeur, colonne_9box, description) FROM 'data/entretiens/02_echelle_evaluation.csv' WITH (FORMAT csv, HEADER true)
\copy referentiel_competences (libelle, domaine, nb_collaborateurs, libelle_harmonise_propose) FROM 'data/entretiens/03_referentiel_competences.csv' WITH (FORMAT csv, HEADER true)
\copy campagnes (id, nom, type, annee, date_debut, date_cloture, population_type, population_valeurs, statut, cree_par, date_creation, donnee_test) FROM 'data/entretiens/04_campagnes.csv' WITH (FORMAT csv, HEADER true)
\copy entretiens (id, campagne_id, collaborateur_id, evaluateur_id, type, annee, statut, date_prevue, date_entretien, bilan_manager, bilan_collaborateur, souhaits_evolution, evaluation_globale, commentaire_collaborateur, approuve_par_collaborateur, finalise_par_manager, date_creation, date_soumission, date_approbation_collaborateur, date_finalisation_manager, date_signature, document_pdf_ref, donnee_test) FROM 'data/entretiens/05_entretiens.csv' WITH (FORMAT csv, HEADER true)
\copy entretien_competences (id, entretien_id, ordre, competence, note, commentaire_manager, commentaire_collaborateur) FROM 'data/entretiens/06_entretien_competences.csv' WITH (FORMAT csv, HEADER true)
\copy entretien_objectifs (id, entretien_id, ordre, libelle, indicateur, echeance, poids, statut_suivi, commentaire_suivi, date_derniere_maj) FROM 'data/entretiens/07_entretien_objectifs.csv' WITH (FORMAT csv, HEADER true)
\copy objectif_suivis (id, objectif_id, ancien_statut, nouveau_statut, commentaire, auteur_id, auteur_role, date_maj, donnee_test) FROM 'data/entretiens/08_objectif_suivis.csv' WITH (FORMAT csv, HEADER true)
\copy potentiels (collaborateur_id, potentiel, defini_par, date_evaluation, commentaire, donnee_test) FROM 'data/entretiens/09_potentiels.csv' WITH (FORMAT csv, HEADER true)
\copy entretien_notifications (id, type, destinataire_id, entretien_id, campagne_id, message, created_at, lu_at) FROM 'data/entretiens/10_entretien_notifications.csv' WITH (FORMAT csv, HEADER true)
ALTER TABLE entretiens ENABLE TRIGGER entretiens_controle_objectifs_trg;
COMMIT;
