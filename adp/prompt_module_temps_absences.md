[sirh-vibe-coding-m2_prompts_sirh_prompt_module_temps_absences.md](https://github.com/user-attachments/files/34387240/sirh-vibe-coding-m2_prompts_sirh_prompt_module_temps_absences.md)[Uploading sirh-vibe-coding-m2_prompts_sirh# PROMPT BOLT - MODULE TEMPS, ABSENCES, CONGÉS ET TÉLÉTRAVAIL

Je développe un SIRH inspiré d'ADP Workforce Now dans le cadre d'un projet de Master 2 SIRH.

Le module Core HR existe déjà et contient les collaborateurs, managers, RH, équipes et informations salariés.

Les pages Collaborateur, Manager et RH existent déjà.

Je souhaite développer un module complet "Temps, Absences, Congés et Télétravail" de niveau professionnel, inspiré d'ADP Workforce Now, SAP SuccessFactors et Workday.

L'objectif est d'obtenir un produit réaliste, cohérent fonctionnellement et adapté à une démonstration de soutenance de Master.

---

## Architecture fonctionnelle

Créer un module unique regroupant :
- Congés payés (CP)
- RTT
- Télétravail
- Télétravail exceptionnel
- Arrêt maladie
- Absence sans solde
- Congés exceptionnels

Tout doit fonctionner via un workflow de validation.

---

## ROLES

### Collaborateur
Peut :
- consulter ses soldes
- déposer une demande
- joindre un justificatif
- suivre l'état d'avancement
- consulter son historique
- demander l'annulation d'une demande validée
- annuler directement une demande en attente

### Manager
Peut :
- visualiser son équipe uniquement
- voir les demandes en attente
- accepter ou refuser
- consulter le calendrier de son équipe
- consulter des statistiques sur son équipe
- exporter les données de son équipe

### RH
Peut :
- consulter toutes les demandes
- valider la seconde étape des congés exceptionnels
- consulter tous les soldes
- accéder aux KPI globaux
- exporter l'ensemble des données

---

## TYPES DE DEMANDES

Créer les catégories suivantes :
- **Congés classiques**
  - Congés Payés (CP)
  - RTT
- **Congés exceptionnels**
  - Mariage salarié
  - PACS
  - Naissance
  - Adoption
  - Décès
  - Déménagement
  - Enfant malade
  - Congé exceptionnel personnalisé
- **Autres absences**
  - Maladie
  - Absence non rémunérée
  - Autre absence
- **Télétravail**
  - Télétravail régulier
  - Télétravail exceptionnel

---

## FORMULAIRE DE DEMANDE

Le formulaire doit permettre :
- type de demande
- date de début
- date de fin
- demi-journée début
- demi-journée fin
- commentaire
- justificatif
- motif

Le justificatif doit accepter :
- PDF
- JPG
- PNG

---

## REGLES DE CALCUL

Mettre en place un moteur de calcul automatique.

Le calcul doit prendre en compte :
- jours ouvrés
- week-ends exclus
- jours fériés français exclus
- demi-journées

Afficher immédiatement :
- durée calculée
- compteur impacté
- solde actuel
- solde restant après validation

**Exemple :**
- Solde actuel : 18 CP
- Demande : 5 jours
- Solde après validation : 13 CP

---

## GESTION DES SOLDES

Créer des compteurs :
- **CP** : acquis, consommés, restants
- **RTT** : acquis, consommés, restants

**Compteurs par défaut :**
- 25 CP
- 12 RTT

**Interdire :**
- solde CP négatif
- solde RTT négatif

Afficher les compteurs dans toutes les interfaces concernées.

---

## REGLES CONGES

- **CP** : déduction automatique, contrôle du solde
- **RTT** : déduction automatique, contrôle du solde
- **Maladie** : pas de déduction CP, pas de déduction RTT
- **Absence sans solde** : aucun compteur déduit
- **Congé exceptionnel** : aucun compteur CP ou RTT déduit, justificatif obligatoire

---

## TELETRAVAIL

Créer un sous-module complet.

**Types :**
- Télétravail régulier
- Télétravail exceptionnel

**Télétravail exceptionnel :**
- motif obligatoire
- justificatif facultatif

**Règles :**
- maximum 2 jours télétravail par semaine
- si un jour de CP est présent dans la semaine alors maximum 1 jour télétravail
- télétravail exceptionnel peut dépasser les règles après validation manager

**Lorsque le collaborateur dépasse une règle :**
- afficher un avertissement
- soumettre à validation renforcée

---

## WORKFLOW DE VALIDATION

- **Congés classiques** : Collaborateur → Manager → Validation finale
- **Télétravail** : Collaborateur → Manager → Validation finale
- **Congés exceptionnels** : Collaborateur → Manager → RH → Validation finale

---

## STATUTS

Créer les statuts :
- Brouillon
- En attente manager
- En attente RH
- Validée
- Refusée
- Annulée
- Demande d'annulation

Afficher des badges colorés.

---

## ANNULATION

- **Demande en attente** : annulation immédiate possible, commentaire obligatoire
- **Demande validée** : création d'une demande d'annulation, validation manager nécessaire

---

## HISTORIQUE

Afficher les 12 derniers mois.

**Vue tableau :**
- type
- dates
- durée
- statut
- valideur

Ajouter un bouton : "Voir détail"

La fiche détaillée doit contenir :
- informations complètes
- commentaires collaborateur
- commentaire manager
- commentaire RH
- justificatifs
- dates de validation
- historique complet des événements

---

## NOTIFICATIONS

Créer un centre de notifications.
Compteur de notifications non lues.

- **Notifications Collaborateur** : demande créée, validation, refus, annulation acceptée, annulation refusée
- **Notifications Manager** : nouvelle demande, demande d'annulation
- **Notifications RH** : nouveau congé exceptionnel, nouvelle demande nécessitant validation RH

---

## DASHBOARD COLLABORATEUR

Afficher :
- CP restants
- RTT restants
- demandes en attente
- prochains congés
- télétravail utilisé ce mois
- dernière activité

Utiliser des cartes KPI modernes.

---

## DASHBOARD MANAGER

Afficher :
- absents du jour
- collaborateurs en télétravail
- demandes en attente
- demandes validées ce mois
- taux d'absence équipe
- consommation CP équipe

Ajouter un calendrier équipe.

---

## CALENDRIER MANAGER

Afficher :
- CP validés
- RTT validés
- Télétravail validé
- Télétravail exceptionnel
- Maladie
- Absence sans solde
- Demandes en attente

Couleurs distinctes.
Le manager ne doit voir que son équipe.

---

## DASHBOARD RH

Afficher :
- demandes en attente
- absences du mois
- télétravail du mois
- congés exceptionnels
- taux d'absentéisme
- consommation CP
- consommation RTT
- télétravail moyen
- répartition des absences

Ajouter des graphiques avancés.

---

## EXPORT

- **RH** : export Excel, export CSV
- **Manager** : export Excel équipe uniquement, export CSV équipe uniquement

---

## CONTROLES

Interdire :
- chevauchement de demandes sur une même période
- dates incohérentes
- soldes négatifs

Afficher les messages d'erreur de façon claire.

---

## EXPERIENCE UTILISATEUR

Créer une interface inspirée de :
- ADP Workforce Now
- Workday
- SAP SuccessFactors

**Style :**
- moderne
- responsive
- professionnel
- Tailwind CSS
- tableaux filtrables
- recherche
- tri
- badges
- statistiques
- graphiques
- notifications

Avant toute implémentation, analyser l'architecture existante du projet, les pages déjà créées, les modèles Core HR existants et réutiliser les données collaborateurs/managers déjà présentes afin d'assurer une intégration cohérente avec le reste du SIRH._prompt_module_temps_absences.md…]()
