/*
# Phase 1 · Migration 3 — Modules encore sur fichiers, connexion et stockage (à valider avant exécution)

Crée 9 tables pour les données que le serveur écrit aujourd'hui dans des fichiers JSON (Vercel ne les
conserverait pas), et 3 espaces de stockage privés pour les pièces jointes.

  sirh_leave_requests   demandes de congé, d'absence et de télétravail (2 741 dans l'historique GTA)
  sirh_leave_events     historique de chaque demande (5 528)
  sirh_documents        fiches des documents GED (catégorie, statut, visibilité, versions, emplacement du fichier)
  sirh_document_audit   journal de la GED
  sirh_medical_visits   visites médicales (ADP)
  sirh_positions        registre des positions (une ligne par position)
  sirh_audit_log        journal des modifications (auteur, personne, avant → après)
  sirh_app_records      une ligne par élément pour les 16 petits fichiers (décisions d'échéances, parcours,
                        notifications lues, demandes RH, propositions de compétences, collectes, demandes et
                        attestations GED, notifications congés, nouveautés à tester et avis, analyses épinglées,
                        messages d'aide, liens de connexion, historique des imports, méta du registre des positions)
  sirh_auth_state       états de connexion : sessions, appareils de confiance, codes en attente, compteurs ;
                        seules des empreintes des jetons sont gardées, jamais les jetons eux-mêmes

Principe : les colonnes utiles aux recherches sont typées ; le reste de chaque enregistrement est gardé tel
quel dans une colonne « donnees » (jsonb), pour ne changer aucune règle métier de l'application.
Les identifiants des collaborateurs sont reliés par valeur, sans contrainte, comme pour les Entretiens
(amélioration facultative F1).
Espaces de stockage : documents-rh (10 Mo par fichier), photos (5 Mo), justificatifs-absences (5 Mo),
tous privés : aucun lien public, l'accès passe par le serveur.
Additive : CREATE ... IF NOT EXISTS et ON CONFLICT DO NOTHING ; rien d'existant n'est modifié.
Une seule transaction : en cas d'erreur, rien n'est créé.
*/
begin;

-- 1. Temps & activités
create table if not exists public.sirh_leave_requests (
  id text primary key,
  employee_id text not null,
  manager_id text,
  leave_type text not null,
  start_date date not null,
  end_date date not null,
  status text not null,
  days numeric(6,2),
  created_at timestamptz,
  updated_at timestamptz,
  donnees jsonb not null default '{}'::jsonb
);
create index if not exists sirh_leave_requests_employee_idx on public.sirh_leave_requests (employee_id, start_date);
create index if not exists sirh_leave_requests_manager_idx on public.sirh_leave_requests (manager_id, status);

create table if not exists public.sirh_leave_events (
  id text primary key,
  request_id text not null references public.sirh_leave_requests(id) on delete cascade,
  actor_id text,
  action text not null,
  created_at timestamptz not null,
  donnees jsonb not null default '{}'::jsonb
);
create index if not exists sirh_leave_events_request_idx on public.sirh_leave_events (request_id, created_at);

-- 2. GED
create table if not exists public.sirh_documents (
  doc_id text primary key,
  collaborateur_id text not null,
  category text,
  space text,
  statut text,
  visible boolean not null default false,
  date_depot date,
  date_document date,
  auteur text,
  storage_path text,
  donnees jsonb not null default '{}'::jsonb
);
create index if not exists sirh_documents_collaborateur_idx on public.sirh_documents (collaborateur_id);

create table if not exists public.sirh_document_audit (
  id text primary key,
  at timestamptz not null,
  action text not null,
  user_id text,
  emp_id text,
  doc_id text,
  donnees jsonb not null default '{}'::jsonb
);
create index if not exists sirh_document_audit_emp_idx on public.sirh_document_audit (emp_id, at);

-- 3. Administration du personnel et positions
create table if not exists public.sirh_medical_visits (
  id_collaborateur text primary key,
  date_derniere_visite date,
  type_visite text,
  date_prochaine_echeance date,
  statut text,
  updated_at timestamptz not null default now()
);

create table if not exists public.sirh_positions (
  position_id text primary key,
  code_service text,
  donnees jsonb not null,
  updated_at timestamptz not null default now()
);

-- 4. Journal des modifications
create table if not exists public.sirh_audit_log (
  id text primary key,
  at timestamptz not null,
  module text,
  type text,
  actor_id text,
  target_id text,
  donnees jsonb not null
);
create index if not exists sirh_audit_log_at_idx on public.sirh_audit_log (at desc);
create index if not exists sirh_audit_log_target_idx on public.sirh_audit_log (target_id, at desc);

-- 5. Petits modules : une ligne par élément, rangée par module (« store » = nom de l'ancien fichier)
create table if not exists public.sirh_app_records (
  store text not null,
  record_id text not null,
  donnees jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (store, record_id)
);

-- 6. Connexion : états temporaires, avec expiration
create table if not exists public.sirh_auth_state (
  kind text not null check (kind in ('session', 'appareil_confiance', 'verification', 'activation',
                                     'mot_de_passe_oublie', 'code_connexion', 'compteur')),
  key_hash text not null,
  donnees jsonb not null default '{}'::jsonb,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (kind, key_hash)
);
create index if not exists sirh_auth_state_expires_idx on public.sirh_auth_state (expires_at);

-- 7. Sécurité : protection activée, aucun accès public, seul le serveur (service_role) lit et écrit
alter table public.sirh_leave_requests enable row level security;
alter table public.sirh_leave_events enable row level security;
alter table public.sirh_documents enable row level security;
alter table public.sirh_document_audit enable row level security;
alter table public.sirh_medical_visits enable row level security;
alter table public.sirh_positions enable row level security;
alter table public.sirh_audit_log enable row level security;
alter table public.sirh_app_records enable row level security;
alter table public.sirh_auth_state enable row level security;

revoke all on table
  public.sirh_leave_requests, public.sirh_leave_events, public.sirh_documents, public.sirh_document_audit,
  public.sirh_medical_visits, public.sirh_positions, public.sirh_audit_log, public.sirh_app_records,
  public.sirh_auth_state
from anon, authenticated;

grant select, insert, update, delete on table
  public.sirh_leave_requests, public.sirh_leave_events, public.sirh_documents, public.sirh_document_audit,
  public.sirh_medical_visits, public.sirh_positions, public.sirh_audit_log, public.sirh_app_records,
  public.sirh_auth_state
to service_role;

-- 8. Espaces de stockage privés (limites identiques à celles déjà appliquées par l'application)
insert into storage.buckets (id, name, public, file_size_limit)
values
  ('documents-rh', 'documents-rh', false, 10485760),
  ('photos', 'photos', false, 5242880),
  ('justificatifs-absences', 'justificatifs-absences', false, 5242880)
on conflict (id) do nothing;

commit;
