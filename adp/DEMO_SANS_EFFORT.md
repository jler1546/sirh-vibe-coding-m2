# Synapse 360 — Démo ADP sans reconnexion répétitive

## Pourquoi l’ancienne démo ne tenait pas

- L’entrée « Démo » était cachée en bas d’un menu déroulant, sous la connexion classique.
- Les sessions (dont les sessions de démonstration) sont en mémoire du serveur Node, donc invalidées lorsqu’on quitte l’environnement Bolt ou que celui-ci redémarre.
- L’ancienne démo utilisait 4 fiches « Exemple » séparées du référentiel ADP 250.
- La commande `npm run dev` utilisait historiquement le Core RH classique et une autre commande était nécessaire pour lancer l’ADP 250 sur un port secondaire.

## Parcours proposé sur cette branche

1. Dans Bolt, choisir la branche `fix/adp-demo-250-oneclick-resume-20261109` ; conserver les modifications non fusionnées avant changement.
2. Lancer le projet avec `npm run dev` dans un environnement de travail avec le port 5173 disponible. Le script (hérité de la branche de stabilisation) démarre le scénario ADP 250. Ne pas lancer un second serveur sur le même port.
3. Dans **Preview**, la section **« Entrer dans la démo »** est visible immédiatement, avec trois boutons : Administrateur RH, Manager, Collaborateur.
4. Cliquer une fois. La démo utilise les 250 dossiers fictifs du bac à sable local, sans mot de passe. L’administrateur RH peut y tester les opérations autorisées : import, GED, génération et archivage PDF, visites médicales. Les managers peuvent déposer les pièces autorisées de leur équipe.
5. En haut de chaque page, le sélecteur **« Profil »** permet de passer d’un point de vue à l’autre en un clic.
6. La case « Reprendre automatiquement ma démo » est proposée, cochée par défaut. Seuls le rôle choisi et la préférence sont mémorisés dans le navigateur : jamais un mot de passe ou un jeton de connexion.
7. Après avoir fermé puis rouvert l’onglet, si le serveur Node a redémarré, l’accès à la page de connexion réactive **une nouvelle session fictive** avec le dernier rôle choisi. Cela ne préserve pas l’ancien jeton.
8. Après avoir cliqué **« Déconnexion »**, l’autoreprise s’arrête : un bouton **« Reprendre ma démo »** reste visible sur la page de connexion pour reprendre en un clic. Une déconnexion reste intentionnelle.
9. La « Connexion classique » reste accessible dans une section secondaire, sans modification de son mécanisme.

## Garantie et limites

- Les écritures de la démo sandbox sont autorisées uniquement dans les espaces GED, import et ADP du bac à sable local. Les contrôles RH/manager restent appliqués par les API. La démo sans sandbox et le Proxy restent en lecture seule.
- Les 250 collaborateurs du scénario isolé ne doivent contenir que des **données fictives**.
- Les modifications et documents sont enregistrés dans `data/.sandbox-demo/<révision>/`, ignoré par Git. Ils persistent tant que l’espace local du projet est conservé ; une réinitialisation complète de Bolt peut supprimer ces données. Elles ne sont pas sauvegardées dans Git ni synchronisées vers les branches.
- Un utilisateur désactivant la mémorisation du navigateur, ou utilisant un autre port/origine, devra cliquer à nouveau sur le bouton Démo.
- Ne pas fusionner ou publier une démo accessible sans mot de passe sur une vraie population RH. La mise en production des contrôles d’accès demeure un travail séparé.
- Dans la démo sandbox, le profil RH permet de modifier les données autorisées et de produire/archiver des PDF sans compte de recette séparé. Ces opérations restent locales et fictives.

## Recette à effectuer dans Bolt avant validation

| Scénario | Résultat attendu |
| --- | --- |
| Premier accès à la connexion | Trois boutons Démo visibles sans scroller jusqu’à un menu masqué |
| RH_ADMIN démo | Contexte fictif ADP de 250 collaborateurs ; vue RH et annuaire accessibles |
| MANAGER / COLLABORATEUR démo | Profil et périmètre différents, pas d’accès aux fonctions réservées RH |
| Changer de profil depuis n’importe quelle page | Sélecteur visible en haut, sans mot de passe ni passage par la connexion |
| Quitter l’onglet puis rouvrir | Reconnexion fictive automatique lorsque l’option était cochée |
| Redémarrer Node puis revenir | Nouvelle session fictive ; pas de recherche de CSV d’identifiants |
| Cliquer explicitement sur Déconnexion | Retour à l’écran avec bouton « Reprendre ma démo », sans reconnection automatique immédiate |
| Déposer un document ou générer un PDF en démo sandbox | Opération acceptée selon le rôle ; fichier écrit dans le dossier local isolé de la révision |
| Connexion classique RH | Elle reste distincte et impose un mot de passe |
| Mobile / aperçu étroit | Boutons et sélecteur visibles, pas de chevauchement de l’en-tête |

## Suivi

- [GitHub #56 — difficultés de connexion et stockage](https://github.com/jler1546/sirh-vibe-coding-m2/issues/56)
- [GitHub PR de démonstration](https://github.com/jler1546/sirh-vibe-coding-m2/pulls)
- [Cahier de recette](https://docs.google.com/spreadsheets/d/1rD4ay-qaOsptVowPCE8utDtfTC1yNbYcEOm_nFJNVE4/edit)
- [Journal de prompts](https://docs.google.com/spreadsheets/d/144Ob805RKFFuDkYq6A0GP0bQukSbjtq_x-zvSAGHo3g/edit)
