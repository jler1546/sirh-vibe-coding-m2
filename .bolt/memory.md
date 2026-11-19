# Project memory

## Product intent & audience

- Application RH française de gestion des contrats et échéances (CDD, stages, périodes d'essai, ancienneté).
- Utilisateurs internes avec rôles : `RH_ADMIN` (accès total), `MANAGER` (limité à son équipe).

## Brand personality & voice

- Interface et messages en français.
- Ton administratif/fonctionnel, clair et direct.

## Visual design & UX direction

- Styles centralisés dans `styles.css` ; réutiliser les classes et composants existants plutôt que d'en créer de nouveaux.
- En-tête standard : logo, icône cloche avec badge rouge, avatar + rôle.
- Couleurs sémantiques pour l'urgence : rouge (< 15j), orange (15–29j), vert (30–60j), neutre au-delà.
- Bandeau bleu d'information pour les managers.
- Tableaux distincts par type d'alerte ; filtres type/urgence + bouton de réinitialisation.
- Layout responsive.

## Decisions, constraints & rationale

- Serveur custom via `server.mjs` (Node ESM) ; routes API ajoutées à la suite des routes existantes.
- Pages privées listées explicitement dans le serveur ; accès protégé par session (redirection login sans session, API renvoie 401).
- Endpoint `GET /api/alertes?type=&urgence=` : filtrage par rôle côté serveur via `alertPeople` ; renvoie 3 listes triées par jours restants croissants + compteurs.
- Logique métier isolée dans `alert-services.js` :
  - Fin de CDD/Stage : jalons J-60/J-30/J-15, alerte active de J-60 à la date de fin incluse.
  - Période d'essai : durée par catégorie (Employé 2 mois, TAM 3, Cadre 4), mois calendaires, gestion du 29 février.
  - Ancienneté : paliers 1/5/10/15/20 ans, prochain anniversaire uniquement.
  - `computeUrgence(joursRestants)` partagée.
- Tests existants à maintenir verts après chaque modification.

## Open questions & assumptions

- Conventions de test et runner à confirmer (tests mentionnés comme passants, framework non précisé).
- Structure exacte des données de démo et des rôles au-delà de RH_ADMIN/MANAGER à valider.
- Format attendu de la liste « pages privées » supposé être un tableau de noms de fichiers HTML dans `server.mjs`.
