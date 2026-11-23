# Rôles, droits & habilitations

## 1. Contexte

Dans Synapse 360, la matrice des rôles, droits et habilitations est le widget **Rôles, droits et habilitations** de la page **Administration** (`core-rh.html?view=parametrage#set-roles`), réservée à l'administrateur RH. L'ancienne route `/administration/roles-droits` (et `/administration-roles.html`) redirige vers ce widget. Le contenu (`administration-roles.js`, `administration-roles-matrix.js`, `administration-roles-simulation.js`) est inchangé ; le balisage est dans `administration-roles-markup.js` et les styles (`administration.css`, `administration-charte.css`) restent limités à `.admin-scope`. Conserver le design system existant, notamment les couleurs crème, sable et sauge, les cartes arrondies, les icônes au trait et la typographie.

Le référentiel collaborateurs alimente l'identité, les dates d'embauche, de fin de contrat et de sortie, le service, le poste et le rattachement `id_manager`. `profil_acces` sert uniquement au chargement initial du jeu de démo. En exploitation, les rôles automatiques dérivent des dossiers et les rôles sensibles suivent un circuit de demande.

## 2. Rôles et règles transverses

| Rôle | Périmètre | Attribution | Sensibilité |
|---|---|---|---|
| Collaborateur | Soi | Automatique, selon le contrat | Standard |
| Manager | Collaborateurs directement rattachés par `id_manager` | Automatique, selon le rattachement | Standard |
| Administrateur RH | Données RH de l'entreprise | Demande du RRH, validation SIRH | Sensible |
| COMEX | Indicateurs agrégés, en lecture seule, sans donnée nominative | Demande du RRH, validation SIRH | Sensible |
| Administrateur SIRH | Accès, paramétrage technique et audit, sans salaires ni données médicales, notes d'entretien ou 9-box nominative | Demande du RRH, validation SIRH | Critique |

COMEX et Administrateur SIRH sont des rôles prévus par le modèle de droits, mais n'ont plus de profil de démonstration (retirés le 23/11/2026) : la démo propose uniquement Collaborateur, Manager et Administrateur RH. La vue de validation SIRH de la page Rôles, droits et habilitations reste dans le code mais ne peut plus être montrée en démonstration.

Les rôles sont cumulables et tout compte actif hérite des droits Collaborateur. Le cumul Administrateur RH et Administrateur SIRH est interdit, y compris lors d'une demande. Le RRH désigne un Administrateur RH. Lui seul demande un rôle sensible. Personne n'émet d'avis ni ne valide une demande ou une revue sur son propre accès. Pour les droits d’indicateurs du COMEX, les seules valeurs autorisées sont **Agrégé** (lecture anonymisée) et **—**. Masquer tout résultat portant sur moins de cinq personnes, y compris après application de filtres. Appliquer ces limites côté serveur à la consultation, à la simulation, aux exports disponibles et aux modifications de la matrice. Les droits de base hérités du rôle Collaborateur restent applicables.

## 3. Mouvements automatiques

1. Activer le compte et le rôle Collaborateur à 00 h 00, à la date d'embauche. Envoyer l'invitation à l'adresse professionnelle la veille.
2. Désactiver le compte et retirer tous les rôles à 23 h 59 le jour de fin de contrat ou à la date de sortie pour un CDI.
3. Attribuer immédiatement le rôle Manager lorsqu'au moins un dossier désigne la personne comme manager.
4. Retirer immédiatement le rôle Manager dès que le dernier rattachement disparaît. Recalculer après une création, une mise à jour, une sortie ou un import CSV.
5. Attribuer Administrateur RH, COMEX et Administrateur SIRH exclusivement par une demande du RRH validée par l'Administrateur SIRH.

Ces cinq règles sont non désactivables. L'Administrateur SIRH peut désactiver la proposition de suspension après plus de 90 jours d'inactivité. Le bouton **Ouvrir le dossier** donne accès au contrat ou au rattachement à corriger. La page des habilitations ne force ni ne prolonge un mouvement.

## 4. Accès à la page

Le menu et la route sont visibles uniquement pour Administrateur RH et Administrateur SIRH. Les accès directs non autorisés affichent **Accès réservé**. Vérifier aussi le rôle côté serveur, et via RLS si le stockage utilise Supabase. Le sélecteur Démo doit permettre d'essayer les deux vues.

| Partie | Administrateur RH | Administrateur SIRH |
|---|---|---|
| Rôles et matrice | Consultation | Consultation et modification des périmètres |
| Simulation des droits | Oui | Oui |
| Demande et suivi | Demande et lecture de ses demandes | Validation des demandes |
| Mouvements et règles automatiques | — | Consultation et paramétrage de la règle facultative |
| Revue trimestrielle | Avis ① et consultation | Validation ② et correction des campagnes échues |
| Anomalies | Lecture seule | Traitement |

Afficher **Votre accès à cette page** puis trois ancres **01 Rôles & matrice**, **02 Attributions** (ou **Demande & test** pour le RRH) et **03 Revue des accès**.

## 5. Rôles et matrice

Présenter cinq cartes avec périmètre, origine, sensibilité et compteur en temps réel. La sélection d'une carte met en évidence la colonne et affiche la définition du rôle. Fournir un filtre par module et trois encarts sur la séparation des tâches, le périmètre agrégé du COMEX et l'origine des rôles.

L'Administrateur SIRH peut modifier les cellules ordinaires et rétablir leur défaut. Les règles **Auto**, **Demande** et **Valide** sont fixes. Montrer chaque écart dans la cellule et dans un encadré avec rôle, droit et valeur avant/après. Signaler spécifiquement un élargissement sur une donnée sensible. Le RRH consulte les écarts. Tracer les modifications et les appliquer immédiatement aux menus, pages, API et à la simulation. La matrice doit servir de source unique pour les décisions d'accès.

| Module et droit | Collaborateur | Manager | Administrateur RH | COMEX | Administrateur SIRH |
|---|---|---|---|---|---|
| **Socle GTA** | | | | | |
| Consulter une fiche collaborateur (âge, ancienneté, manager) | Soi | Équipe | Entreprise | Soi | Soi |
| Liste paginée, filtres et recherche des collaborateurs | — | Équipe | Entreprise | — | — |
| Déclarer une absence, consulter ses soldes CP/RTT | Soi | Soi | Soi | Soi | Soi |
| Valider ou refuser une demande d'absence | — | Équipe | Entreprise | — | — |
| Historique des absences (12 mois) **[sensible]** | Soi | Équipe | Entreprise | — | — |
| Tableau de bord des absences | — | Équipe | Entreprise | Agrégé | — |
| **A · Formation** | | | | | |
| Gérer le catalogue, les formations et les sessions | — | — | Entreprise | — | — |
| Demander une inscription à une session | Soi | Équipe | Entreprise | Soi | Soi |
| Valider une inscription (étape manager) | — | Équipe | — | — | — |
| Confirmer ou refuser une inscription (étape RH) | — | — | Entreprise | — | — |
| Paramétrer les habilitations obligatoires | — | — | Entreprise | — | — |
| Suivre les habilitations et alertes à 90 jours | Soi | Équipe | Entreprise | — | — |
| Bilan formation annuel et export PDF | — | — | Entreprise | Agrégé | — |
| **B · Recrutement** | | | | | |
| Créer, publier et clôturer une offre | — | — | Entreprise | — | — |
| Consulter les offres actives | Entreprise | Entreprise | Entreprise | Entreprise | Entreprise |
| Pipeline Kanban et fiche candidat **[sensible]** | — | Équipe | Entreprise | — | — |
| Notes d'entretien candidat **[sensible]** | — | Équipe | Entreprise | — | — |
| Planifier un entretien, checklist d'onboarding | — | Équipe | Entreprise | — | — |
| Statistiques de recrutement | — | — | Entreprise | Agrégé | — |
| **C · Entretiens** | | | | | |
| Créer une campagne d'entretiens | — | — | Entreprise | — | — |
| Remplir et finaliser l'entretien (évaluateur) **[sensible]** | — | Équipe | Entreprise | — | — |
| Commenter et signer son propre entretien | Soi | Soi | Soi | Soi | Soi |
| Suivre et mettre à jour les objectifs | Soi | Équipe | Entreprise | — | — |
| Définir le potentiel (1 à 3) **[sensible]** | — | — | Entreprise | — | — |
| Matrice 9-box **[sensible]** | — | Équipe | Entreprise | Agrégé | — |
| **D · Administration du personnel** | | | | | |
| Ajouter des documents au dossier (GED) **[sensible]** | — | Équipe | Entreprise | — | — |
| Consulter ses propres documents | Soi | Soi | Soi | Soi | Soi |
| Centre d'alertes contractuelles | — | Équipe | Entreprise | — | — |
| Générer attestations, avenant, convocation | — | — | Entreprise | — | — |
| Organigramme dynamique | Entreprise | Entreprise | Entreprise | Entreprise | Entreprise |
| Tableau de bord effectifs et analytics, export PDF | — | — | Entreprise | Agrégé | — |
| Visites médicales **[sensible]** | — | — | Entreprise | — | — |
| **E · Paie** | | | | | |
| Paramétrer cotisations et éléments de paie | — | — | Entreprise | — | — |
| Saisir les variables, valider la période et générer les bulletins **[sensible]** | — | — | Entreprise | — | — |
| Consulter ses bulletins (12 mois) **[sensible]** | Soi | Soi | Soi | Soi | Soi |
| Masse salariale, comparaison N/N-1 **[sensible]** | — | — | Entreprise | Agrégé | — |
| Export CSV masse salariale (comptabilité) **[sensible]** | — | — | Entreprise | — | — |
| **Administration** | | | | | |
| Import/export de fichiers collaborateurs | — | — | Entreprise | — | Entreprise |
| Paramétrer les types de données (schémas) | — | — | — | — | Entreprise |
| Rôles Collaborateur et Manager calculés depuis les dossiers | Auto | Auto | Auto | Auto | Auto |
| Saisir dates de contrat et rattachement manager | — | — | Entreprise | — | — |
| Demander Administrateur RH, COMEX ou Administrateur SIRH | — | — | Demande | — | — |
| Valider et attribuer ces rôles | — | — | — | — | Valide |
| Consulter les rôles et la matrice des droits | — | — | Entreprise | — | Entreprise |
| Tester les droits d'un collaborateur | — | — | Entreprise | — | Entreprise |
| Valider les demandes, suivre les mouvements et paramétrer les règles | — | — | — | — | Entreprise |
| Modifier les périmètres de la matrice | — | — | — | — | Entreprise |
| Consulter les campagnes de revue | — | — | Entreprise | — | Entreprise |
| Donner son avis lors d'une revue ① | — | — | Entreprise | — | — |
| Valider définitivement une revue et corriger une campagne échue ② | — | — | — | — | Entreprise |
| Journal d'audit des accès | — | — | Entreprise | — | Entreprise |

## 6. Attributions

### Simulation des droits

Les deux rôles d'administration disposent d'une recherche de collaborateur et d'une simulation en lecture seule. Chaque consultation est auditée.

- Afficher l'état du compte, la date d'activation ou de fin, les dates de contrat et les signaux d'inactivité.
- Afficher les rôles et leurs origines, les demandes en attente, les validations et les retraits datés.
- Afficher les périmètres Soi, Équipe avec les personnes rattachées, Entreprise, Agrégé et Technique, selon le cas. Calculer les droits effectifs sur la matrice actuelle et identifier le rôle qui octroie chaque droit. Compter et lister les droits sensibles sur Équipe, Entreprise ou Agrégé.
- Proposer **Peut-il / elle… ?** avec un choix de droit. Pour un Oui, expliquer le périmètre, le rôle et son origine. Pour un Non, indiquer les rôles qui ouvriraient le droit. S'il s'agit de Manager, indiquer le rattachement à effectuer. Pour un rôle sensible, proposer au RRH de préremplir une demande. Avant le début du contrat, expliquer qu'aucun droit ne s'applique.

### Demandes du RRH

Le formulaire contient le collaborateur, l'un des trois rôles sensibles, la date de fin facultative au plus tard à la fin du contrat et un motif obligatoire. Le RRH envoie la demande à l'Administrateur SIRH et suit en lecture seule ses demandes en attente, validées ou refusées avec motif. Rappeler l'origine automatique des rôles Collaborateur et Manager.

### Administration SIRH

Afficher les comptes actifs, demandes à valider, arrivées et retraits à venir. Pour chaque demande, afficher le bénéficiaire, le rôle, la période, le motif et le demandeur. La validation attribue le rôle immédiatement. Le refus demande un motif. Refuser un cumul interdit et empêcher une validation sur son propre accès. Afficher les mouvements du jour et à venir, leur date, leur déclencheur, leur action et le lien vers le dossier. Afficher les cinq règles obligatoires et la règle d'inactivité désactivable.

## 7. Revue trimestrielle

Une campagne démarre automatiquement du 16 au dernier jour de février, mai, août ou novembre. Notifier les Administrateurs RH et SIRH. Figer au lancement une ligne par titulaire et par rôle sensible. Les rôles automatiques n'entrent pas dans la revue.

1. L'Administrateur RH donne un avis **Conserver** ou **Révoquer**, modifiable jusqu'à validation définitive.
2. L'Administrateur SIRH valide ensuite **Conserver le rôle** ou **Retirer le rôle**. Une décision contraire à l'avis exige un motif. Chacun exclut ses propres accès de ses décisions. Un autre Administrateur RH émet l'avis sur le RRH et un autre Administrateur SIRH valide une revue concernant un Administrateur SIRH.

Un retrait validé prend effet immédiatement et met à jour la simulation, les compteurs et l'aperçu de la prochaine campagne. À l'échéance, toute ligne sans validation reste active et devient **Anomalie à traiter**.

La revue guidée présente deux progressions, avis ① et validations ②, une liste d'accès à gauche et la fiche courante à droite. La fiche affiche personne, poste, rôle, origine, dernière connexion, signaux, recommandation et les blocs de décision. Passer à l'accès suivant après traitement. Afficher l'échéance et le nombre d'accès susceptibles de devenir des anomalies. Calculer les signaux d'inactivité supérieure à 90 jours, de cumul interdit, de mobilité incompatible, de droits supérieurs aux collègues au même poste, de fin de contrat proche et d'anomalie antérieure ouverte.

Les onglets montrent les quatre dernières campagnes échues, celle en cours et celle à venir. Les campagnes échues affichent avis et validation datés et signés, résultat conservé, révoqué ou en anomalie. Le RRH les consulte. L'Administrateur SIRH peut corriger un résultat avec la mention **Modifié par…** et audit. L'aperçu à venir recalcule les rôles actifs, exclut les contrats qui se terminent avant le lancement et signale les nouveaux titulaires et anomalies ouvertes. Les deux rôles consultent les anomalies de toutes les campagnes. L'Administrateur SIRH les traite en conservant ou en retirant le rôle avec mise à jour immédiate et audit.

## 8. Audit et cohérence

Tracer chaque changement de périmètre, mouvement, décision, traitement d'anomalie, correction de campagne et consultation de simulation. L'audit conserve acteur, rôle, date, objet, avant/après et motif. Les compteurs, la simulation et la prochaine campagne utilisent le dernier état.

## 9. Stockage à adapter

| Donnée | Contenu |
|---|---|
| `roles` | Code, libellé, sensibilité et mode |
| `permissions` | Code, module, libellé, sensibilité, référence au cahier des charges |
| `role_permissions` | Rôle, droit, périmètres défaut et actuel, auteur et date |
| `user_roles` | Titulaire, rôle, origine, début, fin, statut et motif de retrait |
| `role_requests` | Demandeur, bénéficiaire, rôle, motif, fin, état, valideur, date et motif de refus |
| `review_campaigns` | Trimestre, début, fin et statut |
| `review_items` | Campagne, titulaire, rôle, avis et décision avec auteurs et dates, résultat |
| `anomalies` | Accès en anomalie, état, auteur, date et décision |
| `audit_log` | Acteur, action, objet, avant/après, motif et date |

Prévoir une tâche planifiée pour les dates de contrat, les managers, le lancement des campagnes et le passage en anomalie. Respecter les heures d'effet des contrats indépendamment de la fréquence du traitement planifié.

## 10. Critères d'acceptation

- Le RRH consulte et simule les droits, soumet et suit ses demandes, donne des avis en revue. La validation, les mouvements, les règles et l'édition des périmètres sont réservés au SIRH.
- Un contrat qui commence demain ouvre les droits à minuit demain. À la fin du contrat, le compte perd tous ses rôles à 23 h 59.
- Le premier rattachement donne le rôle Manager. Le dernier retrait le supprime.
- Seuls les trois rôles sensibles sont proposés en demande. Une demande de cumul RH/SIRH est bloquée.
- **COMEX · Matrice 9-box.** La cellule est **Agrégé** par défaut. L’interface exclut **Entreprise** et l’API refuse cette valeur sans modifier les droits. Un groupe de quatre personnes est masqué. Un groupe de cinq personnes peut être affiché uniquement sous forme agrégée et anonymisée. La simulation indique **Agrégé** ou l’absence de droit selon la valeur enregistrée.
- **Manager · Matrice 9-box.** En environnement de test, passer de **Équipe** à **Entreprise** affiche l’écart et l’alerte **Élargissement sur une donnée sensible**. La simulation d’un manager sans autre rôle sensible reflète le passage de son équipe à l’entreprise. La modification apparaît dans l’audit et le bouton **Rétablir le défaut** restaure le périmètre Équipe.
- En campagne, l'avis ouvre la validation. Le retrait prend effet immédiatement sur les accès. À l'échéance, un accès sans validation reste actif et devient une anomalie.
- Le RRH ne modifie pas les campagnes échues. Le SIRH peut les corriger avec trace. Les deux rôles consultent la campagne à venir.
- La page utilise de vrais boutons et libellés, fonctionne au clavier, respecte le contraste AA et associe texte et icône aux statuts. Les tableaux défilent horizontalement sur tablette.
