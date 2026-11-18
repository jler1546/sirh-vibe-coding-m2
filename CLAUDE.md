# Consignes pour Claude (Synapse 360)

## « Vérifie les données »

Quand l'utilisateur demande de vérifier les données (« vérifie les données », « contrôle les données », etc.) :

1. Lancer `npm run dev` si aucun référentiel local n'existe encore, puis `npm run verifier:donnees`.
   Le script (`scripts/verifier-donnees.mjs`, lecture seule) rejoue **tous les contrôles de l'onglet
   Tableau de bord → Qualité des données** (`QUALITY_CHECKS`, `POSITION_CHECKS` dans `adp-rules.js`)
   et ajoute des contrôles complémentaires : référentiel (doublons, boucles hiérarchiques, services sans
   libellé, cohérence avec le CSV de démo), historiques (absences, événements de l'index égalité),
   fichiers de démo des autres modules (`data/demo-sirh-complet/`) et référentiel des positions
   (`data/adp-demo/positions-collaborateurs.csv`).
2. **Aller au-delà du script** : chercher d'autres incohérences dans les données (valeurs aberrantes,
   règles légales, logique métier, cohérence entre fichiers) et le signaler explicitement.
3. Restituer : erreurs, points à vérifier, nouveaux constats hors script ; proposer d'ajouter chaque
   nouveau constat utile comme contrôle permanent dans Qualité des données (et dans le script).
4. Ne pas corriger les données sources partagées (`data/adp-demo/collaborateurs.csv`, maître Drive)
   sans accord : ce sont des décisions métier.
