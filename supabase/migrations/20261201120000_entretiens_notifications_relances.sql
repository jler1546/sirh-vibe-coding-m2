/*
  # Entretiens : types de notification des relances (facultatif)

  Ajoute à la contrainte de entretien_notifications.type les deux relances :
    - relance_signature : le manager relance son collaborateur qui n'a pas signé son entretien ;
    - relance_rh        : la RH relance un manager pour ses entretiens en retard.

  L'application fonctionne déjà sans cette migration : elle enregistre ces relances sous le type
  « relance_campagne » avec une marque en tête du message (entretiens-db.mjs). Après cette migration,
  ce mode de stockage reste lu correctement. À appliquer une seule fois, après 20261129120000.
*/
alter table public.entretien_notifications drop constraint if exists entretien_notifications_type_check;
alter table public.entretien_notifications drop constraint if exists entretien_notifications_type;
alter table public.entretien_notifications add constraint entretien_notifications_type check (type in (
  'entretien_soumis', 'finalisation_attendue', 'entretien_signe', 'relance_campagne',
  'entretien_rouvert', 'objectif_ajoute', 'relance_signature', 'relance_rh'));
