"""Import de l'historique des absences (fichier Excel) dans le module Temps & activités.

Usage (depuis la racine du dépôt) :
    python3 gta/import-historique.py "Estelle_Fichier_absence_SYNAPSE.xlsx"

Lit les onglets « Absences » et « Collaborateurs » et écrit gta/historique-absences.json :
- requests : demandes au format de leave-store.mjs (leave-requests.json) ;
- soldes : soldes CP / RTT de départ par collaborateur (onglet Collaborateurs), que le module
  utilise à la place de ceux du référentiel commun ;
- events   : journal d'audit reconstitué (saisie, décisions, prise de connaissance, annulation).

Au premier démarrage, si aucune demande n'est encore enregistrée, leave-store.mjs
charge automatiquement ce fichier (désactivable avec SYNAPSE_GTA_SEED=0).
Seules dépendances : Python 3 et openpyxl.
"""
import datetime
import json
import re
import sys
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'historique-absences.json'
TYPES = {'CP', 'RTT', 'TELETRAVAIL', 'MALADIE', 'CONGE_EXCEP', 'SANS_SOLDE', 'AUTRE'}
STATUSES = {'En attente manager', 'En attente RH', 'Validée', 'Refusée', 'Annulée', "Demande d'annulation", 'Enregistrée'}


def as_date(value):
    if isinstance(value, datetime.datetime):
        return value.date().isoformat()
    if isinstance(value, datetime.date):
        return value.isoformat()
    return str(value)[:10] if value else None


def as_stamp(value):
    if isinstance(value, datetime.datetime):
        return value.replace(microsecond=0).isoformat()
    return str(value) if value else None


def shift(stamp, minutes):
    d = datetime.datetime.fromisoformat(stamp) + datetime.timedelta(minutes=minutes)
    return d.replace(microsecond=0).isoformat()


def text(value):
    return str(value).strip() if value not in (None, '') else None


def main(xlsx_path):
    wb = openpyxl.load_workbook(xlsx_path, data_only=True)
    people, soldes = {}, {}
    sheet = wb['Collaborateurs']
    head = [c.value for c in sheet[1]]
    for row in sheet.iter_rows(min_row=2, values_only=True):
        rec = dict(zip(head, row))
        if rec.get('id_collaborateur'):
            people[str(rec['id_collaborateur'])] = f"{rec.get('prenom') or ''} {rec.get('nom') or ''}".strip()
            # Soldes de départ des compteurs (lus par le module à la place du référentiel)
            ref = as_date(rec.get('date_reference_soldes'))
            if rec.get('solde_cp') is not None or rec.get('solde_rtt') is not None:
                soldes[str(rec['id_collaborateur'])] = {k: v for k, v in {
                    'solde_cp': rec.get('solde_cp'), 'solde_rtt': rec.get('solde_rtt'),
                    'date_reference_soldes': ref}.items() if v is not None}

    sheet = wb['Absences']
    head = [c.value for c in sheet[1]]
    rows = [dict(zip(head, r)) for r in sheet.iter_rows(min_row=2, values_only=True) if r[0]]

    requests, events, errors = [], [], []
    by_id = {}
    for r in rows:
        rid = str(r['id_demande'])
        if r['type_absence'] not in TYPES:
            errors.append(f"{rid} : type inconnu {r['type_absence']}")
        if r['statut'] not in STATUSES:
            errors.append(f"{rid} : statut inconnu {r['statut']}")
        if str(r['id_collaborateur']) not in people:
            errors.append(f"{rid} : collaborateur inconnu {r['id_collaborateur']}")
        status = r['statut']
        cancelled_after = status == 'Annulée' and r.get('validee_le')
        validated = as_stamp(r.get('validee_le'))
        created = as_stamp(r['date_creation'])
        last = max(filter(None, [created, as_stamp(r.get('decision_manager_le')), as_stamp(r.get('decision_rh_le')), as_stamp(r.get('prise_connaissance_le'))]))
        cancel_requested = shift(validated, 24 * 60) if (status == "Demande d'annulation" or cancelled_after) and validated else None
        req = {
            'id': rid,
            'employee_id': str(r['id_collaborateur']),
            'leave_type': r['type_absence'],
            'start_date': as_date(r['date_debut']), 'end_date': as_date(r['date_fin']),
            'start_half': r.get('demi_journee_debut') or 'matin', 'end_half': r.get('demi_journee_fin') or 'apres-midi',
            'days': float(r['jours_ouvres']), 'recredit_days': float(r.get('jours_recredites') or 0),
            'motif': text(r.get('motif_detail')), 'comment': text(r.get('commentaire_collaborateur')),
            'status': status,
            'requires_rh': r.get('validation_rh_requise') == 'OUI',
            'manager_id': text(r.get('id_manager')), 'manager_comment': text(r.get('commentaire_manager')),
            'manager_decided_at': as_stamp(r.get('decision_manager_le')),
            'rh_id': text(r.get('id_rh')), 'rh_comment': text(r.get('commentaire_rh')), 'rh_decided_at': as_stamp(r.get('decision_rh_le')),
            'validated_at': validated,
            'cancel_comment': text(r.get('demande_annulation_motif')),
            'cancel_requested_at': cancel_requested,
            'cancel_previous_status': 'Validée' if status == "Demande d'annulation" else None,
            'cancelled_at': None,
            'justificatif_path': None, 'justificatif_name': text(r.get('justificatif_fichier')), 'justificatif_mime': None,
            'acknowledged_at': as_stamp(r.get('prise_connaissance_le')), 'acknowledged_by': text(r.get('pris_connaissance_par')),
            'recredits': [],
            # Congés déjà comptés dans le solde de référence du référentiel : ne pas les déduire une seconde fois.
            'balance_already_deducted': r.get('deja_deduite_du_solde_reference') == 'OUI',
            'source': 'historique',
            'created_at': created, 'updated_at': last,
        }
        requests.append(req)
        by_id[rid] = req

        # ---- Journal d'audit reconstitué ----
        def ev(actor, action, at, comment=None):
            events.append({'request_id': rid, 'actor_id': actor, 'actor_name': people.get(actor or '', 'RH'), 'action': action, 'comment': comment, 'created_at': at})

        emp = req['employee_id']
        ev(emp, 'creation', created, req['comment'])
        if req['leave_type'] == 'MALADIE':
            if req['acknowledged_at']:
                ev(req['acknowledged_by'], 'acknowledge', req['acknowledged_at'])
        else:
            refused = status == 'Refusée'
            if req['manager_decided_at']:
                ev(req['manager_id'], 'manager_refuse' if refused and req['manager_comment'] else 'manager_approve', req['manager_decided_at'], req['manager_comment'])
            if req['rh_decided_at']:
                ev(req['rh_id'], 'rh_refuse' if refused and not req['manager_comment'] else 'rh_approve', req['rh_decided_at'], None if req['recredit_days'] else req['rh_comment'])
            if status == 'Annulée' and not cancelled_after:
                req['cancelled_at'] = shift(created, 90)
                ev(emp, 'cancel', req['cancelled_at'], req['cancel_comment'])
            if cancel_requested:
                ev(emp, 'cancel_request', cancel_requested, req['cancel_comment'])
            if cancelled_after:
                req['cancelled_at'] = shift(cancel_requested, 120)
                ev(req['manager_id'] or req['rh_id'], 'cancel_approved', req['cancelled_at'])

    # ---- Arrêts maladie survenus pendant des congés : lien vers les jours recrédités ----
    for req in requests:
        if req['recredit_days'] and req['rh_comment']:
            match = re.search(r'ABS-\d{5}', req['rh_comment'])
            sick = by_id.get(match.group(0)) if match else None
            if sick:
                sick['recredits'].append({'request_id': req['id'], 'days': req['recredit_days']})
                events.append({'request_id': req['id'], 'actor_id': None, 'actor_name': 'Synapse 360', 'action': 'recredit',
                               'comment': f"{req['recredit_days']:g} j recrédités : arrêt maladie {sick['id']}", 'created_at': sick['created_at']})
            req['rh_comment'] = None

    if errors:
        print('Import interrompu :', *errors[:20], sep='\n- ')
        sys.exit(1)
    # Champs vides retirés pour alléger le fichier (le module les traite comme absents).
    keep = {'days', 'status', 'leave_type'}
    requests = [{k: v for k, v in q.items() if k in keep or v not in (None, [], False, 0, 0.0)} for q in requests]
    events = [{k: v for k, v in e.items() if v is not None} for e in events]
    events.sort(key=lambda e: (e['request_id'], e['created_at']))
    for i, e in enumerate(events, start=1):
        e['id'] = i
    # Format « colonnes » : noms de champs écrits une seule fois, une ligne par demande ou
    # événement (null = champ absent). Le fichier reste du texte JSON mais pèse un tiers de
    # moins, ce qui garde le dépôt sous la limite d'import de Bolt. leave-store.mjs relit
    # les deux formats (colonnes ou liste d'objets).
    def columnar(rows):
        keys = []
        for row in rows:
            keys += [k for k in row if k not in keys]
        return {'columns': keys, 'rows': [[row.get(k) for k in keys] for row in rows]}
    OUT.write_text(json.dumps({
        'source': Path(xlsx_path).name,
        'generated_at': datetime.datetime.now().replace(microsecond=0).isoformat(),
        'format': 'colonnes',
        'requests': columnar(requests), 'events': columnar(events), 'soldes': soldes
    }, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'{len(requests)} demandes, {len(events)} événements et {len(soldes)} soldes écrits dans {OUT.relative_to(ROOT.parent)}')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(1)
    main(sys.argv[1])
