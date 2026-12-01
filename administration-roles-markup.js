// Contenu du widget « Rôles, droits et habilitations » : balisage repris tel quel de l'ancienne page
// administration-roles.html (travail de Marie), sans le bandeau ni la navigation de page.
export const ROLES_MARKUP = `<div class="admin-scope adm-widget">
<div class="adm-widget-content" id="adm-roles-content" inert>
  <nav class="adm-row adm-widget-anchors" aria-label="Rubriques des rôles et droits">
    <a class="adm-button adm-anchor" href="#adm-matrice"><code aria-hidden="true">01</code><span>Rôles et matrice</span></a>
    <a class="adm-button adm-anchor" id="adm-assign-anchor" href="#adm-attributions"><code aria-hidden="true">02</code><span>Attributions</span></a>
    <a class="adm-button adm-anchor" href="#adm-revue"><code aria-hidden="true">03</code><span>Revue des accès</span></a>
  </nav>
  <section class="adm-block adm-subcard">
    <div class="adm-row adm-between">
      <div><h2>Votre accès à cette page</h2><p class="adm-help">Le menu Démo change la session. La page illustre les droits du cahier des charges sur des données fictives.</p></div>
    </div>
    <div id="adm-role-access" class="adm-row"></div>
  </section>
  <section class="adm-block" id="adm-matrice" aria-labelledby="adm-matrix-title">
    <div class="adm-block-head"><code aria-hidden="true">01</code><div><h2 id="adm-matrix-title">Rôles et matrice</h2><p class="adm-help">Consultez les périmètres et les écarts par rapport aux valeurs par défaut.</p></div></div>
    <div class="adm-grid adm-grid-three" id="adm-role-cards" data-columns></div>
    <p id="adm-role-detail"></p>
    <div class="adm-row adm-between"><label>Module <select id="adm-role-module"></select></label><button id="adm-role-reset" type="button" hidden>Rétablir le défaut</button></div>
    <div id="adm-role-warning" aria-live="polite"></div>
    <div class="adm-table"><table><thead id="adm-role-head"></thead><tbody id="adm-role-body"></tbody></table></div>
  </section>
  <section class="adm-block" id="adm-attributions" aria-labelledby="adm-assign-title">
    <div class="adm-block-head"><code aria-hidden="true">02</code><div><h2 id="adm-assign-title">Demande et test</h2><p class="adm-help">Consultez le périmètre d’un collaborateur.</p></div></div>
    <div class="adm-columns">
      <div class="adm-block adm-subcard">
        <h3>Test des droits</h3>
        <label>Collaborateur fictif <select id="adm-test-person"></select></label>
        <p id="adm-test-roles" class="adm-help"></p>
        <label>Peut-il / elle… ? <select id="adm-role-test"></select></label>
        <div id="adm-role-result" aria-live="polite"></div>
      </div>
      <div class="adm-block adm-subcard">
        <h3 id="adm-request-title">Suivi de mes demandes</h3>
        <div id="adm-request-state" class="adm-stack"></div>
      </div>
    </div>
    <section id="adm-technical-rules" class="adm-block adm-subcard" hidden>
      <h3>Mouvements et règles automatiques</h3>
      <p>Sacha Robert · Arrivée fictive le 01/12/2026 · Activation du compte et du rôle Collaborateur.</p>
      <ul>
        <li>Début du contrat · Activation à minuit et invitation la veille.</li>
        <li>Fin de contrat · Désactivation du compte et retrait des rôles à 23 h 59.</li>
        <li>Premier rattachement · Attribution du rôle Manager.</li>
        <li>Dernier rattachement retiré · Retrait du rôle Manager.</li>
        <li>Rôle sensible (Administrateur RH) · Demande du RRH, attribution tracée au journal.</li>
      </ul>
      <p class="adm-help">Règle facultative · Au-delà de 90 jours d’inactivité, une suspension peut être proposée.</p>
    </section>
  </section>
  <section class="adm-block" id="adm-revue" aria-labelledby="adm-review-title">
    <div class="adm-block-head"><code aria-hidden="true">03</code><div><h2 id="adm-review-title">Revue des accès</h2><p class="adm-help">Avis RH et validation du RRH des accès sensibles.</p></div></div>
    <div class="adm-row" role="tablist" aria-label="Campagnes">
      <button type="button" class="adm-campaign" id="adm-campaign-past" role="tab" aria-selected="false" aria-controls="adm-review-panel" tabindex="-1">T3 2026 · Clôturée</button>
      <button type="button" class="adm-campaign" id="adm-campaign-current" role="tab" aria-selected="true" aria-controls="adm-review-panel">T4 2026 · En cours</button>
      <button type="button" class="adm-campaign" id="adm-campaign-next" role="tab" aria-selected="false" aria-controls="adm-review-panel" tabindex="-1">T1 2027 · À venir</button>
    </div>
    <div class="adm-stack" id="adm-review-panel" role="tabpanel" aria-labelledby="adm-campaign-current"></div>
  </section>
</div>
</div>`;
