-- NE PAS APPLIQUER (décision du 29/11/2026) : remplacée par 20261129120000_entretiens_performance_schema_supabase.sql.
/*
# Entretiens de démonstration pour le mode démo

1. Données
- Deux entretiens fictifs rattachés au collaborateur DEMO-01 (Camille Exemple, profil démo COLLABORATEUR).
  - Un entretien annuel 2026 au statut « Soumis » (soumis par le manager DEMO-02).
  - Un entretien mi-année 2026 au statut « En cours ».
- Compétences associées à chaque entretien.
- Objectifs associés à l'entretien soumis.
- Une notification non lue pour l'entretien soumis.

2. Sécurité
- Aucun changement de schéma, RLS ou privilège : les tables existent déjà.
- Identifiants fixes et INSERT ... ON CONFLICT DO NOTHING pour rejouabilité.

3. Notes
- Le mode démo utilise les comptes DEMO-01 (COLLABORATEUR) et DEMO-02 (MANAGER).
- Ces données rendent l'historique des entretiens visible dans l'espace collaborateur en démo.
*/

INSERT INTO entretiens (id, collaborateur_id, evaluateur_id, type, annee, statut, bilan_manager, bilan_collaborateur, souhaits_evolution, evaluation_globale, approuve_par_collaborateur, finalise_par_manager, date_creation, date_soumission, donnee_test)
VALUES
  ('00000000-0000-4000-8000-000000000201', 'DEMO-01', 'DEMO-02', 'Annuel', 2026, 'Soumis', '[TEST] Bonne implication sur les projets de l''année. Belle progression sur la gestion documentaire. À renforcer sur la coordination transverse.', null, null, 'Atteint', false, true, '2026-09-10T08:00:00Z', '2026-10-05T15:00:00Z', true),
  ('00000000-0000-4000-8000-000000000202', 'DEMO-01', 'DEMO-02', 'Mi-année', 2026, 'En cours', null, null, null, null, false, false, '2026-04-01T08:00:00Z', null, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO entretien_competences (id, entretien_id, ordre, competence, note, commentaire_manager) VALUES
  ('00000000-0000-4000-8000-000000002011', '00000000-0000-4000-8000-000000000201', 1, 'Communication', 4, '[TEST] Échanges clairs et réguliers avec l''équipe.'),
  ('00000000-0000-4000-8000-000000002012', '00000000-0000-4000-8000-000000000201', 2, 'Gestion de projet', 4, '[TEST] Bon suivi des jalons et des livrables.'),
  ('00000000-0000-4000-8000-000000002013', '00000000-0000-4000-8000-000000000201', 3, 'Coordination transverse', 3, '[TEST] À renforcer avec les autres pôles.'),
  ('00000000-0000-4000-8000-000000002014', '00000000-0000-4000-8000-000000000201', 4, 'Rédaction technique', 5, '[TEST] Rapports et comptes rendus de grande qualité.'),
  ('00000000-0000-4000-8000-000000002021', '00000000-0000-4000-8000-000000000202', 1, 'Communication', null, null),
  ('00000000-0000-4000-8000-000000002022', '00000000-0000-4000-8000-000000000202', 2, 'Gestion de projet', null, null),
  ('00000000-0000-4000-8000-000000002023', '00000000-0000-4000-8000-000000000202', 3, 'Coordination transverse', null, null)
ON CONFLICT (id) DO NOTHING;

INSERT INTO entretien_objectifs (id, entretien_id, ordre, libelle, indicateur, echeance, poids) VALUES
  ('00000000-0000-4000-8000-000000002101', '00000000-0000-4000-8000-000000000201', 1, '[TEST] Conduire le projet de refonte documentaire', 'Livrables validés à la date prévue', '2027-03-31', 50),
  ('00000000-0000-4000-8000-000000002102', '00000000-0000-4000-8000-000000000201', 2, '[TEST] Mettre en place une veille sectorielle', 'Note de veille trimestrielle', '2027-06-30', 30),
  ('00000000-0000-4000-8000-000000002103', '00000000-0000-4000-8000-000000000201', 3, '[TEST] Renforcer la coordination avec le pôle RH', 'Revue mensuelle tenue', '2027-01-31', 20)
ON CONFLICT (id) DO NOTHING;

INSERT INTO entretien_notifications (id, destinataire_id, entretien_id, message, created_at) VALUES
  ('00000000-0000-4000-8000-000000002201', 'DEMO-01', '00000000-0000-4000-8000-000000000201', '[TEST] Votre manager a soumis votre entretien annuel 2026.', '2026-10-05T15:00:00Z')
ON CONFLICT (id) DO NOTHING;
