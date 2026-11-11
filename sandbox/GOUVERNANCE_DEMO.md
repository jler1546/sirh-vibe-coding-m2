# Gouvernance du bac à sable évolutif Synapse 360

**Statut : environnement d'intégration pour les développements du M2, indépendant de `main` et de toutes les branches fonctionnelles.**

## Objectif

La démo collective doit intégrer les nouvelles fonctionnalités **lorsqu'elles sont validées**, sans écraser le travail de qui que ce soit. Un changement non validé reste consultable dans sa branche et testable dans une proposition de pull request. Il ne devient pas automatiquement fonctionnel dans la démo commune.

Branche du bac à sable :
`sandbox/synapse360-demo-20261109`

Branches sources à suivre (liste non exhaustive, susceptible d'évoluer) :
- `Connexion,-accueil-et-éléments-communs-(CORE-RH)`
- `Gestion-des-temps-(Socle-de-bse)`
- `Entretiens-et-performance-(Socle-2)`
- `Administration-du-personnel-(ADP---Solcle-3)`
- `Autres-(données-collaborateurs,-fiabilisation-etc)`
- `Autres-(docs,-etc)`
- Les autres branches `feature/` et `fix/` créées par l'équipe

## Comment la démo évolue

1. Chaque personne développe **uniquement dans sa branche fonctionnelle**.
2. Quand une modification est prête à être partagée en démo, ouvrir une **pull request dont la base est la branche sandbox**. Une PR est une **proposition** et ne change pas la branche source.
3. GitHub déclenche la validation `.github/workflows/sandbox-validation.yml` sur les PR ciblant le sandbox (sans droit d'écriture sur le dépôt) : tests d'accès, isolation, scénarios de 250 profils, connexion et absence de modifications Git.
   - Vérification initiale **réussie** sur la branche sandbox : [exécution GitHub Actions](https://github.com/jler1546/sirh-vibe-coding-m2/actions/runs/42666576553), notamment étape « Aucun fichier de la branche n'a été modifié ». La future PR de chaque branche devra passer ses propres vérifications.
4. Si les tests et la revue du groupe sont satisfaisants, **fusionner uniquement la PR vers la branche sandbox**. Ne jamais faire de merge/push vers la branche source depuis le sandbox. La branche source reste inchangée.
5. Dans Bolt, travailler sur la branche sandbox, **synchroniser la nouvelle révision**, puis utiliser `npm run dev` et Preview. La démo charge automatiquement le scénario de 250 salariés fictifs sur la version à jour du code **présent dans la branche sandbox**.
6. Chaque nouvelle révision (commit) possède un dossier de test isolé `data/.sandbox-demo/<revision>/`. Ce dossier est dans `.gitignore`, donc jamais envoyé à GitHub. Une nouvelle version initialise son propre jeu de données sans écraser les essais de la version antérieure. L'en-tête indique la branche et le commit pour savoir quelle version est ouverte.
7. En cas d'erreur dans une intégration : revenir à la révision sandbox précédente ou proposer un correctif **sur le sandbox**, sans réinitialiser les branches source.

**Limite volontaire :** aucune fusion automatique de toutes les branches en un code commun. Les branches peuvent changer les mêmes fichiers et entraîner des conflits : les absorber automatiquement risquerait d'effacer des développements, de mélanger des droits d'accès ou de produire une application cassée. Les changements non encore intégrés restent à l'état de proposition et ne sont pas visibles dans la démo consolidée.

## Isolement des données

| Environnement | Dossier | Comportement |
| --- | --- | --- |
| Core RH historique | `data/` | Non modifié par les commandes sandbox |
| Recette ADP classique | `data/.adp-demo/` | Non modifié par les commandes sandbox |
| Démo sandbox par révision | `data/.sandbox-demo/<revision>/` | Comptes, 250 fiches, visites, GED et PDF fictifs autonomes ; non versionnés |
| Branches GitHub | Code et données sources versionnées | Aucune écriture Git depuis le serveur sandbox |

Les dossiers de génération peuvent disparaître si le conteneur Bolt est effacé. Ils sont régénérés depuis les données fictives versionnées : **seules les données sources fictives se reconstituent**, pas les modifications manuelles faites lors d'une séance précédente. Le stockage durable des modifications et documents devra être construit séparément.

## Utilisation dans Bolt

- Une seule branche de démo consolidée : `sandbox/synapse360-demo-20261109`.
- Une seule commande : `npm run dev`.
- Pour **réinitialiser volontairement uniquement les données de cette révision du bac à sable** : arrêter le serveur, lancer `npm run sandbox:reset` pour afficher le dossier ciblé (aucune suppression), puis `npm run sandbox:reset -- --confirm` pour confirmer. Le prochain `npm run dev` recrée les 250 dossiers fictifs. **Ne pas utiliser pour récupérer des modifications non sauvegardées**.
- Port : celui indiqué dans le terminal, idéalement 5173 s'il est libre.
- Cliquer RH, Manager ou Collaborateur sur l'écran d'entrée, puis changer de profil avec le sélecteur en haut.
- Session fictive réactivée au retour si l'option est cochée ; après déconnexion explicite, reprendre en un clic.
- La **démo sans mot de passe lancée en bac à sable local** peut effectuer les opérations autorisées par le rôle RH ou Manager. Les écritures restent sous `data/.sandbox-demo/<révision>/`, ignoré par Git ; elles ne changent ni la branche ni ses données versionnées. Hors bac à sable, la démo et le Proxy restent en lecture seule. Ne jamais utiliser de données ou documents réels.

## Contrôles obligatoires

- [ ] Une PR de chaque nouvelle branche à intégrer dans le sandbox est visible et relue.
- [ ] Tests GitHub Actions verts : le workflow ne possède que `contents:read`.
- [ ] Aucun script de synchronisation ne lance `git reset --hard`, `git push --force` ou `git merge` sur une branche d'équipe.
- [ ] Les profils/jeux de données sont toujours fictifs et isolés.
- [ ] Tester le parcours RH/Manager/Collaborateur et les droits.
- [ ] Vérifier les documents, PDF, workflows et l'absence de régression.
- [ ] Vérifier le commit de la démo et le nombre de fiches avant de présenter.
- [ ] Consigner le résultat dans la recette et le journal de prompts.

## Limite de la protection GitHub

Ce dispositif **ne configure pas les règles de protection des branches** (fonction d'administration du dépôt). Les responsables du dépôt devront, si possible, activer la protection de `main` et des branches de travail importantes : refus des push forcés, revues de PR et CI obligatoires. En attendant, **aucune action automatisée créée ici ne modifie une branche source**.

Suivi :
- [Démo sans effort](./../adp/DEMO_SANS_EFFORT.md)
- [Ticket démo #61](https://github.com/jler1546/sirh-vibe-coding-m2/issues/61)
- [PR de la démo #60](https://github.com/jler1546/sirh-vibe-coding-m2/pull/60)
- [Tableau de fonctionnalités](https://docs.google.com/spreadsheets/d/1MzQ1xEN1TS7PnP-GBWv4iKXVQoF26qCrD98eMMBv_W8/edit)
- [Cahier de recette](https://docs.google.com/spreadsheets/d/1rD4ay-qaOsptVowPCE8utDtfTC1yNbYcEOm_nFJNVE4/edit)
