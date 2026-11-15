/*
# Entretiens : tables et données de test

1. Nouvelles tables
- `entretiens` : un entretien annuel, professionnel ou mi-année d'un collaborateur, évalué par son manager (statut, cases de validation, dates, texte des sections 1, 4 et 5).
- `entretien_competences` : une ligne par compétence évaluée (section 2) avec note de 1 à 5 et commentaires.
- `entretien_objectifs` : objectifs N+1 (section 3) avec indicateur, échéance et poids en pourcentage.
- `entretien_notifications` : messages destinés au collaborateur (ex. entretien soumis par son manager).

2. Données de test
- Trois entretiens fictifs rattachés aux collaborateurs 1001, 1003 et 1004 du fichier de base, marqués `donnee_test = true`.

3. Sécurité
- RLS activé sur toutes les tables, sans politique pour anon ni authenticated : le navigateur ne lit ni n'écrit jamais ces tables directement.
- Seul le rôle service_role reçoit les droits ; le serveur applique les droits par collaborateur.

4. Notes importantes
- Migration rejouable : identifiants fixes et INSERT ... ON CONFLICT DO NOTHING.
- Aucune donnée personnelle n'est copiée : seuls les identifiants et compétences du fichier de base sont repris.
*/

CREATE TABLE IF NOT EXISTS entretiens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  collaborateur_id text NOT NULL,
  evaluateur_id text NOT NULL,
  type text NOT NULL CHECK (type IN ('Annuel', 'Professionnel', 'Mi-année')),
  annee integer NOT NULL,
  statut text NOT NULL DEFAULT 'Brouillon' CHECK (statut IN ('Brouillon', 'En cours', 'Soumis', 'Signé')),
  bilan_manager text,
  bilan_collaborateur text,
  souhaits_evolution text,
  evaluation_globale text CHECK (evaluation_globale IN ('Insuffisant', 'À améliorer', 'Atteint', 'Dépasse les attentes', 'Exceptionnel')),
  approuve_par_collaborateur boolean NOT NULL DEFAULT false,
  finalise_par_manager boolean NOT NULL DEFAULT false,
  date_creation timestamptz NOT NULL DEFAULT now(),
  date_soumission timestamptz,
  date_signature timestamptz,
  donnee_test boolean NOT NULL DEFAULT false,
  CONSTRAINT entretiens_signe_complet CHECK (statut <> 'Signé' OR (approuve_par_collaborateur AND finalise_par_manager))
);

CREATE INDEX IF NOT EXISTS entretiens_collaborateur_idx ON entretiens (collaborateur_id);
CREATE INDEX IF NOT EXISTS entretiens_evaluateur_idx ON entretiens (evaluateur_id);

CREATE TABLE IF NOT EXISTS entretien_competences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entretien_id uuid NOT NULL REFERENCES entretiens(id) ON DELETE CASCADE,
  ordre smallint NOT NULL DEFAULT 0,
  competence text NOT NULL,
  note smallint CHECK (note BETWEEN 1 AND 5),
  commentaire_manager text,
  commentaire_collaborateur text,
  UNIQUE (entretien_id, competence)
);

CREATE TABLE IF NOT EXISTS entretien_objectifs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entretien_id uuid NOT NULL REFERENCES entretiens(id) ON DELETE CASCADE,
  ordre smallint NOT NULL DEFAULT 0,
  libelle text NOT NULL,
  indicateur text,
  echeance date,
  poids smallint NOT NULL CHECK (poids BETWEEN 0 AND 100)
);

CREATE TABLE IF NOT EXISTS entretien_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  destinataire_id text NOT NULL,
  entretien_id uuid REFERENCES entretiens(id) ON DELETE CASCADE,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  lu_at timestamptz
);

CREATE INDEX IF NOT EXISTS entretien_notifications_destinataire_idx ON entretien_notifications (destinataire_id, lu_at);

ALTER TABLE entretiens ENABLE ROW LEVEL SECURITY;
ALTER TABLE entretien_competences ENABLE ROW LEVEL SECURITY;
ALTER TABLE entretien_objectifs ENABLE ROW LEVEL SECURITY;
ALTER TABLE entretien_notifications ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON entretiens, entretien_competences, entretien_objectifs, entretien_notifications TO service_role;

INSERT INTO entretiens (id, collaborateur_id, evaluateur_id, type, annee, statut, bilan_manager, approuve_par_collaborateur, finalise_par_manager, date_creation, date_soumission, donnee_test)
VALUES
  ('00000000-0000-4000-8000-000000000101', '1001', '1006', 'Annuel', 2026, 'Soumis', '[TEST] Bonne année sur la paie, à renforcer sur le suivi des jalons SIRH.', false, false, '2026-10-01T09:00:00Z', '2026-10-20T14:00:00Z', true),
  ('00000000-0000-4000-8000-000000000102', '1003', '1006', 'Mi-année', 2026, 'En cours', NULL, false, false, '2026-09-15T09:00:00Z', NULL, true),
  ('00000000-0000-4000-8000-000000000103', '1004', '1002', 'Professionnel', 2026, 'Brouillon', NULL, false, false, '2026-11-02T09:00:00Z', NULL, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO entretien_competences (id, entretien_id, ordre, competence, note, commentaire_manager) VALUES
  ('00000000-0000-4000-8000-000000001011', '00000000-0000-4000-8000-000000000101', 1, 'Communication', 4, '[TEST] Échanges clairs avec les équipes.'),
  ('00000000-0000-4000-8000-000000001012', '00000000-0000-4000-8000-000000000101', 2, 'SIRH', 4, '[TEST] Maîtrise solide des process paie.'),
  ('00000000-0000-4000-8000-000000001013', '00000000-0000-4000-8000-000000000101', 3, 'Recrutement', 3, NULL),
  ('00000000-0000-4000-8000-000000001014', '00000000-0000-4000-8000-000000000101', 4, 'GPEC', 2, '[TEST] À approfondir.'),
  ('00000000-0000-4000-8000-000000001015', '00000000-0000-4000-8000-000000000101', 5, 'Gestion admin RH', 4, NULL),
  ('00000000-0000-4000-8000-000000001021', '00000000-0000-4000-8000-000000000102', 1, 'Droit social', NULL, NULL),
  ('00000000-0000-4000-8000-000000001022', '00000000-0000-4000-8000-000000000102', 2, 'Gestion admin RH', NULL, NULL),
  ('00000000-0000-4000-8000-000000001023', '00000000-0000-4000-8000-000000000102', 3, 'Formation', NULL, NULL),
  ('00000000-0000-4000-8000-000000001031', '00000000-0000-4000-8000-000000000103', 1, 'Formation', NULL, NULL),
  ('00000000-0000-4000-8000-000000001032', '00000000-0000-4000-8000-000000000103', 2, 'PowerPoint', NULL, NULL),
  ('00000000-0000-4000-8000-000000001033', '00000000-0000-4000-8000-000000000103', 3, 'Recrutement', NULL, NULL),
  ('00000000-0000-4000-8000-000000001034', '00000000-0000-4000-8000-000000000103', 4, 'GPEC', NULL, NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO entretien_objectifs (id, entretien_id, ordre, libelle, indicateur, echeance, poids) VALUES
  ('00000000-0000-4000-8000-000000001101', '00000000-0000-4000-8000-000000000101', 1, '[TEST] Fiabiliser les bulletins de paie', 'Zéro erreur sur les bulletins', '2027-03-31', 40),
  ('00000000-0000-4000-8000-000000001102', '00000000-0000-4000-8000-000000000101', 2, '[TEST] Former un binôme sur le SIRH', 'Binôme autonome à la clôture', '2027-06-30', 30),
  ('00000000-0000-4000-8000-000000001103', '00000000-0000-4000-8000-000000000101', 3, '[TEST] Documenter les process de paie', 'Procédures validées par le RH', '2027-01-31', 30)
ON CONFLICT (id) DO NOTHING;

INSERT INTO entretien_notifications (id, destinataire_id, entretien_id, message, created_at) VALUES
  ('00000000-0000-4000-8000-000000001201', '1001', '00000000-0000-4000-8000-000000000101', '[TEST] Votre manager a soumis votre entretien annuel 2026.', '2026-10-20T14:00:00Z')
ON CONFLICT (id) DO NOTHING;
