-- Synapse360 - première structure Core RH pour Supabase
-- Préparée pour les données fictives. Cette migration n'a pas encore été exécutée sur la base.
-- Les rôles de base restent ceux du groupe : COLLABORATEUR, MANAGER, RH_ADMIN.
-- Les contrôles d'accès de l'application restent côté serveur Node ; aucune donnée n'est exposée directement au navigateur.

begin;

create table if not exists public.sirh_organizations (
  organization_id text primary key,
  display_name text not null,
  created_at timestamptz not null default now()
);

insert into public.sirh_organizations (organization_id, display_name)
values ('SYNAPSE', 'SYNAPSE')
on conflict (organization_id) do nothing;

create table if not exists public.sirh_services (
  service_code text primary key,
  organization_id text not null references public.sirh_organizations(organization_id) on delete restrict,
  service_label text not null
);

create table if not exists public.sirh_establishments (
  establishment_code text primary key,
  organization_id text not null references public.sirh_organizations(organization_id) on delete restrict,
  establishment_label text not null,
  address text,
  postal_code text,
  city text,
  country text
);

-- Annuaire et rattachements : données utilisées par la navigation et l'organigramme.
create table if not exists public.sirh_employees (
  id_collaborateur text primary key,
  nom text not null,
  prenom text not null,
  email_professionnel text unique,
  telephone_professionnel text,
  intitule_poste text not null,
  code_service text references public.sirh_services(service_code) on delete restrict,
  id_manager text references public.sirh_employees(id_collaborateur) on delete set null
    deferrable initially deferred,
  profil_acces text not null default 'COLLABORATEUR'
    check (profil_acces in ('COLLABORATEUR', 'MANAGER', 'RH_ADMIN')),
  statut_collaborateur text not null default 'PRESENT'
    check (statut_collaborateur in ('PRESENT', 'SORTI')),
  compte_actif boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Données personnelles et coordonnées ; distinctes de l'annuaire professionnel.
create table if not exists public.sirh_employee_private_data (
  id_collaborateur text primary key references public.sirh_employees(id_collaborateur) on delete restrict,
  date_naissance date,
  email_personnel text,
  telephone_personnel text,
  adresse_personnelle text,
  code_postal_personnel text,
  ville_personnelle text,
  pays_personnel text
);

-- Contrat, dates RH et classification ; les rémunérations sont dans une table séparée.
create table if not exists public.sirh_employment_details (
  id_collaborateur text primary key references public.sirh_employees(id_collaborateur) on delete restrict,
  type_contrat text check (type_contrat in ('CDI', 'CDD', 'Stage', 'Alternance', 'Freelance')),
  date_embauche date,
  date_entree date,
  date_sortie date,
  motif_sortie text,
  date_fin_contrat date,
  date_fin_alternance date,
  niveau_classification text,
  categorie_personnel text,
  categorie_professionnelle text,
  niveau_formation text,
  niveau_formation_complet text,
  competences_cles text,
  code_etablissement text references public.sirh_establishments(establishment_code) on delete restrict,
  date_fin_periode_essai_simulee date
);

-- Informations de rémunération et de paie simulée : accès restreint côté serveur.
create table if not exists public.sirh_employee_compensation (
  id_collaborateur text primary key references public.sirh_employees(id_collaborateur) on delete restrict,
  matricule_paie text unique,
  salaire_brut_mensuel numeric(12,2) check (salaire_brut_mensuel is null or salaire_brut_mensuel >= 0),
  salaire_base_reference numeric(12,2) check (salaire_base_reference is null or salaire_base_reference >= 0),
  honoraires_mensuels numeric(12,2) check (honoraires_mensuels is null or honoraires_mensuels >= 0),
  coefficient_interne_simule numeric(10,3) check (coefficient_interne_simule is null or coefficient_interne_simule >= 0),
  devise char(3) not null default 'EUR'
);

-- Organisation du temps de travail ; quotités conservées séparément tant que leur règle de calcul n'est pas arbitrée.
create table if not exists public.sirh_employee_work_conditions (
  id_collaborateur text primary key references public.sirh_employees(id_collaborateur) on delete restrict,
  taux_temps_travail numeric(5,4) check (taux_temps_travail is null or taux_temps_travail between 0 and 1),
  quotite_activite numeric(5,4) check (quotite_activite is null or quotite_activite between 0 and 1),
  regime_temps_travail text,
  jours_travailles text,
  heures_hebdomadaires_contractuelles numeric(5,2) check (heures_hebdomadaires_contractuelles is null or heures_hebdomadaires_contractuelles >= 0),
  forfait_jours_annuel integer check (forfait_jours_annuel is null or forfait_jours_annuel >= 0),
  eligible_rtt boolean,
  niveau_grille_interne text
);

-- Photo datée des compteurs CP/RTT : pas de recalcul fictif depuis les seules absences.
create table if not exists public.sirh_leave_balance_snapshots (
  id_collaborateur text not null references public.sirh_employees(id_collaborateur) on delete restrict,
  date_reference_soldes date not null,
  solde_cp numeric(8,2),
  solde_rtt numeric(8,2),
  debut_periode_cp date,
  fin_periode_cp date,
  primary key (id_collaborateur, date_reference_soldes),
  check (solde_cp is null or solde_cp >= 0),
  check (solde_rtt is null or solde_rtt >= 0)
);

comment on table public.sirh_employees is 'Annuaire SYNAPSE. Ne contient pas les coordonnées personnelles ni la rémunération.';
comment on table public.sirh_employee_private_data is 'Coordonnées privées et date de naissance ; accès selon les droits RH validés.';
comment on table public.sirh_employee_compensation is 'Rémunérations fictives de démonstration ; accès limité côté serveur.';
comment on table public.sirh_leave_balance_snapshots is 'Snapshots CP/RTT datés ; la date de référence du jeu Drive est le 31/10/2026.';

-- Bloquer l'accès direct des rôles publics de l'API. Le serveur Node utilisera uniquement
-- une clé privilégiée stockée côté serveur et appliquera ses contrôles de session et de rôle.
alter table public.sirh_organizations enable row level security;
alter table public.sirh_services enable row level security;
alter table public.sirh_establishments enable row level security;
alter table public.sirh_employees enable row level security;
alter table public.sirh_employee_private_data enable row level security;
alter table public.sirh_employment_details enable row level security;
alter table public.sirh_employee_compensation enable row level security;
alter table public.sirh_employee_work_conditions enable row level security;
alter table public.sirh_leave_balance_snapshots enable row level security;

revoke all on table
  public.sirh_organizations,
  public.sirh_services,
  public.sirh_establishments,
  public.sirh_employees,
  public.sirh_employee_private_data,
  public.sirh_employment_details,
  public.sirh_employee_compensation,
  public.sirh_employee_work_conditions,
  public.sirh_leave_balance_snapshots
from anon, authenticated;

grant select, insert, update, delete on table
  public.sirh_organizations,
  public.sirh_services,
  public.sirh_establishments,
  public.sirh_employees,
  public.sirh_employee_private_data,
  public.sirh_employment_details,
  public.sirh_employee_compensation,
  public.sirh_employee_work_conditions,
  public.sirh_leave_balance_snapshots
to service_role;

commit;
