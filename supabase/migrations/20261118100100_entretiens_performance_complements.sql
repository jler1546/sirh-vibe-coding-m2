/*
# Module C — Entretiens & performance : compléments de schéma (à valider)

Complète la migration existante 20261108110229_create_entretiens_tables.sql
(tables entretiens, entretien_competences, entretien_objectifs, entretien_notifications).
NE PAS appliquer avant validation de l'équipe. Données associées : data/entretiens/ (chargement :
scripts/entretiens/chargement_psql.sql).

1. Nouvelles tables
   - echelle_evaluation        : les 5 niveaux de l'évaluation globale du CDC (§7.2 section 5) et leur colonne 9-box.
   - referentiel_competences   : libellés uniques issus de competences_cles (base commune SYNAPSE).
   - campagnes                 : campagnes d'entretiens créées par un RH_ADMIN (§7.1).
   - objectif_suivis           : historique des mises à jour d'un objectif (§7.4).
   - potentiels                : potentiel 1 à 3 défini par un RH_ADMIN pour la matrice 9-box (§7.5).

2. Colonnes ajoutées
   - entretiens               : campagne_id, date_prevue, date_entretien, commentaire_collaborateur,
                                date_approbation_collaborateur, date_finalisation_manager, document_pdf_ref.
   - entretien_objectifs      : statut_suivi, commentaire_suivi, date_derniere_maj.
   - entretien_notifications  : type, campagne_id.

3. Règles métier en base
   - Un entretien ne peut passer en « Soumis » ou « Signé » que s'il a 3 à 5 objectifs dont la somme
     des poids fait 100 % (entretiens annuels uniquement : les entretiens mi-année et professionnels
     n'ont pas d'objectifs N+1 dans ce jeu de données).
   - Un entretien « Signé » n'est plus modifiable (trigger), en plus de la contrainte existante
     entretiens_signe_complet.
   - Toute modification de statut_suivi ou commentaire_suivi d'un objectif crée une ligne dans
     objectif_suivis (trigger) et met à jour date_derniere_maj.

4. Sécurité
   - RLS activé sans politique anon/authenticated, comme les tables existantes : seul le serveur
     (service_role) lit et écrit, et applique les droits par profil.

5. Remarques
   - Les identifiants collaborateurs restent en text (comme entretiens.collaborateur_id) et
     correspondent à id_collaborateur de la base commune. Une clé étrangère vers
     public.sirh_employees(id_collaborateur) pourra être ajoutée quand cette table sera alimentée
     par la base commune (voir bloc commenté en fin de fichier).
   - Migration rejouable : IF NOT EXISTS / CREATE OR REPLACE.
*/

-- ---------------------------------------------------------------------------
-- 1. Référentiels
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS echelle_evaluation (
  libelle text PRIMARY KEY,
  valeur smallint NOT NULL UNIQUE CHECK (valeur BETWEEN 1 AND 5),
  colonne_9box smallint NOT NULL CHECK (colonne_9box BETWEEN 1 AND 3), -- 1 = performance faible, 2 = moyenne, 3 = forte
  description text
);

CREATE TABLE IF NOT EXISTS referentiel_competences (
  libelle text PRIMARY KEY,
  domaine text NOT NULL,
  nb_collaborateurs integer NOT NULL DEFAULT 0,
  libelle_harmonise_propose text   -- libellé cible si doublon probable (à valider avant de corriger le fichier SYNAPSE)
);

-- ---------------------------------------------------------------------------
-- 2. Campagnes (§7.1)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS campagnes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nom text NOT NULL,
  type text NOT NULL CHECK (type IN ('Annuel', 'Professionnel', 'Mi-année')),
  annee integer NOT NULL,
  date_debut date NOT NULL,
  date_cloture date NOT NULL,
  population_type text NOT NULL CHECK (population_type IN ('tous', 'direction', 'service', 'type_contrat')),
  population_valeurs text,          -- codes séparés par | : code_direction (ex. 'DCOM|DOPS'), code_service (ex. 'OPSIT|INFRA') ou type_contrat (ex. 'CDI|CDD|Alternance') ; vide si 'tous'
  statut text NOT NULL DEFAULT 'Brouillon' CHECK (statut IN ('Brouillon', 'En cours', 'Clôturée')),
  cree_par text NOT NULL,           -- id_collaborateur du RH_ADMIN
  date_creation timestamptz NOT NULL DEFAULT now(),
  donnee_test boolean NOT NULL DEFAULT false,
  CONSTRAINT campagnes_dates CHECK (date_cloture >= date_debut),
  CONSTRAINT campagnes_population CHECK (population_type = 'tous' OR coalesce(population_valeurs, '') <> '')
);

-- ---------------------------------------------------------------------------
-- 3. Compléments sur les tables existantes
-- ---------------------------------------------------------------------------

ALTER TABLE entretiens ADD COLUMN IF NOT EXISTS campagne_id uuid REFERENCES campagnes(id) ON DELETE RESTRICT;
ALTER TABLE entretiens ADD COLUMN IF NOT EXISTS date_prevue date;
ALTER TABLE entretiens ADD COLUMN IF NOT EXISTS date_entretien date;
ALTER TABLE entretiens ADD COLUMN IF NOT EXISTS commentaire_collaborateur text;
ALTER TABLE entretiens ADD COLUMN IF NOT EXISTS date_approbation_collaborateur timestamptz;
ALTER TABLE entretiens ADD COLUMN IF NOT EXISTS date_finalisation_manager timestamptz;
ALTER TABLE entretiens ADD COLUMN IF NOT EXISTS document_pdf_ref text;   -- identifiant du PDF signé archivé dans la GED

CREATE INDEX IF NOT EXISTS entretiens_campagne_idx ON entretiens (campagne_id);
-- Un seul entretien par collaborateur et par campagne
CREATE UNIQUE INDEX IF NOT EXISTS entretiens_campagne_collaborateur_uq ON entretiens (campagne_id, collaborateur_id) WHERE campagne_id IS NOT NULL;

ALTER TABLE entretien_objectifs ADD COLUMN IF NOT EXISTS statut_suivi text NOT NULL DEFAULT 'Non démarré';
ALTER TABLE entretien_objectifs ADD COLUMN IF NOT EXISTS commentaire_suivi text;
ALTER TABLE entretien_objectifs ADD COLUMN IF NOT EXISTS date_derniere_maj timestamptz;
DO $$ BEGIN
  ALTER TABLE entretien_objectifs ADD CONSTRAINT entretien_objectifs_statut_suivi
    CHECK (statut_suivi IN ('Non démarré', 'En cours', 'Atteint', 'Non atteint'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE entretien_notifications ADD COLUMN IF NOT EXISTS type text NOT NULL DEFAULT 'entretien_soumis';
ALTER TABLE entretien_notifications ADD COLUMN IF NOT EXISTS campagne_id uuid REFERENCES campagnes(id) ON DELETE CASCADE;
DO $$ BEGIN
  ALTER TABLE entretien_notifications ADD CONSTRAINT entretien_notifications_type
    CHECK (type IN ('entretien_soumis', 'finalisation_attendue', 'entretien_signe', 'relance_campagne'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------------------------------------------------------------------------
-- 4. Historique des objectifs (§7.4)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS objectif_suivis (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  objectif_id uuid NOT NULL REFERENCES entretien_objectifs(id) ON DELETE CASCADE,
  ancien_statut text,
  nouveau_statut text NOT NULL CHECK (nouveau_statut IN ('Non démarré', 'En cours', 'Atteint', 'Non atteint')),
  commentaire text,
  auteur_id text NOT NULL,          -- id_collaborateur (manager ou collaborateur)
  auteur_role text NOT NULL CHECK (auteur_role IN ('MANAGER', 'COLLABORATEUR', 'RH_ADMIN')),
  date_maj timestamptz NOT NULL DEFAULT now(),
  donnee_test boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS objectif_suivis_objectif_idx ON objectif_suivis (objectif_id, date_maj);

-- ---------------------------------------------------------------------------
-- 5. Potentiel 9-box (§7.5)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS potentiels (
  collaborateur_id text PRIMARY KEY,
  potentiel smallint NOT NULL CHECK (potentiel BETWEEN 1 AND 3),   -- 1 = limité, 2 = moyen, 3 = élevé
  defini_par text NOT NULL,          -- id_collaborateur du RH_ADMIN
  date_evaluation date NOT NULL,
  commentaire text,
  donnee_test boolean NOT NULL DEFAULT false
);

-- ---------------------------------------------------------------------------
-- 6. Règles métier (triggers)
-- ---------------------------------------------------------------------------

-- 6.1 Objectifs : 3 à 5, somme des poids = 100 %, contrôlé au passage en Soumis / Signé
CREATE OR REPLACE FUNCTION entretiens_controle_objectifs() RETURNS trigger AS $$
DECLARE nb integer; total integer;
BEGIN
  IF NEW.type = 'Annuel' AND NEW.statut IN ('Soumis', 'Signé')
     AND (TG_OP = 'INSERT' OR OLD.statut IS DISTINCT FROM NEW.statut) THEN
    SELECT count(*), coalesce(sum(poids), 0) INTO nb, total FROM entretien_objectifs WHERE entretien_id = NEW.id;
    IF nb < 3 OR nb > 5 THEN
      RAISE EXCEPTION 'Un entretien annuel doit comporter 3 à 5 objectifs (actuellement %).', nb;
    END IF;
    IF total <> 100 THEN
      RAISE EXCEPTION 'La somme des poids des objectifs doit faire 100 %% (actuellement %).', total;
    END IF;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

-- Déclenché en fin de transaction pour permettre d'insérer l'entretien puis ses objectifs.
DROP TRIGGER IF EXISTS entretiens_controle_objectifs_trg ON entretiens;
CREATE CONSTRAINT TRIGGER entretiens_controle_objectifs_trg
  AFTER INSERT OR UPDATE OF statut ON entretiens
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION entretiens_controle_objectifs();

-- 6.2 Entretien signé : non modifiable
CREATE OR REPLACE FUNCTION entretiens_verrou_signe() RETURNS trigger AS $$
BEGIN
  IF OLD.statut = 'Signé' AND (to_jsonb(NEW) - 'document_pdf_ref') IS DISTINCT FROM (to_jsonb(OLD) - 'document_pdf_ref') THEN
    RAISE EXCEPTION 'Cet entretien est signé et ne peut plus être modifié.';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS entretiens_verrou_signe_trg ON entretiens;
CREATE TRIGGER entretiens_verrou_signe_trg BEFORE UPDATE ON entretiens
  FOR EACH ROW EXECUTE FUNCTION entretiens_verrou_signe();

-- 6.3 Historique automatique des objectifs.
-- Le serveur doit renseigner les variables de session app.user_id et app.user_role
-- (SET LOCAL app.user_id = '1043'; SET LOCAL app.user_role = 'MANAGER') avant la mise à jour.
CREATE OR REPLACE FUNCTION objectifs_historique() RETURNS trigger AS $$
BEGIN
  IF NEW.statut_suivi IS DISTINCT FROM OLD.statut_suivi OR NEW.commentaire_suivi IS DISTINCT FROM OLD.commentaire_suivi THEN
    NEW.date_derniere_maj := now();
    INSERT INTO objectif_suivis (objectif_id, ancien_statut, nouveau_statut, commentaire, auteur_id, auteur_role, date_maj)
    VALUES (NEW.id, OLD.statut_suivi, NEW.statut_suivi, NEW.commentaire_suivi,
            coalesce(current_setting('app.user_id', true), 'inconnu'),
            coalesce(nullif(current_setting('app.user_role', true), ''), 'MANAGER'),
            NEW.date_derniere_maj);
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS objectifs_historique_trg ON entretien_objectifs;
CREATE TRIGGER objectifs_historique_trg BEFORE UPDATE ON entretien_objectifs
  FOR EACH ROW EXECUTE FUNCTION objectifs_historique();

-- ---------------------------------------------------------------------------
-- 7. Vues de pilotage
-- ---------------------------------------------------------------------------

-- Suivi de campagne (§7.1) : % complétés et retardataires
CREATE OR REPLACE VIEW v_campagne_suivi AS
SELECT c.id AS campagne_id, c.nom, c.statut AS statut_campagne,
       count(e.id) AS nb_entretiens,
       count(e.id) FILTER (WHERE e.statut = 'Signé') AS nb_signes,
       round(100.0 * count(e.id) FILTER (WHERE e.statut = 'Signé') / nullif(count(e.id), 0), 1) AS taux_realisation,
       count(e.id) FILTER (WHERE e.statut IN ('Brouillon', 'En cours') AND e.date_prevue < current_date) AS nb_retardataires
FROM campagnes c LEFT JOIN entretiens e ON e.campagne_id = c.id
GROUP BY c.id;

-- Retardataires détaillés, pour la relance des managers
CREATE OR REPLACE VIEW v_entretiens_retard AS
SELECT e.id AS entretien_id, e.campagne_id, e.collaborateur_id, e.evaluateur_id, e.statut, e.date_prevue,
       current_date - e.date_prevue AS jours_de_retard
FROM entretiens e JOIN campagnes c ON c.id = e.campagne_id
WHERE c.statut = 'En cours' AND e.statut IN ('Brouillon', 'En cours') AND e.date_prevue < current_date;

-- Matrice 9-box (§7.5) : dernier entretien annuel signé + potentiel
CREATE OR REPLACE VIEW v_9box AS
WITH dernier AS (
  SELECT DISTINCT ON (collaborateur_id) collaborateur_id, id AS entretien_id, annee, evaluation_globale
  FROM entretiens
  WHERE type = 'Annuel' AND statut = 'Signé' AND evaluation_globale IS NOT NULL
  ORDER BY collaborateur_id, annee DESC
)
SELECT d.collaborateur_id, d.annee AS annee_evaluation, d.evaluation_globale,
       s.colonne_9box AS axe_performance, p.potentiel AS axe_potentiel
FROM dernier d
JOIN echelle_evaluation s ON s.libelle = d.evaluation_globale
LEFT JOIN potentiels p ON p.collaborateur_id = d.collaborateur_id;

-- ---------------------------------------------------------------------------
-- 8. Sécurité
-- ---------------------------------------------------------------------------

ALTER TABLE echelle_evaluation ENABLE ROW LEVEL SECURITY;
ALTER TABLE referentiel_competences ENABLE ROW LEVEL SECURITY;
ALTER TABLE campagnes ENABLE ROW LEVEL SECURITY;
ALTER TABLE objectif_suivis ENABLE ROW LEVEL SECURITY;
ALTER TABLE potentiels ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON echelle_evaluation, referentiel_competences, campagnes, objectif_suivis, potentiels TO service_role;
GRANT SELECT ON v_campagne_suivi, v_entretiens_retard, v_9box TO service_role;

-- ---------------------------------------------------------------------------
-- 9. (Optionnel, après chargement de sirh_employees depuis la base commune)
-- ---------------------------------------------------------------------------
-- ALTER TABLE entretiens ADD CONSTRAINT entretiens_collaborateur_fk FOREIGN KEY (collaborateur_id) REFERENCES public.sirh_employees(id_collaborateur);
-- ALTER TABLE entretiens ADD CONSTRAINT entretiens_evaluateur_fk   FOREIGN KEY (evaluateur_id)   REFERENCES public.sirh_employees(id_collaborateur);
-- ALTER TABLE potentiels ADD CONSTRAINT potentiels_collaborateur_fk FOREIGN KEY (collaborateur_id) REFERENCES public.sirh_employees(id_collaborateur);
