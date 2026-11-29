/*
# Phase 1 · Migration 2 — Core RH : 3 référentiels et 10 colonnes (à valider avant exécution)

Complète les 9 tables Core RH existantes, SANS les recréer ni modifier leurs valeurs :
  - 3 nouvelles tables de référentiel, modifiables par la RH dans Administration :
      sirh_directions (7 directions), sirh_legal_entities (structure juridique SYN-SAS), sirh_teams (29 équipes)
  - sirh_services        + code_direction (rattachement service → direction)
  - sirh_employees       + code_direction, code_entite_juridique, code_equipe (rattachements de la fiche)
                         + avatar_initiales, avatar_couleur (avatar de secours, effacé lors d'une anonymisation RGPD)
                         + photo_chemin, photo_type (photo rangée dans l'espace de stockage privé « photos »)
  - sirh_employment_details + date_fin_essai_renouvelee, date_confirmation_essai (Suivi des échéances)

Toutes les nouvelles colonnes sont facultatives et restent vides jusqu'au chargement de la phase 2.
Relations : comme les tables existantes, elles refusent la suppression d'une valeur encore utilisée,
ce qui est déjà la règle de l'écran Administration.
Une seule transaction : en cas d'erreur, rien n'est modifié.
*/
begin;

-- 1. Référentiels
create table if not exists public.sirh_directions (
  direction_code text primary key,
  organization_id text not null default 'SYNAPSE' references public.sirh_organizations(organization_id) on delete restrict,
  direction_label text not null
);

create table if not exists public.sirh_legal_entities (
  entity_code text primary key,
  organization_id text not null default 'SYNAPSE' references public.sirh_organizations(organization_id) on delete restrict,
  entity_label text not null
);

create table if not exists public.sirh_teams (
  team_code text primary key,
  organization_id text not null default 'SYNAPSE' references public.sirh_organizations(organization_id) on delete restrict,
  team_label text not null,
  service_code text references public.sirh_services(service_code) on delete restrict
);

-- 2. Colonnes ajoutées aux tables existantes
alter table public.sirh_services
  add column if not exists code_direction text references public.sirh_directions(direction_code) on delete restrict;

alter table public.sirh_employees
  add column if not exists code_direction text references public.sirh_directions(direction_code) on delete restrict,
  add column if not exists code_entite_juridique text references public.sirh_legal_entities(entity_code) on delete restrict,
  add column if not exists code_equipe text references public.sirh_teams(team_code) on delete restrict,
  add column if not exists avatar_initiales text,
  add column if not exists avatar_couleur text,
  add column if not exists photo_chemin text,
  add column if not exists photo_type text;

alter table public.sirh_employment_details
  add column if not exists date_fin_essai_renouvelee date,
  add column if not exists date_confirmation_essai date;

create index if not exists sirh_employees_direction_idx on public.sirh_employees (code_direction);
create index if not exists sirh_employees_equipe_idx on public.sirh_employees (code_equipe);
create index if not exists sirh_teams_service_idx on public.sirh_teams (service_code);

comment on table public.sirh_directions is 'Directions SYNAPSE (référentiel Administration).';
comment on table public.sirh_legal_entities is 'Structures juridiques (référentiel Administration).';
comment on table public.sirh_teams is 'Équipes, rattachées à un service (référentiel Administration).';
comment on column public.sirh_employees.photo_chemin is 'Chemin du fichier dans l''espace de stockage privé « photos ».';

-- 3. Sécurité : même protection que les tables Core RH existantes
alter table public.sirh_directions enable row level security;
alter table public.sirh_legal_entities enable row level security;
alter table public.sirh_teams enable row level security;

revoke all on table public.sirh_directions, public.sirh_legal_entities, public.sirh_teams from anon, authenticated;
grant select, insert, update, delete on table public.sirh_directions, public.sirh_legal_entities, public.sirh_teams to service_role;

commit;
