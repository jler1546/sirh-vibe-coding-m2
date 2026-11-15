-- Synapse360 : ajout du sexe fictif pour les analyses de démonstration.
-- Migration additive et réexécutable ; la colonne reste nullable pour préserver les dossiers existants.
begin;

alter table public.sirh_employee_private_data
  add column if not exists sexe text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'sirh_employee_private_data_sexe_check'
      and conrelid = 'public.sirh_employee_private_data'::regclass
  ) then
    alter table public.sirh_employee_private_data
      add constraint sirh_employee_private_data_sexe_check
      check (sexe is null or sexe in ('FEMME', 'HOMME'));
  end if;
end
$$;

comment on column public.sirh_employee_private_data.sexe is
  'Valeur fictive de démonstration (FEMME/HOMME), à utiliser uniquement pour les analyses du jeu de données.';

commit;
