/*
# Phase 1 · Migration 1 — Entretiens & performance (à valider avant exécution)

Crée les 9 tables et les 3 vues du module Entretiens & performance dans Synapse360-dev.
Reprend la partie « structure » de deux migrations existantes, jamais appliquées sur Supabase :
  - 20261108110229_create_entretiens_tables.sql (sans ses 3 entretiens de test)
  - 20261118100100_entretiens_performance_complements.sql
avec les 9 corrections du plan (section 3b) pour accepter ce que l'application enregistre déjà :
  1. entretiens.rouvert_le (réouverture d'un entretien soumis)
  2. campagnes.date_demarrage, date_cloture_effective, cloturee_par (« Démarrer » / « Clôturer »)
  3. campagnes : population « classification » acceptée
  4. entretien_objectifs : objectifs fixés en cours d'année (entretien_id facultatif,
     collaborateur_id, annee, ajoute_par, a_valider, donnee_test)
  5. entretien_notifications : types « entretien_rouvert » et « objectif_ajoute » acceptés
  6. pas de déclencheur d'historique des objectifs (l'application écrit déjà l'historique)
  7. vues en mode « droits de l'appelant » (security_invoker)
  8. aucun droit pour les rôles publics anon et authenticated (seul le serveur accède)
  9. fonctions avec un chemin de recherche fixé

Ne PAS appliquer 20261108110952 (entretiens de DEMO-01, profil obsolète) ni 20261118100000 (suppression).
Additive : uniquement des CREATE ... IF NOT EXISTS ; aucune table existante n'est modifiée ni vidée.
Une seule transaction : en cas d'erreur, rien n'est créé.
*/
begin;

-- ---------------------------------------------------------------------------
-- 1. Référentiels
-- ---------------------------------------------------------------------------
create table if not exists public.echelle_evaluation (
  libelle text primary key,
  valeur smallint not null unique check (valeur between 1 and 5),
  colonne_9box smallint not null check (colonne_9box between 1 and 3),
  description text
);

create table if not exists public.referentiel_competences (
  libelle text primary key,
  domaine text not null,
  nb_collaborateurs integer not null default 0,
  libelle_harmonise_propose text
);

-- ---------------------------------------------------------------------------
-- 2. Campagnes
-- ---------------------------------------------------------------------------
create table if not exists public.campagnes (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  type text not null check (type in ('Annuel', 'Professionnel', 'Mi-année')),
  annee integer not null,
  date_debut date not null,
  date_cloture date not null,
  population_type text not null
    check (population_type in ('tous', 'direction', 'service', 'type_contrat', 'classification')),
  population_valeurs text,
  statut text not null default 'Brouillon' check (statut in ('Brouillon', 'En cours', 'Clôturée')),
  cree_par text not null,
  date_creation timestamptz not null default now(),
  date_demarrage date,
  date_cloture_effective date,
  cloturee_par text,
  donnee_test boolean not null default false,
  constraint campagnes_dates check (date_cloture >= date_debut),
  constraint campagnes_population check (population_type = 'tous' or coalesce(population_valeurs, '') <> '')
);

-- ---------------------------------------------------------------------------
-- 3. Entretiens et leurs sections
-- ---------------------------------------------------------------------------
create table if not exists public.entretiens (
  id uuid primary key default gen_random_uuid(),
  campagne_id uuid references public.campagnes(id) on delete restrict,
  collaborateur_id text not null,
  evaluateur_id text not null,
  type text not null check (type in ('Annuel', 'Professionnel', 'Mi-année')),
  annee integer not null,
  statut text not null default 'Brouillon' check (statut in ('Brouillon', 'En cours', 'Soumis', 'Signé')),
  date_prevue date,
  date_entretien date,
  bilan_manager text,
  bilan_collaborateur text,
  souhaits_evolution text,
  evaluation_globale text
    check (evaluation_globale in ('Insuffisant', 'À améliorer', 'Atteint', 'Dépasse les attentes', 'Exceptionnel')),
  commentaire_collaborateur text,
  approuve_par_collaborateur boolean not null default false,
  finalise_par_manager boolean not null default false,
  date_creation timestamptz not null default now(),
  date_soumission timestamptz,
  date_approbation_collaborateur timestamptz,
  date_finalisation_manager timestamptz,
  date_signature timestamptz,
  rouvert_le timestamptz,
  document_pdf_ref text,
  donnee_test boolean not null default false,
  constraint entretiens_signe_complet
    check (statut <> 'Signé' or (approuve_par_collaborateur and finalise_par_manager))
);
create index if not exists entretiens_collaborateur_idx on public.entretiens (collaborateur_id);
create index if not exists entretiens_evaluateur_idx on public.entretiens (evaluateur_id);
create index if not exists entretiens_campagne_idx on public.entretiens (campagne_id);
create unique index if not exists entretiens_campagne_collaborateur_uq
  on public.entretiens (campagne_id, collaborateur_id) where campagne_id is not null;

create table if not exists public.entretien_competences (
  id uuid primary key default gen_random_uuid(),
  entretien_id uuid not null references public.entretiens(id) on delete cascade,
  ordre smallint not null default 0,
  competence text not null,
  note smallint check (note between 1 and 5),
  commentaire_manager text,
  commentaire_collaborateur text,
  unique (entretien_id, competence)
);

-- entretien_id facultatif : un manager peut fixer un objectif en cours d'année, hors entretien.
create table if not exists public.entretien_objectifs (
  id uuid primary key default gen_random_uuid(),
  entretien_id uuid references public.entretiens(id) on delete cascade,
  collaborateur_id text,
  annee integer,
  ordre smallint not null default 0,
  libelle text not null,
  indicateur text,
  echeance date,
  poids smallint not null check (poids between 0 and 100),
  statut_suivi text not null default 'Non démarré'
    check (statut_suivi in ('Non démarré', 'En cours', 'Atteint', 'Non atteint')),
  commentaire_suivi text,
  date_derniere_maj timestamptz,
  ajoute_par text,
  a_valider boolean not null default false,
  donnee_test boolean not null default false,
  constraint entretien_objectifs_rattachement check (entretien_id is not null or collaborateur_id is not null)
);
create index if not exists entretien_objectifs_entretien_idx on public.entretien_objectifs (entretien_id);
create index if not exists entretien_objectifs_collaborateur_idx on public.entretien_objectifs (collaborateur_id, annee);

create table if not exists public.objectif_suivis (
  id uuid primary key default gen_random_uuid(),
  objectif_id uuid not null references public.entretien_objectifs(id) on delete cascade,
  ancien_statut text,
  nouveau_statut text not null check (nouveau_statut in ('Non démarré', 'En cours', 'Atteint', 'Non atteint')),
  commentaire text,
  auteur_id text not null,
  auteur_role text not null check (auteur_role in ('MANAGER', 'COLLABORATEUR', 'RH_ADMIN')),
  date_maj timestamptz not null default now(),
  donnee_test boolean not null default false
);
create index if not exists objectif_suivis_objectif_idx on public.objectif_suivis (objectif_id, date_maj);

create table if not exists public.potentiels (
  collaborateur_id text primary key,
  potentiel smallint not null check (potentiel between 1 and 3),
  defini_par text not null,
  date_evaluation date not null,
  commentaire text,
  donnee_test boolean not null default false
);

create table if not exists public.entretien_notifications (
  id uuid primary key default gen_random_uuid(),
  type text not null default 'entretien_soumis' check (type in (
    'entretien_soumis', 'finalisation_attendue', 'entretien_signe', 'relance_campagne',
    'entretien_rouvert', 'objectif_ajoute')),
  destinataire_id text not null,
  entretien_id uuid references public.entretiens(id) on delete cascade,
  campagne_id uuid references public.campagnes(id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now(),
  lu_at timestamptz
);
create index if not exists entretien_notifications_destinataire_idx
  on public.entretien_notifications (destinataire_id, lu_at);

-- ---------------------------------------------------------------------------
-- 4. Règles métier en base (reprises de 20261118100100, sans changement de règle)
-- ---------------------------------------------------------------------------
-- 4.1 Entretien annuel soumis ou signé : 3 à 5 objectifs totalisant 100 %.
create or replace function public.entretiens_controle_objectifs() returns trigger
language plpgsql set search_path = public as $$
declare nb integer; total integer;
begin
  if new.type = 'Annuel' and new.statut in ('Soumis', 'Signé')
     and (tg_op = 'INSERT' or old.statut is distinct from new.statut) then
    select count(*), coalesce(sum(poids), 0) into nb, total
      from public.entretien_objectifs where entretien_id = new.id;
    if nb < 3 or nb > 5 then
      raise exception 'Un entretien annuel doit comporter 3 à 5 objectifs (actuellement %).', nb;
    end if;
    if total <> 100 then
      raise exception 'La somme des poids des objectifs doit faire 100 %% (actuellement %).', total;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists entretiens_controle_objectifs_trg on public.entretiens;
create constraint trigger entretiens_controle_objectifs_trg
  after insert or update of statut on public.entretiens
  deferrable initially deferred
  for each row execute function public.entretiens_controle_objectifs();

-- 4.2 Entretien signé : plus modifiable (seul le lien vers le PDF archivé peut être ajouté).
create or replace function public.entretiens_verrou_signe() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.statut = 'Signé'
     and (to_jsonb(new) - 'document_pdf_ref') is distinct from (to_jsonb(old) - 'document_pdf_ref') then
    raise exception 'Cet entretien est signé et ne peut plus être modifié.';
  end if;
  return new;
end $$;

drop trigger if exists entretiens_verrou_signe_trg on public.entretiens;
create trigger entretiens_verrou_signe_trg before update on public.entretiens
  for each row execute function public.entretiens_verrou_signe();

-- ---------------------------------------------------------------------------
-- 5. Vues de pilotage, en mode « droits de l'appelant »
-- ---------------------------------------------------------------------------
create or replace view public.v_campagne_suivi with (security_invoker = true) as
select c.id as campagne_id, c.nom, c.statut as statut_campagne,
       count(e.id) as nb_entretiens,
       count(e.id) filter (where e.statut = 'Signé') as nb_signes,
       round(100.0 * count(e.id) filter (where e.statut = 'Signé') / nullif(count(e.id), 0), 1) as taux_realisation,
       count(e.id) filter (where e.statut in ('Brouillon', 'En cours') and e.date_prevue < current_date) as nb_retardataires
from public.campagnes c left join public.entretiens e on e.campagne_id = c.id
group by c.id;

create or replace view public.v_entretiens_retard with (security_invoker = true) as
select e.id as entretien_id, e.campagne_id, e.collaborateur_id, e.evaluateur_id, e.statut, e.date_prevue,
       current_date - e.date_prevue as jours_de_retard
from public.entretiens e join public.campagnes c on c.id = e.campagne_id
where c.statut = 'En cours' and e.statut in ('Brouillon', 'En cours') and e.date_prevue < current_date;

create or replace view public.v_9box with (security_invoker = true) as
with dernier as (
  select distinct on (collaborateur_id) collaborateur_id, id as entretien_id, annee, evaluation_globale
  from public.entretiens
  where type = 'Annuel' and statut = 'Signé' and evaluation_globale is not null
  order by collaborateur_id, annee desc
)
select d.collaborateur_id, d.annee as annee_evaluation, d.evaluation_globale,
       s.colonne_9box as axe_performance, p.potentiel as axe_potentiel
from dernier d
join public.echelle_evaluation s on s.libelle = d.evaluation_globale
left join public.potentiels p on p.collaborateur_id = d.collaborateur_id;

-- ---------------------------------------------------------------------------
-- 6. Sécurité : protection activée, aucun accès public, seul le serveur (service_role) lit et écrit
-- ---------------------------------------------------------------------------
alter table public.echelle_evaluation enable row level security;
alter table public.referentiel_competences enable row level security;
alter table public.campagnes enable row level security;
alter table public.entretiens enable row level security;
alter table public.entretien_competences enable row level security;
alter table public.entretien_objectifs enable row level security;
alter table public.objectif_suivis enable row level security;
alter table public.potentiels enable row level security;
alter table public.entretien_notifications enable row level security;

revoke all on table
  public.echelle_evaluation, public.referentiel_competences, public.campagnes, public.entretiens,
  public.entretien_competences, public.entretien_objectifs, public.objectif_suivis, public.potentiels,
  public.entretien_notifications, public.v_campagne_suivi, public.v_entretiens_retard, public.v_9box
from anon, authenticated;

grant select, insert, update, delete on table
  public.echelle_evaluation, public.referentiel_competences, public.campagnes, public.entretiens,
  public.entretien_competences, public.entretien_objectifs, public.objectif_suivis, public.potentiels,
  public.entretien_notifications
to service_role;
grant select on table public.v_campagne_suivi, public.v_entretiens_retard, public.v_9box to service_role;

commit;
