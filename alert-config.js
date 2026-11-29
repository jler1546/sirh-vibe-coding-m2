export const ALERT_CONFIG = Object.freeze({
  probationMonths:Object.freeze({Employé:2,TAM:3,Cadre:4}),
  seniorityYears:Object.freeze([1,5,10,15,20]),
  milestones:Object.freeze([15,30,60]),
  thresholds:Object.freeze({redExclusive:15,orangeExclusive:30,maxInclusive:60}),
  // Suivi des échéances (lot 3). Valeurs à faire valider par l'équipe RH (convention collective, accords de branche).
  decision:Object.freeze({
    reminders:Object.freeze([30,15,7]),            // relances dans la cloche, en jours avant l'échéance
    leadDays:Object.freeze({finContrat:15,anciennete:0}), // décider au plus tard N jours avant l'échéance (préparer l'avenant, prévenir)
    // Délai de prévenance de l'employeur qui met fin à l'essai (art. L1221-25), selon la présence à la date de
    // l'annonce : moins de 8 jours → 24 h ; moins d'1 mois → 48 h ; moins de 3 mois → 2 semaines ; sinon 1 mois.
    probationNotice:Object.freeze([['jours',8,1],['mois',1,2],['mois',3,14],['mois',Infinity,30]]),
    probationMaxMonths:Object.freeze({Employé:4,TAM:6,Cadre:8}), // durée maximale, renouvellement compris (art. L1221-21)
    cddMaxMonths:18,cddMaxRenewals:2,stageMaxMonths:6
  })
});
