# Synapse 360 — Identité, email personnel et connexion renforcée (proposition V1)

Statut : **cadrage + socle métier en développement sur branche isolée**. Ce parcours dépasse le CDC minimum, qui demande actuellement la connexion email + mot de passe (§4.1 et §10). À arbitrer avec les responsables Core RH, ADP, recrutement et sécurité.

Ticket : https://github.com/jler1546/sirh-vibe-coding-m2/issues/58

## 1. Deux adresses différentes

- Email professionnel : identifiant interne de travail, actuellement appelé simplement « email » dans le CSV et dans la base. Ne pas le remplacer sans migration et validation.
- Email personnel : coordonnée de contact du candidat ou salarié ; ne pas la montrer dans l'annuaire ni à son manager. Une saisie seule **ne prouve pas** que la boîte appartient à la personne.
- Le candidat ne devient pas automatiquement collaborateur lorsqu'il valide son adresse.
- Si une personne change d'adresse personnelle, l'ancienne reste active jusqu'à validation de la nouvelle, puis les contacts et appareils concernés sont réévalués.

## 2. Où saisir l'email personnel et pourquoi ?

| Canal | État actuel | Acteur | Motif et déclenchement |
| --- | --- | --- | --- |
| Formulaire de candidature / ATS | À créer ou raccorder | Candidat | Contact avant recrutement ; vérifier le mail, ne pas créer de compte salarié |
| Préboarding / collecte de pièces | Collecte GED partiellement présente, formulaire invité externe à créer | Recruté | Remplir les formalités avant l'adresse professionnelle ; envoi uniquement après feu vert RH |
| Création de dossier Core RH | CRUD à compléter | RH_ADMIN | Contact d'entrée ; adresse en attente, invitation déclenchée explicitement par les RH |
| Mon espace / mise à jour personnelle | Self-service documentaire et demandes déjà présents ; champ personnel distinct à créer | Salarié ou manager pour **son propre compte** | Contact, récupération ; vérifier la nouvelle adresse avant substitution |
| Import CSV / reprise | Import existant | RH_ADMIN | Migration ; **aucune invitation en masse automatique** |
| Perte d'accès / récupération | Procédure complète absente | Titulaire, RH après contrôle | Rétablissement d'accès sans contourner l'identification ni la MFA |
| GTA, Entretiens, manager sur autrui | Aucune collecte spécifique justifiée | — | **Ne pas demander de mail personnel** pour ces usages |

La qualification juridique et les mentions d'information doivent être validées en fonction de la finalité. Ne pas présumer que tout repose juridiquement sur le consentement.

## 3. Parcours UX de bout en bout

1. Le canal autorisé présente la finalité et demande l'email personnel.
2. Le backend vérifie l'identité, le rôle, le rattachement au dossier et le statut autorisé. Une saisie RH/CSV reste non vérifiée jusqu'à demande explicite.
3. Un **code de vérification de l'adresse** est envoyé via un prestataire configuré. En développement, **aucun email réel n'est envoyé**. La recette utilisera une boîte de démonstration privée à sécuriser.
4. Vérification : code de six chiffres à usage unique ; validité 10 minutes ; 5 essais maximum ; 60 secondes avant renvoi ; invalidation lors d'un changement d'adresse.
5. Après vérification ET autorisation RH/dossier, proposer **Créer mon mot de passe**. Ne conserver que son empreinte cryptographique.
6. À la première connexion, enrôler une vraie MFA, idéalement **passkey/WebAuthn** ou **TOTP dans une application d'authentification**. Un code par email peut vérifier le contact, mais ne suffit pas comme second facteur d'authentification robuste.
7. Sur un nouvel appareil : identification + mot de passe, puis MFA. **Ne créer la session authentifiée qu'après réussite MFA**.
8. Case optionnelle, décochée par défaut : **« Faire confiance à cet appareil »**. Explication visible : uniquement appareil privé, durée limitée, renouvellement/révocation possible. Ne signifie pas « connexion permanente ».
9. Politique initiale à arbitrer : Collaborateur 30 jours, Manager 7 jours, RH_ADMIN toujours MFA. Changement de mot de passe, compte suspendu, sortie, vol d'appareil : révoquer les appareils concernés.
10. Dans Paramètres > Sécurité : consulter, retirer un appareil, révoquer toutes les sessions, changer l'adresse personnelle après nouvelle vérification.

## 4. États / stockage à prévoir

- Identité : matricule ou id_candidat, email_professionnel (existant), email_personnel, email_personnel_verifie_le, canal_collecte, date_information, dossier_approuve_le.
- Invitation : identifiant, destinataire, statut pending/sent/verified/expired/revoked, date émission/expiration, empreinte du code, compteurs et date prochaine émission.
- Authentification : account_id, password_hash, password_set_at, MFA_enrolled_at, TOTP secret chiffré en stockage serveur ou credentials WebAuthn.
- Appareils : device_id, subject_id, empreinte du jeton, created_at, last_used_at, expires_at, revoked_at. Pas de jeton en clair en base.
- Audit : source, initiateur, raison de l'opération, résultat, date, sans codes OTP ni mots de passe ni contenu sensible.
- Aucun email personnel ajouté au fichier de 250 profils sans cartographie/validation des colonnes et règles de visibilité.

## 5. Sécurité et règles serveur

- Anti-énumération, limitation des essais et renvois, gestion des codes expirés et des attaques par rejeu, secret issu de la configuration, pas du Git.
- Token d'appareil uniquement après MFA réussie ; stockage serveur haché ; cookie Secure / HttpOnly / SameSite ; révocation possible ; pas de localStorage.
- Toute API contrôlera le rôle, le dossier et l'état du compte côté serveur, pas seulement avec des boutons masqués.
- Email saisi par manager pour son équipe : interdit en V1 ; RH peut saisir au titre d'une finalité identifiée, sans activer le compte.
- Les comptes RH_ADMIN et actions sensibles pourront imposer une nouvelle MFA même sur appareil reconnu.
- Les données de l'exercice doivent rester fictives ; ne pas utiliser de vrais services d'email ni de véritables adresses personnelles sans cadrage.

## 6. Travaux déjà livrés dans cette branche

- Moteur isolé identity-onboarding.mjs : validation email, politiques des six canaux, code de vérification temporaire, compteur de tentatives, statut utilisé, calcul des durées d'appareil de confiance et jetons opaques vérifiables/révocables.
- Tests unitaires tests/identity-onboarding.test.mjs.
- **Non réalisé** : stockage persistant, endpoints HTTP, écrans de collecte, création effective de mot de passe, envoi de notification et MFA TOTP/WebAuthn. Aucun contournement du login existant n'est introduit.

## 7. Recette attendue avant intégration

- Candidat non retenu valide son email mais **n'accède à aucune fiche salarié**.
- Préboarding non autorisé, saisie RH ou import : **aucune invitation spontanée**.
- OTP valide puis réutilisé / expiré / erroné / après 5 échecs : refus approprié et sans divulgation d'information.
- Changement d'email avant validation : ancien code invalide.
- Authentification sans MFA : pas de session utilisateur ; nouvel appareil demande MFA.
- Case appareil fiable décochée : redemande MFA à la connexion suivante ; appareil partagé jamais fiable.
- RH_ADMIN : MFA systématique ; collaborateur : révocation d'appareil et session à l'expiration.
- Déconnexion et redémarrage : l'identité, les invitations, appareils et historiques restent cohérents sur un **stockage pérenne**.
- Droits : vérifier chaque rôle et tenter un accès direct non autorisé.

Références : CDC / fonctionnalités, matrice des droits et cahier de recette partagés dans Drive.
Recommandations : CNIL authentification multifacteur (2025), NIST SP 800-63B-4 (2025).


## Configuration de l’envoi OTP dans Bolt

L’application génère et vérifie un code OTP côté serveur. Pour le remettre à l’utilisateur, le serveur appelle l’API Resend. Dans les secrets serveur du projet Bolt, configurer :

- `SYNAPSE_OTP_EMAIL_API_KEY` : clé Resend limitée à l’envoi d’e-mails.
- `SYNAPSE_OTP_EMAIL_FROM` : adresse d’expédition autorisée par Resend (par exemple `Synapse 360 <auth@votre-domaine-verifie.fr>`).

Ces deux variables ne sont pas les variables `SYNAPSE_SUPABASE_*` et ne doivent pas être commitées. Sans elles ou si Resend refuse l’envoi, les routes OTP répondent en erreur et ne prétendent pas qu’un code a été envoyé. Le code OTP n’est écrit ni dans la réponse HTTP ni dans les journaux. En cas d’échec du fournisseur, le parcours en attente est supprimé et doit être repris.

L’adresse d’expédition doit être autorisée dans Resend ; un domaine d’envoi vérifié est nécessaire pour les adresses réelles. Les défis et appareils de confiance restent toutefois conservés en mémoire dans ce prototype et sont perdus au redémarrage du serveur.
