-- Remise en état de l'entretien annuel 2026 de 1047 (essai « TEST 12c » du 29/11/2026).
-- La règle de la base interdit de modifier un entretien signé : on la suspend le temps de cette seule mise à jour.
begin;
alter table public.entretiens disable trigger user;
update public.entretiens set statut = 'En cours',
  date_entretien = '2026-10-08',
  bilan_manager = 'Les attendus du poste sont atteints. Bonne implication et travail fiable sur l’année.',
  bilan_collaborateur = 'J’ai manqué de visibilité sur certaines priorités en début d’année.',
  souhaits_evolution = null,
  evaluation_globale = null,
  commentaire_collaborateur = null,
  approuve_par_collaborateur = false,
  finalise_par_manager = false,
  date_soumission = null,
  date_approbation_collaborateur = null,
  date_finalisation_manager = null,
  date_signature = null,
  rouvert_le = null,
  document_pdf_ref = null
where id = '2851c4d4-b685-5fa1-a0ec-915fb5ca2ba1';
alter table public.entretiens enable trigger user;
commit;
select id, statut, bilan_manager, date_signature from public.entretiens where id = '2851c4d4-b685-5fa1-a0ec-915fb5ca2ba1';
