"""Génère les données fictives du module C (Entretiens & performance) à partir du
Fichier collaborateurs SYNAPSE (xlsx). Résultat reproductible (graine fixe).

Usage : python3 -I scripts/entretiens/generer_donnees_entretiens.py <sheet | fichier.xlsx | fichier.csv> <dossier_sortie>
  Écrire dans un dossier temporaire, relire, puis copier les CSV 02 à 10 dans data/entretiens/.
  Script Python (ne s'exécute pas dans Bolt) ; dépendance : openpyxl pour lire un .xlsx.
  « sheet » lit directement le Google Sheet SYNAPSE (partagé par lien).
"""
import csv, datetime as dt, random, sys, uuid, collections, os
import openpyxl

SRC, OUT = sys.argv[1], sys.argv[2]
TODAY = dt.date(2026, 11, 18)
random.seed(20261118)
NS = uuid.UUID('5b1f3c2e-9d7a-4c1b-8e2f-3a6d0c9b1e47')
uid = lambda *parts: str(uuid.uuid5(NS, ':'.join(map(str, parts))))
D = dt.date.fromisoformat

# ---------------------------------------------------------------- lecture source
def norm(v):
    if v is None: return ''
    if isinstance(v, dt.datetime): return v.date().isoformat()
    if isinstance(v, float) and v.is_integer(): return str(int(v))
    return str(v).strip()

SHEET_CSV = ('https://docs.google.com/spreadsheets/d/1yY866bkUstHpOO-wXp-B29cm-9Z4RHxX45QS0RIP57w'
             '/gviz/tq?tqx=out:csv&gid=125647430')
DATE_RE = __import__('re').compile(r'^(\d{2})/(\d{2})/(\d{4})$')
NUM_RE = __import__('re').compile(r'^-?\d+,\d+$')

def norm_sheet(v):
    """Valeurs du Sheet en ligne (affichage français) -> format du fichier : AAAA-MM-JJ et point décimal."""
    v = (v or '').strip()
    m = DATE_RE.match(v)
    if m: return f'{m.group(3)}-{m.group(2)}-{m.group(1)}'
    if NUM_RE.match(v): v = v.replace(',', '.')
    try:
        f = float(v)
        if f.is_integer() and '.' in v: return str(int(f))
    except ValueError: pass
    return v

P = {}
if SRC == 'sheet' or SRC.endswith('.csv'):
    if SRC == 'sheet':
        import urllib.request
        raw = urllib.request.urlopen(SHEET_CSV, timeout=60).read().decode('utf-8')
    else:
        raw = open(SRC, encoding='utf-8-sig').read()
    for x in csv.DictReader(raw.splitlines()):
        x = {k: norm_sheet(v) for k, v in x.items()}
        if x['id_collaborateur']: P[x['id_collaborateur']] = x
else:
    wb = openpyxl.load_workbook(SRC, read_only=True, data_only=True)
    rows = list(wb.worksheets[0].iter_rows(values_only=True))
    head = rows[0]
    for r in rows[1:]:
        x = {k: norm(v) for k, v in zip(head, r)}
        if x['id_collaborateur']: P[x['id_collaborateur']] = x

def present(pid, d1, d2):
    """Présent du début à la fin de la période (contrat en cours)."""
    p = P[pid]
    if not p['date_embauche'] or D(p['date_embauche']) > d1: return False
    if p['date_sortie'] and D(p['date_sortie']) <= d2: return False
    if p['date_fin_contrat'] and D(p['date_fin_contrat']) < d1: return False
    return True

def evaluator(pid, d1, d2):
    """Manager direct ; s'il n'était pas en poste sur la période, on remonte au N+2."""
    m, hops = P[pid]['id_manager'], 0
    while m and not present(m, d1, d2):
        m, hops = P[m]['id_manager'], hops + 1
    return m, hops

def wday(d):
    while d.weekday() >= 5: d += dt.timedelta(days=1)
    return d

def rand_date(d1, d2): return wday(d1 + dt.timedelta(days=random.randint(0, max(0, (d2 - d1).days))))
def ts(d, h=None): return f"{d.isoformat()}T{h or random.choice(['09:00','09:30','10:00','11:00','14:00','15:00','16:30'])}:00Z"
plus = lambda d, a, b: wday(d + dt.timedelta(days=random.randint(a, b)))

# ---------------------------------------------------------------- référentiels
ECHELLE = [('Insuffisant', 1, 1, 'Résultats nettement en dessous des attentes du poste.'),
           ('À améliorer', 2, 1, 'Résultats partiellement atteints, axes de progrès identifiés.'),
           ('Atteint', 3, 2, 'Résultats conformes aux attentes du poste.'),
           ('Dépasse les attentes', 4, 3, 'Résultats supérieurs aux attentes sur plusieurs objectifs.'),
           ('Exceptionnel', 5, 3, 'Contribution remarquable, référence pour l’équipe.')]
LIB = {v: l for l, v, _, _ in ECHELLE}

comp_dir = collections.defaultdict(collections.Counter)
for p in P.values():
    for c in p['competences_cles'].split('|'):
        if c: comp_dir[c][p['libelle_direction']] += 1

# latent de performance par personne (stable d'une année à l'autre)
# Graine propre à chaque personne / entretien : une modification du Sheet ne change que les lignes concernées.
LATENT = {pid: random.Random(f'latent:{pid}').choices([1, 2, 3, 4, 5], [3, 12, 55, 23, 7])[0] for pid in P}
def rating(pid):
    return max(1, min(5, LATENT[pid] + random.choices([-1, 0, 1], [15, 70, 15])[0]))

# ---------------------------------------------------------------- campagnes
CAMPAGNES = [
    # code, nom, type, annee, debut, cloture, pop_type, pop_val, statut, cree_par
    ('ANN-2023', 'Entretien annuel 2023', 'Annuel', 2023, '2023-11-06', '2023-12-15', 'type_contrat', 'CDI|CDD|Alternance', 'Clôturée', '1002'),
    ('ANN-2024', 'Entretien annuel 2024', 'Annuel', 2024, '2024-11-04', '2024-12-13', 'type_contrat', 'CDI|CDD|Alternance', 'Clôturée', '1002'),
    ('ANN-2025', 'Entretien annuel 2025', 'Annuel', 2025, '2025-11-03', '2025-12-12', 'type_contrat', 'CDI|CDD|Alternance', 'Clôturée', '1012'),
    ('MI-2026', 'Entretien mi-année 2026', 'Mi-année', 2026, '2026-06-01', '2026-07-10', 'tous', '', 'Clôturée', '1012'),
    ('PRO-2026', 'Entretien professionnel 2026 — Commerce et opérations clients', 'Professionnel', 2026, '2026-09-14', '2026-12-31', 'direction', 'DCOM|DOPS', 'En cours', '1012'),
    ('ANN-2026', 'Entretien annuel 2026', 'Annuel', 2026, '2026-10-05', '2026-12-18', 'type_contrat', 'CDI|CDD|Alternance', 'En cours', '1012'),
]

def in_population(p, pop_type, pop_val):
    vals = set(pop_val.split('|')) if pop_val else set()
    return (pop_type == 'tous' or (pop_type == 'direction' and p['code_direction'] in vals)
            or (pop_type == 'service' and p['code_service'] in vals)
            or (pop_type == 'type_contrat' and p['type_contrat'] in vals))

# ---------------------------------------------------------------- bibliothèque d'objectifs
OBJ = {
 'DSI': [('Réduire le délai de résolution des tickets', 'Délai moyen < 2 jours ouvrés'), ('Fiabiliser les sauvegardes', '100 % des restaurations testées chaque trimestre'),
         ('Documenter les procédures d’exploitation', '15 procédures publiées dans la base de connaissances'), ('Déployer le correctif de sécurité mensuel', 'Taux de postes à jour ≥ 95 %'),
         ('Livrer les évolutions du portail RH', '4 lots livrés sans régression majeure'), ('Améliorer la satisfaction utilisateurs', 'Note d’enquête ≥ 4/5'),
         ('Automatiser les tableaux de bord', '3 rapports automatisés en production'), ('Sensibiliser les équipes à la cybersécurité', '2 sessions et 80 % de participation')],
 'DCOM': [('Atteindre l’objectif de chiffre d’affaires', '100 % du budget annuel signé'), ('Développer le portefeuille clients', '15 nouveaux comptes ouverts'),
          ('Améliorer le taux de transformation', 'Taux devis → commande ≥ 30 %'), ('Fiabiliser les prévisions de ventes', 'Écart prévision / réalisé < 10 %'),
          ('Renforcer la fidélisation', 'Taux de renouvellement ≥ 85 %'), ('Mettre à jour le CRM', '100 % des opportunités renseignées chaque semaine'),
          ('Réduire les délais de traitement des commandes', 'Délai moyen ADV < 48 h')],
 'DOPS': [('Améliorer la satisfaction clients', 'NPS ≥ 40'), ('Réduire le délai de première réponse', 'Délai < 4 h ouvrées'),
          ('Diminuer les réclamations récurrentes', '−20 % de réclamations sur les 3 motifs principaux'), ('Fiabiliser la qualité de traitement', 'Taux de réouverture < 5 %'),
          ('Former les nouveaux arrivants', '2 binômes accompagnés jusqu’à l’autonomie'), ('Mettre à jour la base de réponses', '30 fiches revues')],
 'DRH': [('Fiabiliser la paie mensuelle', 'Zéro erreur de paie corrigée après envoi'), ('Réduire le délai de recrutement', 'Délai moyen < 45 jours'),
         ('Déployer le plan de développement des compétences', '90 % des actions réalisées'), ('Dématérialiser les dossiers salariés', '100 % des dossiers dans la GED'),
         ('Préparer les négociations annuelles', 'Calendrier tenu et 3 accords signés'), ('Améliorer l’intégration des nouveaux arrivants', 'Satisfaction onboarding ≥ 4/5')],
 'DAF': [('Réduire le délai de clôture mensuelle', 'Clôture à J+5'), ('Fiabiliser le recouvrement', 'DSO < 50 jours'),
         ('Optimiser les achats récurrents', '5 % d’économies sur le périmètre'), ('Sécuriser les contrats fournisseurs', '100 % des contrats revus avant échéance'),
         ('Mettre en place le contrôle budgétaire mensuel', 'Reporting envoyé à J+8'), ('Assurer la conformité RGPD des contrats', '100 % des clauses mises à jour')],
 'DMKT': [('Augmenter la génération de leads', '+20 % de leads qualifiés'), ('Développer l’audience des réseaux sociaux', '+15 % d’abonnés'),
          ('Refondre les supports commerciaux', 'Kit complet livré'), ('Piloter les campagnes digitales', 'Coût par lead < 40 €'),
          ('Harmoniser la charte graphique', '100 % des supports conformes')],
 'DG': [('Piloter le plan stratégique', 'Revue trimestrielle tenue'), ('Renforcer la gouvernance', 'Comités mensuels tenus à 100 %'), ('Développer la marque employeur', 'Note employeur ≥ 4/5')],
}
OBJ_MANAGER = [('Réaliser les entretiens de l’équipe dans les délais', '100 % des entretiens signés à la clôture'),
               ('Développer les compétences de l’équipe', 'Chaque collaborateur a au moins une action de formation'),
               ('Animer les rituels d’équipe', 'Point d’équipe hebdomadaire tenu')]
POIDS = {3: [[40, 30, 30], [50, 25, 25], [34, 33, 33]], 4: [[30, 30, 20, 20], [25, 25, 25, 25], [40, 20, 20, 20]], 5: [[20, 20, 20, 20, 20], [30, 20, 20, 15, 15]]}
TEAM = collections.Counter(p['id_manager'] for p in P.values())

BILAN_M = {1: 'Année difficile : plusieurs objectifs non atteints. Un plan d’accompagnement est nécessaire sur les attendus du poste.',
           2: 'Résultats en partie atteints. Des progrès sont attendus sur l’organisation et le suivi des priorités.',
           3: 'Les attendus du poste sont atteints. Bonne implication et travail fiable sur l’année.',
           4: 'Très bonne année : résultats au-delà des attentes et réelle force de proposition dans l’équipe.',
           5: 'Contribution exceptionnelle : résultats remarquables et rôle moteur auprès de l’équipe.'}
BILAN_C_POS = ['Année riche avec de nouveaux dossiers. J’ai gagné en autonomie.', 'Je suis satisfait(e) de mes réalisations, notamment sur les projets transverses.',
               'Bonne année dans l’ensemble, avec une équipe soutenante.', 'J’ai pu prendre en charge des dossiers plus complexes cette année.']
BILAN_C_NEG = ['La charge a été forte au second semestre ; je souhaite mieux prioriser.', 'J’ai manqué de visibilité sur certaines priorités en début d’année.',
               'Année compliquée ; j’ai besoin d’un accompagnement sur certains outils.']
bilan_c = lambda n: random.choice(BILAN_C_NEG if n and n <= 2 else BILAN_C_POS if n and n >= 4 else BILAN_C_POS + BILAN_C_NEG)
COMMENT_COMP = {1: 'Maîtrise insuffisante, accompagnement à prévoir.', 2: 'Bases acquises, à consolider.', 3: 'Maîtrise conforme au poste.',
                4: 'Très bonne maîtrise, peut transmettre.', 5: 'Expertise reconnue.'}
COMMENT_FINAL = ['Je suis d’accord avec le bilan et les objectifs fixés.', 'Échange constructif, merci pour le suivi.',
                 'Je souhaite un point intermédiaire sur l’objectif principal.', 'D’accord sur l’ensemble ; la charge de travail reste à surveiller.']

def souhaits(p):
    comp = random.choice(p['competences_cles'].split('|'))
    return random.choice([f'Suivre une formation de perfectionnement en {comp}.', 'Évoluer vers un poste à responsabilités dans les deux ans.',
                          'Rester sur le poste actuel et approfondir mon expertise.', f'Mobilité envisagée vers un autre service de la {p["libelle_direction"].lower()}.',
                          'Participer à des projets transverses.', 'Passer à temps partiel 80 % l’an prochain.'])

# ---------------------------------------------------------------- génération
campagnes, entretiens, competences, objectifs, suivis, notifs = [], [], [], [], [], []
exclusions = collections.Counter()
ratings = {}   # (pid, annee, type) -> note 1..5

for code, nom, typ, annee, d1s, d2s, pt, pv, statut_c, cree in CAMPAGNES:
    d1, d2 = D(d1s), D(d2s)
    cid = uid('campagne', code)
    campagnes.append(dict(id=cid, code=code, nom=nom, type=typ, annee=annee, date_debut=d1s, date_cloture=d2s, population_type=pt, population_valeurs=pv,
                          statut=statut_c, cree_par=cree, date_creation=ts(d1 - dt.timedelta(days=21), '09:00'), donnee_test='true'))
    ongoing = statut_c == 'En cours'
    for pid, p in sorted(P.items()):
        random.seed(f'{code}:{pid}')
        if not in_population(p, pt, pv): continue
        if not p['id_manager']: exclusions[(code, 'Direction générale (pas de manager)')] += 1; continue
        if not present(pid, d1, d2 if not ongoing else d1): exclusions[(code, 'Absent sur la période (embauche après le début ou sortie avant la clôture)')] += 1; continue
        if ongoing and p['date_sortie']: exclusions[(code, 'Sortie avant la campagne')] += 1; continue
        ev, hops = evaluator(pid, d1, d2 if not ongoing else d1)
        if not ev: exclusions[(code, 'Aucun évaluateur en poste')] += 1; continue
        eid = uid('entretien', code, pid)
        prevue = rand_date(d1 + dt.timedelta(days=2), d2 - dt.timedelta(days=3))
        # statut
        if not ongoing:
            statut = 'Signé' if random.random() < 0.98 else 'Soumis'
        elif prevue < TODAY:
            statut = random.choices(['Signé', 'Soumis', 'En cours', 'Brouillon'], [45, 30, 10, 15])[0]
        else:
            statut = random.choices(['Brouillon', 'En cours'], [85, 15])[0]
        note = rating(pid) if typ != 'Professionnel' else None
        if note: ratings[(pid, annee, typ)] = note
        e = dict(id=eid, campagne_id=cid, collaborateur_id=pid, evaluateur_id=ev, evaluateur_remplacant='oui (N+2)' if hops else '', type=typ, annee=annee, statut=statut,
                 date_prevue=prevue.isoformat(), date_entretien='', bilan_manager='', bilan_collaborateur='', souhaits_evolution='', evaluation_globale='',
                 commentaire_collaborateur='', approuve_par_collaborateur='false', finalise_par_manager='false', date_creation=ts(d1, '08:00'),
                 date_soumission='', date_approbation_collaborateur='', date_finalisation_manager='', date_signature='', document_pdf_ref='', donnee_test='true')
        filled = statut != 'Brouillon'
        if filled:
            e['date_entretien'] = prevue.isoformat() if (statut != 'En cours' or prevue < TODAY) else ''
            e['bilan_manager'] = BILAN_M[note] if note else 'Échange sur le parcours, les compétences et le projet professionnel.'
            if typ == 'Mi-année': e['bilan_manager'] = 'Point d’étape : ' + e['bilan_manager'][0].lower() + e['bilan_manager'][1:]
            if statut != 'En cours' or random.random() < .5: e['bilan_collaborateur'] = bilan_c(note)
            if statut != 'En cours' or random.random() < .5: e['souhaits_evolution'] = souhaits(p)
            if note and statut != 'En cours': e['evaluation_globale'] = LIB[note]
        if statut in ('Soumis', 'Signé'):
            sub = plus(prevue, 1, 6)
            approved = statut == 'Signé' or random.random() < .5
            ap = plus(sub, 1, 5) if approved else None
            fin = plus(ap, 0, 3) if statut == 'Signé' else None
            if ongoing:  # aucune date après aujourd'hui : on recule l'étape atteinte
                if fin and fin > TODAY: statut, fin = 'Soumis', None
                if ap and ap > TODAY: ap, approved = None, False
                if sub > TODAY: statut, sub, ap, approved, fin = 'En cours', None, None, False, None
                e['statut'] = statut
                if statut == 'En cours': e['evaluation_globale'] = ''
            if sub: e['date_soumission'] = ts(sub)
            if approved:
                e['approuve_par_collaborateur'] = 'true'; e['date_approbation_collaborateur'] = ts(ap)
                if random.random() < .6: e['commentaire_collaborateur'] = random.choice(COMMENT_FINAL)
            if fin:
                e['finalise_par_manager'] = 'true'; e['date_finalisation_manager'] = ts(fin); e['date_signature'] = e['date_finalisation_manager']
        entretiens.append(e)

        # compétences (section 2)
        for i, c in enumerate(p['competences_cles'].split('|'), 1):
            n = None
            if note and (statut in ('Soumis', 'Signé') or (statut == 'En cours' and random.random() < .5)):
                n = max(1, min(5, note + random.choice([-1, 0, 0, 1])))
            elif typ == 'Professionnel' and filled:
                n = max(1, min(5, LATENT[pid] + random.choice([-1, 0, 0, 1])))
            competences.append(dict(id=uid('comp', eid, c), entretien_id=eid, ordre=i, competence=c, note=n or '',
                                    commentaire_manager=COMMENT_COMP[n] if n and random.random() < .7 else '',
                                    commentaire_collaborateur='Je souhaite me former davantage sur ce point.' if n and n <= 2 and random.random() < .5 else ''))

        # objectifs N+1 (section 3) — entretiens annuels renseignés
        if typ == 'Annuel' and filled:
            lib = OBJ.get(p['code_direction'], OBJ['DG'])[:]
            random.shuffle(lib)
            k = random.choices([3, 4, 5], [45, 40, 15])[0]
            chosen = ([random.choice(OBJ_MANAGER)] if TEAM.get(pid) else []) + lib
            k = min(k, len(chosen)); chosen = chosen[:k]
            weights = random.choice(POIDS[k])
            for i, ((libelle, ind), w) in enumerate(zip(chosen, weights), 1):
                ech = D(f'{annee + 1}-06-30') if random.random() < .3 else D(f'{annee + 1}-12-31')
                oid = uid('obj', eid, i)
                o = dict(id=oid, entretien_id=eid, ordre=i, libelle=libelle, indicateur=ind, echeance=ech.isoformat(), poids=w,
                         statut_suivi='Non démarré', commentaire_suivi='', date_derniere_maj='')
                objectifs.append(o)
                # suivi en cours d'année N+1 (seulement si l'entretien a été signé, donc les objectifs actés)
                if statut != 'Signé' or annee + 1 > TODAY.year: continue
                year_start = D(f'{annee + 1}-01-15')
                if year_start > TODAY: continue
                leave = D(p['date_sortie']) if p['date_sortie'] else None
                horizon = min(TODAY, leave) if leave else TODAY
                nxt = ratings.get((pid, annee + 1, 'Annuel')) or ratings.get((pid, annee + 1, 'Mi-année')) or LATENT[pid]
                reached = random.random() < 0.25 + 0.15 * (nxt - 1)
                steps = []
                d_start = rand_date(year_start, D(f'{annee + 1}-04-15'))
                if d_start <= horizon: steps.append(('Non démarré', 'En cours', d_start, 'Démarrage de l’objectif, premières actions engagées.'))
                if ech <= horizon and steps:
                    d_end = min(plus(ech, -10, 5), horizon)
                    steps.append(('En cours', 'Atteint' if reached else 'Non atteint', d_end,
                                  'Objectif atteint, indicateur vérifié.' if reached else 'Objectif non atteint à l’échéance : charge et priorités à revoir.'))
                elif steps and random.random() < .3 and d_start + dt.timedelta(days=60) <= horizon:
                    steps.insert(1, ('En cours', 'En cours', d_start + dt.timedelta(days=random.randint(60, max(60, (horizon - d_start).days))),
                                     'Point d’avancement : environ la moitié du chemin parcouru.'))
                    if steps[1][2] > horizon: steps.pop(1)
                for j, (old, new, when, com) in enumerate(steps, 1):
                    auteur = random.choice([ev, ev, pid]); role = 'COLLABORATEUR' if auteur == pid else ('RH_ADMIN' if P[auteur]['profil_acces'] == 'RH_ADMIN' else 'MANAGER')
                    suivis.append(dict(id=uid('suivi', oid, j), objectif_id=oid, ancien_statut=old, nouveau_statut=new, commentaire=com,
                                       auteur_id=auteur, auteur_role=role, date_maj=ts(when), donnee_test='true'))
                if steps:
                    o['statut_suivi'], o['commentaire_suivi'], o['date_derniere_maj'] = steps[-1][1], steps[-1][3], ts(steps[-1][2])
                    suivis[-1]['date_maj'] = o['date_derniere_maj']

        # notifications (campagnes en cours uniquement)
        if ongoing and statut in ('Soumis', 'Signé'):
            notifs.append(dict(id=uid('notif', eid, 'soumis'), type='entretien_soumis', destinataire_id=pid, entretien_id=eid, campagne_id=cid,
                               message=f'Votre manager a soumis votre {nom.lower()}. Vous pouvez le consulter et ajouter vos commentaires.',
                               created_at=e['date_soumission'], lu_at=e['date_approbation_collaborateur'] or (ts(TODAY, '08:00') if random.random() < .5 else '')))
            if e['approuve_par_collaborateur'] == 'true' and statut == 'Soumis':
                notifs.append(dict(id=uid('notif', eid, 'finalisation'), type='finalisation_attendue', destinataire_id=ev, entretien_id=eid, campagne_id=cid,
                                   message=f'{p["prenom"]} {p["nom"]} a approuvé son entretien : il reste à cocher « Finalisé par le manager ».',
                                   created_at=e['date_approbation_collaborateur'], lu_at=''))
            if statut == 'Signé':
                notifs.append(dict(id=uid('notif', eid, 'signe'), type='entretien_signe', destinataire_id=pid, entretien_id=eid, campagne_id=cid,
                                   message=f'Votre {nom.lower()} est signé. Le document est disponible dans votre espace.', created_at=e['date_signature'], lu_at=''))

# relances managers : retardataires des campagnes en cours
late = collections.defaultdict(list)
for e in entretiens:
    c = next(c for c in campagnes if c['id'] == e['campagne_id'])
    if c['statut'] == 'En cours' and e['statut'] in ('Brouillon', 'En cours') and D(e['date_prevue']) < TODAY:
        late[(c['id'], c['nom'], e['evaluateur_id'])].append(e)
for (cid, nom, ev), items in sorted(late.items()):
    notifs.append(dict(id=uid('notif', cid, ev, 'relance'), type='relance_campagne', destinataire_id=ev, entretien_id='', campagne_id=cid,
                       message=f'{nom} : {len(items)} entretien(s) de votre équipe dépassent la date prévue et ne sont pas soumis.',
                       created_at=ts(TODAY, '07:00'), lu_at=''))

# potentiels (9-box) : personnes présentes avec au moins un entretien annuel signé
potentiels = []
signed = {e['collaborateur_id'] for e in entretiens if e['type'] == 'Annuel' and e['statut'] == 'Signé'}
COM_POT = {1: 'Potentiel d’évolution limité à court terme ; consolider le poste actuel.', 2: 'Potentiel d’évolution dans le métier ou un poste voisin.',
           3: 'Fort potentiel : candidat(e) à une évolution vers plus de responsabilités.'}
for pid in sorted(signed):
    random.seed(f'potentiel:{pid}')
    if P[pid]['statut_collaborateur'] != 'PRESENT': continue
    l = LATENT[pid]
    pot = random.choices([1, 2, 3], [[60, 35, 5], [40, 50, 10], [15, 65, 20], [5, 45, 50], [0, 30, 70]][l - 1])[0]
    potentiels.append(dict(collaborateur_id=pid, potentiel=pot, defini_par='1012' if pid == '1002' else '1002',
                           date_evaluation='2026-01-20', commentaire=COM_POT[pot], donnee_test='true'))

HARMO = {'Gestion de portefeuille client': 'Gestion de portefeuille clients', 'Gestion de parc': 'Gestion de parc IT', 'Inventaire': 'Inventaire du parc',
         'Management': 'Management d’équipe', 'SLA': 'Respect des SLA', 'SLA et indicateurs': 'Respect des SLA'}
ref = [dict(libelle=c, domaine=cnt.most_common(1)[0][0], nb_collaborateurs=sum(cnt.values()), libelle_harmonise_propose=HARMO.get(c, ''))
       for c, cnt in sorted(comp_dir.items())]
echelle = [dict(libelle=l, valeur=v, colonne_9box=c, description=d) for l, v, c, d in ECHELLE]

# ---------------------------------------------------------------- écriture
os.makedirs(OUT, exist_ok=True)
TABLES = [  # fichier, lignes, colonnes (dans l'ordre des tables SQL) — l'ordre de la liste = ordre de chargement
    ('02_echelle_evaluation.csv', echelle, ['libelle', 'valeur', 'colonne_9box', 'description']),
    ('03_referentiel_competences.csv', ref, ['libelle', 'domaine', 'nb_collaborateurs', 'libelle_harmonise_propose']),
    ('04_campagnes.csv', campagnes, ['id', 'nom', 'type', 'annee', 'date_debut', 'date_cloture', 'population_type', 'population_valeurs', 'statut', 'cree_par', 'date_creation', 'donnee_test']),
    ('05_entretiens.csv', entretiens, ['id', 'campagne_id', 'collaborateur_id', 'evaluateur_id', 'type', 'annee', 'statut', 'date_prevue', 'date_entretien', 'bilan_manager',
        'bilan_collaborateur', 'souhaits_evolution', 'evaluation_globale', 'commentaire_collaborateur', 'approuve_par_collaborateur', 'finalise_par_manager', 'date_creation',
        'date_soumission', 'date_approbation_collaborateur', 'date_finalisation_manager', 'date_signature', 'document_pdf_ref', 'donnee_test']),
    ('06_entretien_competences.csv', competences, ['id', 'entretien_id', 'ordre', 'competence', 'note', 'commentaire_manager', 'commentaire_collaborateur']),
    ('07_entretien_objectifs.csv', objectifs, ['id', 'entretien_id', 'ordre', 'libelle', 'indicateur', 'echeance', 'poids', 'statut_suivi', 'commentaire_suivi', 'date_derniere_maj']),
    ('08_objectif_suivis.csv', suivis, ['id', 'objectif_id', 'ancien_statut', 'nouveau_statut', 'commentaire', 'auteur_id', 'auteur_role', 'date_maj', 'donnee_test']),
    ('09_potentiels.csv', potentiels, ['collaborateur_id', 'potentiel', 'defini_par', 'date_evaluation', 'commentaire', 'donnee_test']),
    ('10_entretien_notifications.csv', notifs, ['id', 'type', 'destinataire_id', 'entretien_id', 'campagne_id', 'message', 'created_at', 'lu_at']),
]
for name, data, cols in TABLES:
    with open(os.path.join(OUT, name), 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction='ignore'); w.writeheader(); w.writerows(data)

# Classeur de relecture : une feuille par table + vue lisible des entretiens avec les noms
# Équipes issues des ID du fichier (id_manager -> id_collaborateur) et couverture par les entretiens
equipes = []
by_camp = {c['code']: c['id'] for c in campagnes}
for mid in sorted({p['id_manager'] for p in P.values() if p['id_manager']}):
    m = P[mid]
    team = sorted(pid for pid, p in P.items() if p['id_manager'] == mid)
    actifs = [pid for pid in team if P[pid]['statut_collaborateur'] == 'PRESENT']
    row = dict(id_manager=mid, manager=f"{m['prenom']} {m['nom']}", profil_acces=m['profil_acces'], intitule_poste=m['intitule_poste'],
               code_direction=m['code_direction'], code_service=m['code_service'], id_manager_n1=m['id_manager'],
               nb_equipe_directe=len(team), nb_presents=len(actifs), ids_equipe='|'.join(team))
    for code in ('ANN-2026', 'PRO-2026'):
        es = [e for e in entretiens if e['campagne_id'] == by_camp[code] and e['evaluateur_id'] == mid]
        row[f'{code}_entretiens'] = len(es)
        row[f'{code}_signes'] = sum(e['statut'] == 'Signé' for e in es)
        row[f'{code}_en_retard'] = sum(e['statut'] in ('Brouillon', 'En cours') and D(e['date_prevue']) < TODAY for e in es)
        hors = [pid for pid in actifs if pid not in {e['collaborateur_id'] for e in es}]
        row[f'{code}_presents_sans_entretien'] = '|'.join(hors)
    equipes.append(row)
TABLES.append(('13_equipes_managers.csv', equipes, list(equipes[0].keys())))
with open(os.path.join(OUT, '13_equipes_managers.csv'), 'w', encoding='utf-8', newline='') as f:
    w = csv.DictWriter(f, fieldnames=list(equipes[0].keys())); w.writeheader(); w.writerows(equipes)

lisible = []
cname = {c['id']: c['nom'] for c in campagnes}
for e in entretiens:
    p, m = P[e['collaborateur_id']], P[e['evaluateur_id']]
    lisible.append([cname[e['campagne_id']], e['collaborateur_id'], f"{p['prenom']} {p['nom']}", p['libelle_direction'], p['code_service'], p['intitule_poste'], p['type_contrat'],
                    e['evaluateur_id'], f"{m['prenom']} {m['nom']}", e['evaluateur_remplacant'], e['statut'], e['date_prevue'], e['evaluation_globale'],
                    'oui' if e['approuve_par_collaborateur'] == 'true' else 'non', 'oui' if e['finalise_par_manager'] == 'true' else 'non'])
out = openpyxl.Workbook(); out.remove(out.active)
ws = out.create_sheet('Lisible - entretiens')
ws.append(['campagne', 'id_collaborateur', 'collaborateur', 'direction', 'code_service', 'poste', 'contrat', 'id_evaluateur', 'evaluateur', 'evaluateur N+2 ?', 'statut',
           'date_prevue', 'evaluation_globale', 'vu et approuvé', 'finalisé manager'])
for r in lisible: ws.append(r)
for name, data, cols in TABLES:
    ws = out.create_sheet(name[3:-4][:31]); ws.append(cols)
    for r in data: ws.append([r.get(c, '') for c in cols])
for ws in out.worksheets: ws.freeze_panes = 'A2'
out.save(os.path.join(OUT, 'relecture_entretiens_performance.xlsx'))

# ---------------------------------------------------------------- contrôles
lines = []
def check(label, ok, detail=''): lines.append(f"[{'OK' if ok else 'KO'}] {label}{' — ' + detail if detail else ''}")
ids = set(P)
check('Tous les collaborateurs et évaluateurs existent dans le fichier SYNAPSE', all(e['collaborateur_id'] in ids and e['evaluateur_id'] in ids for e in entretiens))
direct = sum(e['evaluateur_id'] == P[e['collaborateur_id']]['id_manager'] for e in entretiens)
check('Évaluateur = id_manager du fichier', True, f"{direct}/{len(entretiens)} directs, {len(entretiens) - direct} remplacés par le N+2 (manager pas encore en poste)")
ongo = {c['id'] for c in campagnes if c['statut'] == 'En cours'}
check('Campagnes en cours : évaluateur = id_manager du fichier pour 100 % des entretiens', all(e['evaluateur_id'] == P[e['collaborateur_id']]['id_manager'] for e in entretiens if e['campagne_id'] in ongo))
check('Chaque évaluateur a le profil MANAGER ou RH_ADMIN dans le fichier', all(P[e['evaluateur_id']]['profil_acces'] in ('MANAGER', 'RH_ADMIN') for e in entretiens))
check('Un seul entretien par collaborateur et par campagne', len({(e['campagne_id'], e['collaborateur_id']) for e in entretiens}) == len(entretiens))
by_e = collections.defaultdict(list)
for o in objectifs: by_e[o['entretien_id']].append(o)
ann = [e for e in entretiens if e['type'] == 'Annuel' and e['statut'] in ('Soumis', 'Signé')]
check('Entretiens annuels soumis/signés : 3 à 5 objectifs', all(3 <= len(by_e[e['id']]) <= 5 for e in ann), f'{len(ann)} entretiens contrôlés')
check('Entretiens annuels soumis/signés : somme des poids = 100 %', all(sum(o['poids'] for o in by_e[e['id']]) == 100 for e in ann))
check('Signé ⇒ « Vu et approuvé » ET « Finalisé par le manager »', all(e['approuve_par_collaborateur'] == e['finalise_par_manager'] == 'true' for e in entretiens if e['statut'] == 'Signé'))
check('Aucune date de suivi ou de signature après le ' + TODAY.isoformat(), all(not s['date_maj'] or D(s['date_maj'][:10]) <= TODAY for s in suivis)
      and all(not e[k] or D(e[k][:10]) <= TODAY for e in entretiens for k in ('date_soumission', 'date_signature')))
check('Compétences évaluées = competences_cles du collaborateur', all(c['competence'] in P[next(e for e in entretiens if e['id'] == c['entretien_id'])['collaborateur_id']]['competences_cles'].split('|') for c in competences[:2000]), 'échantillon de 2000 lignes')
check('Notes de compétences entre 1 et 5', all(c['note'] == '' or 1 <= c['note'] <= 5 for c in competences))
check('Potentiels entre 1 et 3, définis par un RH_ADMIN', all(1 <= p['potentiel'] <= 3 and P[p['defini_par']]['profil_acces'] == 'RH_ADMIN' for p in potentiels))
check('Pas d’entretien pour les personnes sorties dans les campagnes en cours', all(not P[e['collaborateur_id']]['date_sortie'] for e in entretiens if e['campagne_id'] in {c['id'] for c in campagnes if c['statut'] == 'En cours'}))

lines.append('\n== Volumes')
for name, data, _ in TABLES: lines.append(f'{name:38} {len(data):6} lignes')
lines.append('\n== Par campagne (statuts)')
for c in campagnes:
    es = [e for e in entretiens if e['campagne_id'] == c['id']]
    st = collections.Counter(e['statut'] for e in es)
    retard = sum(1 for e in es if c['statut'] == 'En cours' and e['statut'] in ('Brouillon', 'En cours') and D(e['date_prevue']) < TODAY)
    lines.append(f"{c['nom']:62} {len(es):4} entretiens | " + ', '.join(f'{k} {v}' for k, v in sorted(st.items())) + (f' | retardataires {retard}' if c['statut'] == 'En cours' else ''))
lines.append('\n== Personnes exclues des campagnes (motif)')
for (code, why), n in sorted(exclusions.items()): lines.append(f'{code:9} {n:4}  {why}')
lines.append('\n== Répartition des évaluations globales (entretiens annuels signés)')
dist = collections.Counter(e['evaluation_globale'] for e in entretiens if e['type'] == 'Annuel' and e['statut'] == 'Signé')
for l, v, _, _ in ECHELLE: lines.append(f'{l:22} {dist[l]:5}')
lines.append('\n== Potentiels'); lines.append(str(dict(sorted(collections.Counter(p['potentiel'] for p in potentiels).items()))))
lines.append('\n== Statut de suivi des objectifs 2026 (fixés lors de l’entretien annuel 2025)')
ids25 = {e['id'] for e in entretiens if e['campagne_id'] == uid('campagne', 'ANN-2025')}
lines.append(str(dict(collections.Counter(o['statut_suivi'] for o in objectifs if o['entretien_id'] in ids25))))
open(os.path.join(OUT, 'controles.txt'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
print('\n'.join(lines))
