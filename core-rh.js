import { directoryMatches, siteLabel } from './directory-filter.js';
import { openAccessLinkDialog } from './access-link-ui.js';
import { mountAdpWorkspace } from './adp-preview.js';
import { DOSSIER_FIELDS } from './dossier-fields.js';
import { avatarSvg, loadAvatar } from './avatar.js';
// Avatar personnalisé (studio de Mon espace) ou avatar par défaut, propre à chaque personne.
const avatarOf=(id,size=40)=>avatarSvg(loadAvatar(id),{size});
import { buildPersonalSpace, formatSeniority } from './personal-space.js';
import { createOrganization, organizationConnections } from './organization-tree.js';
import { renderNavigation } from './navigation.js';
import { renderPositionsTree } from './positions-tree.js';
import { renderEqualityIndex, equalitySummary, renderEqualityHistory } from './equality-view.js';
import { renderTurnover, renderAbsenteeism, absenteeismSummary, watchAbsences, deltaBadge, flowColumns } from './hr-rates-view.js';
import { setChartData, downloadChartData } from './chart-data.js';
import { payPeople, boxPlot, genderGap, gridPosition, raiseSimulation, meanChart } from './pay-charts.js';
import { computeTurnover, selectPeriodPopulation } from './hr-rates.js';
import { ABSENCE_REASONS, EXIT_REASONS, exitReason } from './hr-rates.js';
import { selectAnalyticsPeople, isAnalyticsProvider, QUALITY_CHECKS, POSITION_CHECKS, positionQuality } from './adp-rules.js';
import { TEMPLATE_GROUPS, TEMPLATES, templateLabel } from './doc-templates.js';
import { openPeopleExport, logPeopleExport } from './people-export.js';
import { buildXlsx } from './xlsx-writer.js';
import { mountMultiFilter } from './multi-filter.js';
import { mountFilterDrawer } from './filter-drawer.js';
import { icon as uiIcon, ICON_NAMES } from './ui-icons.js';
import { enhanceSelect, createDatePicker, toast as uiToast, formatPill } from './ui-kit.js';
import { openDecisionPanel, decisionBadge } from './alert-decision-panel.js';
import { acceptPiece, requestReplacement, confirmRemoval } from './ged-review.js';
import {


  civilToday, addCalendarMonths, completedYears, formatCivilDate as fmt, computeAlerts,
  alertUrgency as urgency, alertSummary, analyzeWorkforce, analyticsSex, completedYears as analyticsAge, formatMeanTenure, formatIndicator, filterVisits, CATEGORIES_EMBAUCHE, CATEGORIES_INTERNES, MEDICAL_DOCUMENT, INTERNAL_GROUPS, requiredDocuments, dossierCompletion, managerDocumentCategory
} from './adp-rules.js';

// Cartes de chaleur à 5 paliers (charte, lot 3) : palier dérivé du niveau calculé, légende Faible → Élevé.
const heatAttrs = level => `style="--level:${level}%" data-step="${level <= 0 ? 0 : Math.min(5, Math.ceil(level / 20))}"`;
const heatLegend = () => `<p class="heat-legend" aria-hidden="true"><span>Faible</span>${[1, 2, 3, 4, 5].map(step => `<i data-step="${step}"></i>`).join('')}<span>Élevé</span></p>`;


// Les dossiers transmis à cette page sont filtrés par le serveur.
const iconPaths = {
  key: '<circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 9.2-9.2M17 6l3 3M14.5 8.5l2 2"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  expand: '<path d="M14 4h6v6"/><path d="M20 4l-7 7"/><path d="M10 20H4v-6"/><path d="M4 20l7-7"/>',
  collapse: '<path d="M20 4l-6 6"/><path d="M14 5v5h5"/><path d="M4 20l6-6"/><path d="M10 19v-5H5"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  edit: '<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
  hierarchy: '<rect x="9" y="2" width="6" height="5" rx="1"/><rect x="3" y="17" width="6" height="5" rx="1"/><rect x="15" y="17" width="6" height="5" rx="1"/><path d="M12 7v5M6 17v-5h12v5"/>',
  home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  user:'<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/>',
  users:'<circle cx="9" cy="7" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M16 4a3 3 0 0 1 0 6M19 13a6 6 0 0 1 3 5v3"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18"/>',
  chart:'<path d="M5 20v-7m7 7V4m7 16V9" stroke-width="3"/>',
  layers:'<path d="m12 2 10 6-10 6L2 8zM2 12l10 6 10-6M2 16l10 6 10-6"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4m-4 4v3"/>',
  mail:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m3 5 9 7 9-7"/>',
  eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  help:'<circle cx="12" cy="12" r="10"/><path d="M9 8a3 3 0 0 1 6 0c0 2-3 3-3 5m0 4h.01"/>',
  info:'<circle cx="12" cy="12" r="10"/><path d="M12 11v6m0-10h.01"/>',
  bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  chevron:'<path d="m9 5 7 7-7 7"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  document:'<path d="M14 2H5v20h14V7zM14 2v5h5M8 11h8m-8 4h8m-8 4h4"/>',
  download:'<path d="M12 3v12m0 0 4-4m-4 4-4-4M5 21h14"/>',
  upload:'<path d="M12 21V9m0 0 4 4m-4-4-4 4M5 3h14"/>',
  warning:'<path d="M12 3 2 20h20L12 3zM12 9v5m0 4h.01"/>',
  briefcase:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  heart:'<path d="M12 21s-7-4.5-9.5-9A5 5 0 0 1 12 6a5 5 0 0 1 9.5 6c-2.5 4.5-9.5 9-9.5 9z"/>',
  folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  grid:'<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  euro:'<path d="M18 6.5A7 7 0 1 0 18 17.5M4 10h9M4 14h9"/>',
  swap:'<path d="M4 8h14m0 0-4-4m4 4-4 4M20 16H6m0 0 4-4m-4 4 4 4"/>',
  cycle:'<path d="M20 11a8 8 0 0 0-14.5-4.5M4 13a8 8 0 0 0 14.5 4.5"/><path d="M5 3v4h4M19 21v-4h-4"/>',
  calendarOff:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18M9.5 14.5l5 5m0-5-5 5"/>',
  shieldCheck:'<path d="M12 2 4 5v6c0 5 3.5 9 8 11 4.5-2 8-6 8-11V5z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  scale:'<path d="M12 3v18M7 21h10M5 7h14M12 5V3"/><path d="m5 7-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/>'
};
// Pictogrammes de la charte (ui-icons.js) ; anciens tracés en secours pour les noms propres à cette page.
function icon(name){if(name==='x')name='close';if(ICON_NAMES.includes(name))return uiIcon(name);return `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name]||iconPaths.document}</svg>`;}
document.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=icon(el.dataset.icon);});

const escape=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let toastTimeout;
// Message de confirmation de la charte (bas de page, fond dense, pictogramme et croix ; 6 s).
function message(text){
  const value=String(text??'');
  const tone=/impossible|échou|erreur|refus|introuvable|nécessite|indisponible|sélectionnez|lecture seule/i.test(value)?'error'
    :/généré|déposé|mis(e)? à jour|confirmée|fermée|ouverte|remplacé|enregistr|archiv|envoy|importé/i.test(value)?'success':'info';
  clearTimeout(toastTimeout);uiToast(value,{tone});
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-demo]');if(b)message(b.dataset.demo);});

const TODAY = civilToday();
const ownFile = new URLSearchParams(location.search).get('mine') === '1';
let dossierPageSize = 10;
let dossierPage = 0;
let detailExpandedId=null;
// Tableau de bord : répartition et ancienneté regroupées par direction ou par service (choix mémorisé dans ce navigateur).
let biOrgLevel=(()=>{try{return localStorage.getItem('synapse-bi-org')==='service'?'service':'direction';}catch{return 'direction';}})();

function elapsedYears(value) {
  return formatIndicator(completedYears(value, TODAY), 'ans');
}

let ALL_PEOPLE_REQUEST=null;
let DIRECTORY_SCOPE=[],DATA=null,SCOPE=null,SELECTED_ID=null,ARCHIVES={},COMPLETENESS=null;
let GED_DOCS=[]; // documents GED du collaborateur sélectionné
let ADP_WORKSPACE=null; // poste de travail RH (raccourcis, tiroir, envois groupés)

async function init(){
  const errEl=document.querySelector('#core-load-error');
  errEl.hidden=true;
  try{
    const population=currentView==='dashboard'?'courants':new URLSearchParams(location.search).get('population')||'courants';
    // Tableau de bord (réservé aux RH) : la population complète est demandée en même temps, pas après.
    if(currentView==='dashboard')ALL_PEOPLE_REQUEST=fetch('/api/core/context?population=tous').then(r=>r.ok?r.json():Promise.reject(Error('HTTP '+r.status)));
    ALL_PEOPLE_REQUEST?.catch(()=>{});
    const res=await fetch('/api/core/context?population='+encodeURIComponent(population));
    if(res.status===401){location.replace('index.html');return;}
    if(!res.ok){showLoadError('Impossible de charger les données (HTTP '+res.status+'). Le serveur est peut-être en cours de démarrage.');return;}
    DATA=await res.json();
    if(!DATA||!DATA.collaborateurs){showLoadError('Format de données inattendu.');return;}
    if(DATA.collaborateurs.length===0){
      showEmptyState();
      return;
    }
    const connected=DATA.collaborateurs.find(e=>e.id===DATA.connectedUserId);
    if(!connected){showLoadError('Utilisateur connecté introuvable (ID: '+escape(DATA.connectedUserId||'indéfini')+').');return;}
    // Fiches archivées ou anonymisées (RGPD) : hors des listes et de l'annuaire ; le Tableau de bord les reçoit pour les sorties réelles.
    SCOPE=ownFile ? [connected] : currentView==='dashboard' ? DATA.collaborateurs : DATA.collaborateurs.filter(person=>!['Archivé','Anonymisé'].includes(person.statut_collaborateur));
    if(currentView==='collaborateurs' && !ownFile && !Array.isArray(DATA.annuaire)){
      showLoadError('Le serveur utilise encore une ancienne version. Arrêtez-le avec Ctrl+C, relancez npm run dev puis rechargez cette page pour accéder à l’annuaire complet.');return;
    }
    DIRECTORY_SCOPE=currentView==='collaborateurs' && !ownFile
      ? (DATA.annuaire||DATA.collaborateurs).map(person=>({...person,...DATA.collaborateurs.find(detail=>detail.id===person.id)}))
      : currentView==='adp'&&DATA.role==='MANAGER' ? SCOPE.filter(person=>person.id!==DATA.connectedUserId&&person.id_manager===DATA.connectedUserId)
      : [...SCOPE];
    sortDirectory();
    buildNavigation();
    if(ownFile){
      const access=document.createElement('a');access.className='secondary';access.href='core-rh.html?view=collaborateurs';access.textContent='Voir l’annuaire de tous les collaborateurs';
      document.querySelector('.page-heading').append(access);
    }
    await buildAlertes();
    // Seules les rubriques de la vue ouverte sont préparées : le Tableau de bord ne charge plus
    // l'annuaire, la fiche d'un collaborateur et ses documents, qui ne s'y affichent pas.
    const wants=id=>view.tabs.includes(id);
    if(wants('dossiers'))buildDossiers();
    if(wants('documents'))buildDocuments();
    if(wants('organigramme'))buildOrganigramme();
    if(wants('positions'))buildPositions();
    if(currentView==='dashboard')buildAnalytics();
    if(wants('medicales'))buildMedicales();
    if(adpWorkspaceEnabled()) ADP_WORKSPACE=mountAdpWorkspace({
      people: DATA.collaborateurs, services: DATA.services, canWrite: canManageRh(),
      selectedId: () => SELECTED_ID,
      openDossier: (id,section='documents') => openDossier(id,section),
      bindDownloads: bindDocumentDownloads,
      refreshDossier: () => { renderDetail(); return refreshGedCompleteness(); }
    });
    setupTabs();
    setupSearch();
    initImport();
    configureView();
    if(adpWorkspaceEnabled()) refreshGedCompleteness().catch(()=>{});
    const requestedPerson=new URLSearchParams(location.search).get('person');
    const requestedSection=new URLSearchParams(location.search).get('section');
    // Les rubriques administratives (identité, contrat, documents) sont dans Administration du personnel.
    if(currentView==='collaborateurs'&&requestedPerson&&['identity','contract','documents'].includes(requestedSection)&&canOpenAdminDossier(requestedPerson)){location.replace(adminDossierHref(requestedPerson,requestedSection));return;}
    if(currentView==='collaborateurs'&&requestedPerson)openDossier(requestedPerson,['profil','equipe','suivi','integration'].includes(requestedSection)?requestedSection:new URLSearchParams(location.search).get('expanded')==='1');
    const requestedEmployee=new URLSearchParams(location.search).get('employee');
    if((adpWorkspaceEnabled()||adpTeamEnabled())&&requestedEmployee&&requestedSection&&['','#dossiers','#bureau-rh'].includes(location.hash))openDossier(requestedEmployee,requestedSection);
    if(currentView==='organigramme'&&requestedPerson&&organization?.byId?.get(requestedPerson))focusOrganizationPerson(requestedPerson);
  }catch(err){
    console.error('Core RH — erreur de chargement:',err);
    showLoadError("Le serveur ne répond pas. Vérifiez qu'il est bien lancé, puis réessayez.");
  }
}

function showLoadError(msg){
  document.querySelector('.dashboard-content')?.removeAttribute('data-view-pending');
  if(!document.querySelector('#navigation')?.childElementCount)buildNavigation();
  const el=document.querySelector('#core-load-error');
  el.hidden=false;
  el.innerHTML=`<div class="core-error-box"><p>${escape(msg)}</p><button class="primary" id="core-retry-btn">Réessayer</button></div>`;
  const btn=document.querySelector('#core-retry-btn');
  if(btn)btn.addEventListener('click',()=>{el.hidden=true;init();});
}

function showEmptyState(){
  document.querySelector('.dashboard-content')?.removeAttribute('data-view-pending');
  const el=document.querySelector('#core-load-error');
  el.hidden=false;
  el.innerHTML=`<div class="core-empty-box"><p>Aucun collaborateur — Importer un fichier CSV</p><button class="primary" id="core-import-btn">Importer un fichier CSV</button></div>`;
  document.querySelector('#import-toolbar').style.display='flex';
  document.querySelector('[data-tab="dossiers"]').click();
  document.querySelector('#dossier-rows').innerHTML='<tr><td colspan="4" class="muted">Aucun collaborateur.</td></tr>';
  const btn=document.querySelector('#core-import-btn');
  if(btn)btn.addEventListener('click',()=>{if(typeof openImportWizard==='function')openImportWizard();});
  buildNavigation();
  setupTabs();
  initImport();
  configureView();
}

const VIEW_CONFIG = {
  organigramme: { nav:'organization', title:'Organigramme', description:'Explorer les équipes et les liens hiérarchiques.', hideTitle:false, tabs:['organigramme','positions'], defaultTab:'organigramme' },
  collaborateurs: { nav: 'employees', title: 'Annuaire', description: 'Retrouver un collègue, son équipe et ses coordonnées.', hideTitle:false, tabs: ['dossiers'], defaultTab: 'dossiers' },
  // Le journal des modifications est uniquement dans Administration → Journal (core-rh.html?view=parametrage#set-journal).
  dashboard: { nav: 'dashboard', title: 'Tableau de bord', description: 'Analysez les effectifs et les indicateurs RH de votre périmètre.', hideTitle:false, tabs: ['dashboard-summary', 'analytics', 'turnover', 'absenteisme', 'remunerations', 'egalite', 'data-quality'], defaultTab: 'dashboard-summary' },
  adp: { nav: 'adp', title: 'Administration du personnel', description: 'Documents, échéances contractuelles et suivi administratif.', hideTitle:false, tabs: ['alertes', 'dossiers', 'documents', 'medicales'], defaultTab: 'alertes' },
  parametrage: { nav: 'settings', title: 'Paramètres administrateur', description: 'Import, export, valeurs des référentiels, rôles et droits, RGPD.', hideTitle:true, tabs: [], defaultTab: null }
};
const requestedView = new URLSearchParams(location.search).get('view') || 'collaborateurs';
// Ancienne adresse du journal (onglet du Tableau de bord) : il est désormais dans l'Administration.
if(requestedView==='dashboard'&&location.hash==='#journal')location.replace('core-rh.html?view=parametrage#set-journal');
const legacyOrganization=requestedView==='collaborateurs'&&location.hash==='#organigramme';
if(legacyOrganization){const url=new URL(location.href);url.searchParams.set('view','organigramme');url.searchParams.delete('mine');url.hash='';history.replaceState(null,'',url.href);}
const currentView = legacyOrganization?'organigramme':Object.hasOwn(VIEW_CONFIG, requestedView) ? requestedView : 'collaborateurs';
// Charte du périmètre Annuaire / Administration du personnel (harmonie-espace-annuaire-adp.css) : seulement ces deux vues.
document.body.dataset.coreView=currentView;
document.body.classList.toggle('charte-perimetre',['collaborateurs','adp'].includes(currentView));
const view = VIEW_CONFIG[currentView];
function adpWorkspaceEnabled(){
  return currentView==='adp' && DATA?.role==='RH_ADMIN';
}
// Lot 3 · Le manager consulte les dossiers de son équipe directe (documents partagés, échéances).
function adpTeamEnabled(){
  return currentView==='adp' && DATA?.role==='MANAGER';
}
async function refreshGedCompleteness(){
  const response=await fetch('/api/ged/completeness',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  if(!response.ok) throw new Error('Complétude indisponible.');
  const result=await response.json();
  if(result.byId){
    COMPLETENESS=result.byId;
    const th=document.querySelector('.core-list thead .col-email');
    if(th)th.textContent='Dossier';
    renderDossiers();
  }
  return result;
}
function sandboxWritable(){return Boolean(DATA?.demo && DATA?.sandboxSource?.isolated);}
function canManageRh(){return DATA?.role === 'RH_ADMIN' && (!DATA?.demo || sandboxWritable());}
function canOpenTab(id){
  return view.tabs.includes(id) && (currentView!=='adp' || id==='alertes' || adpWorkspaceEnabled() || (id==='dossiers' && adpTeamEnabled())) && (id !== 'medicales' || canManageRh()) && (id !== 'positions' || ['RH_ADMIN','MANAGER'].includes(DATA?.role));
}

function buildNavigation(){
  const role = DATA?.collaborateurs?.find(e => e.id === DATA.connectedUserId)?.role ;
  renderNavigation(view.nav, role, DATA);
}

// Filtres des autres pages : même panneau latéral que le tableau de bord (la recherche reste dans la barre).
let pageFiltersMounted=false;
let directoryFilterDrawer=null;
function mountPageFilters(){
  if(pageFiltersMounted)return;pageFiltersMounted=true;
  const $=selector=>document.querySelector(selector);
  directoryFilterDrawer=mountFilterDrawer($('#dossier-filter-service'),{
    title:'Filtres de l’annuaire',
    fields:[{select:$('#dossier-filter-direction'),label:'Direction'},{select:$('#dossier-filter-service'),label:'Service'},{select:$('#dossier-filter-site'),label:'Site'},{select:$('#dossier-filter-contract'),label:'Contrat'},{select:$('#dossier-population'),label:'Population'},{select:$('#dossier-filter-role'),label:'Profil'}],
    getAdditionalFilterLabel:activeQuickFilterLabel,
    onReset:()=>{
      if(!quickFilter)return;
      clearQuickFilter();resetDossierPage();
    },
  });
  mountFilterDrawer($('#med-filter'),{title:'Filtres des visites médicales',fields:[{select:$('#med-filter'),label:'Périmètre'}]});
  mountFilterDrawer($('#orga-filter-service'),{title:'Filtres de l’organigramme',fields:[{select:$('#orga-filter-service'),label:'Service'}]});
  mountFilterDrawer($('#positions-service'),{title:'Filtres des positions',fields:[{select:$('#positions-service'),label:'Service'}]});
}
function configureView(){
  // La bonne vue est en place : le contenu peut s'afficher (voir data-view-pending dans core-rh.html).
  // Administration du personnel : l'onglet d'ouverture dépend du profil (RH : dossiers ; manager : échéances),
  // on attend donc de le connaître pour ne pas montrer brièvement le mauvais onglet.
  if(DATA||currentView!=='adp')document.querySelector('.dashboard-content')?.removeAttribute('data-view-pending');
  mountPageFilters();
  document.querySelector('#dashboard-common').hidden=currentView!=='dashboard';
  document.querySelector('.page-heading').classList.toggle('collaborators-heading',currentView==='collaborateurs');
  // Titre masqué visuellement quand les onglets suffisent (reste lu par les lecteurs d’écran).
  document.querySelector('.page-heading').classList.toggle('heading-visually-hidden',Boolean(view.hideTitle)&&!(currentView==='collaborateurs'&&ownFile));
  document.title = `${view.title} — Synapse 360`;
  document.querySelector('.portal-name').textContent = view.title;
  document.querySelector('.page-heading h1').textContent = currentView === 'collaborateurs' && ownFile ? 'Ma fiche collaborateur' : view.title;
  document.querySelector('.page-heading p').textContent = view.description;
  document.querySelector('.page-heading p').hidden = !view.description;
  document.querySelector('.core-tabs').hidden = !view.tabs.length;
  document.querySelector('.core-tabs').setAttribute('aria-label', `Sections ${view.title}`);
  document.querySelectorAll('.core-tabs [role="tab"]').forEach(tab => {
    tab.hidden = !canOpenTab(tab.dataset.tab);
  });
  // Une barre d'onglets avec un seul onglet doublonne le menu des modules : on la masque.
  if ([...document.querySelectorAll('.core-tabs [role="tab"]')].filter(tab => !tab.hidden).length < 2) document.querySelector('.core-tabs').hidden = true;
  const dossierLabel = document.querySelector('[data-tab="dossiers"]');
  dossierLabel.innerHTML = `${icon(currentView === 'adp' ? 'folder' : 'users')} ${currentView === 'adp' ? (adpTeamEnabled() ? 'Dossiers de mon équipe' : 'Dossier salarié et GED') : 'Annuaire'}`;
  if(adpTeamEnabled()&&!document.querySelector('#adp-team-note'))document.querySelector('#tab-dossiers').insertAdjacentHTML('afterbegin',`<p class="form-banner is-info adp-team-note" id="adp-team-note">${icon('info')}<span>Vous consultez les dossiers de votre équipe directe : documents partagés avec vous, pièces que vous pouvez déposer et suivi de l’arrivée. Le dossier complet reste géré par le service RH.</span></p>`);
  const directoryImport=document.querySelector('#directory-import-csv');
  directoryImport.hidden=!(currentView==='collaborateurs' && canManageRh());
  directoryImport.onclick=openImportWizard;
  const settings = currentView === 'parametrage' && DATA?.role === 'RH_ADMIN';
  document.querySelector('#settings-overview').hidden = !settings;
  if(settings) import('./settings-advanced.js').then(module=>module.renderAdvancedSettings(DATA)).catch(()=>{});
  // Le contrôle du rôle pour l’import reste effectué par initImport().
  if(!settings) document.querySelector('#import-toolbar').hidden = true;
  else document.querySelector('#import-toolbar').hidden = false;
  if(currentView !== 'adp') document.querySelector('#alert-banner').hidden = true;
  const requestedTab = location.hash==='#bureau-rh' && adpWorkspaceEnabled() ? 'dossiers' : location.hash.slice(1);
  const defaultTab=adpWorkspaceEnabled()||adpTeamEnabled()?'dossiers':view.defaultTab;
  // Poste de travail RH en une page : la génération s'ouvre dans un tiroir au-dessus des dossiers.
  if(requestedTab==='documents'&&ADP_WORKSPACE){activateTab('dossiers');history.replaceState(null,'',`${location.pathname}${location.search}#dossiers`);ADP_WORKSPACE.openGenerate(new URLSearchParams(location.search).get('employee'));return;}
  activateTab(canOpenTab(requestedTab) ? requestedTab : defaultTab);
}

function activateTab(id){
  const previous=document.querySelector('.tab-panel.active:not([hidden])');
  const incoming=document.getElementById(`tab-${id}`);
  if(previous===incoming)return;
  if(id==='organigramme' && organization)resetOrganization();
  document.querySelectorAll('.core-tabs [role="tab"]').forEach(tab => {
    const selected = tab.dataset.tab === id;
    tab.classList.toggle('active', selected);
    tab.setAttribute('aria-selected', String(selected));
  });
  document.querySelectorAll('.tab-panel').forEach(panel => {
    const selected = panel.id === `tab-${id}`;
    panel.hidden = !selected;
    panel.classList.toggle('active', selected);
    panel._tabTransition?.cancel();
  });
  if(id==='positions')positionsView?.refresh();
  if(currentView==='dashboard')document.dispatchEvent(new CustomEvent('dashboard-tab',{detail:id}));
  if(matchMedia('(max-width: 640px)').matches)document.querySelector(`.core-tabs [data-tab="${id}"]`)?.scrollIntoView({block:'nearest',inline:'nearest'});
  if(previous && incoming && !window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    incoming._tabTransition=incoming.animate([
      {opacity:0,transform:'translateY(5px)'},
      {opacity:1,transform:'translateY(0)'}
    ],{duration:180,easing:'cubic-bezier(.2,.7,.3,1)'});
  }
}

// ---- Onglets des vues partageant le même dossier salarié ----
function setupTabs(){
  document.querySelectorAll('.core-tabs [role="tab"]').forEach(tab => {
    tab.onclick = () => {
      if(!canOpenTab(tab.dataset.tab)) return;
      activateTab(tab.dataset.tab);
      history.replaceState(null, '', `${location.pathname}${location.search}#${tab.dataset.tab}`);
    };
  });
  configureView();
}

window.addEventListener('hashchange', () => {
  if(currentView==='collaborateurs'&&location.hash==='#organigramme'){const url=new URL(location.href);url.searchParams.set('view','organigramme');url.searchParams.delete('mine');url.hash='';location.replace(url.href);return;}
  const requestedTab = location.hash==='#bureau-rh' && adpWorkspaceEnabled() ? 'dossiers' : location.hash.slice(1);
  if(requestedTab==='documents'&&ADP_WORKSPACE){history.replaceState(null,'',`${location.pathname}${location.search}#dossiers`);activateTab('dossiers');ADP_WORKSPACE.openGenerate(SELECTED_ID);return;}
  if(canOpenTab(requestedTab)) activateTab(requestedTab);
  if(currentView==='adp')window.scrollTo({top:0});
});

// Compétences : liste publique de l’annuaire, sinon colonne du dossier.
function entrySkills(e){
  if(Array.isArray(e.competences)&&e.competences.length)return e.competences;
  return String(e.competences_cles||'').split('|').map(x=>x.trim()).filter(Boolean);
}
function skillHits(e,q){
  const needle=normalizeText(q).trim();
  if(needle.length<2)return '';
  const hits=entrySkills(e).filter(skill=>normalizeText(skill).includes(needle));
  return hits.length?`<span class="skill-hits" aria-label="Compétences correspondantes">${hits.map(skill=>`<span class="skill-hit">${escape(skill)}</span>`).join('')}</span>`:'';
}
// F6 · Présence : seulement « absent » ou non pour le jour ouvré, jamais le motif.
let PRESENCE=null;
async function loadPresence(){
  if(PRESENCE||currentView!=='collaborateurs'||ownFile)return;
  try{const res=await fetch('/api/core/presence',{cache:'no-store'});if(!res.ok)return;const data=await res.json();PRESENCE={day:data.day,absent:new Set(data.absent||[])};renderDossiers();}catch{}
}
function presenceDayLabel(){
  if(!PRESENCE)return '';
  const now=new Date(),today=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  return PRESENCE.day===today?'aujourd’hui':new Date(`${PRESENCE.day}T12:00:00`).toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});
}
// Hors jour ouvré (week-end, férié), on n'annonce pas « présent » : on dit quand la personne est attendue.
function presenceToday(){const now=new Date();return PRESENCE&&PRESENCE.day===`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;}
function presenceText(person){
  const away=PRESENCE.absent.has(person.id);
  if(presenceToday())return away?'Absent·e aujourd’hui':'Présent·e aujourd’hui';
  return away?`Absent·e ${presenceDayLabel()}`:`Jour non travaillé · de retour ${presenceDayLabel()}`;
}
function presenceLine(person){
  if(!PRESENCE||!person)return '';
  return `<p class="presence-line">${presenceDot(person)}${escape(presenceText(person))}</p>`;
}
function presenceDot(person){
  if(!PRESENCE||!person)return '';
  const away=PRESENCE.absent.has(person.id),label=presenceText(person);
  return `<span class="presence-dot ${away?'is-away':presenceToday()?'is-in':'is-off'}" role="img" aria-label="${escape(label)}" title="${escape(label)}"></span>`;
}
// Lot 3 · Bandeau « Arrivée » en tête du dossier (RH) : pièces d'embauche, collecte, relances, parcours.
function isRecentHire(person){
  const start=new Date(`${String(person?.date_embauche||'').slice(0,10)}T12:00:00`);
  if(Number.isNaN(start.getTime()))return false;
  const days=Math.floor((Date.now()-start.getTime())/86400000);
  return days>=0&&days<=90;
}
async function loadArrivalBanner(e,box){
  const slot=box.querySelector('#ged-arrival');
  if(!slot||currentView!=='adp'||DATA.role!=='RH_ADMIN')return;
  const recent=isRecentHire(e);
  const post=(url,body)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(r=>r.ok?r.json():null).catch(()=>null);
  const [col,onb]=await Promise.all([post('/api/ged/collecte-get',{empId:e.id,userId:DATA.connectedUserId}),recent?post('/api/onboarding/get',{empId:e.id}):null]);
  if(SELECTED_ID!==e.id||!slot.isConnected)return;
  const collecte=col?.collecte||null,onboarding=onb?.onboarding||null;
  if(!recent&&!collecte){slot.innerHTML='';return;}
  const present=new Set(GED_DOCS.filter(d=>!d.deleted&&d.statut!=='a_remplacer').map(d=>d.category));
  const {missing}=dossierCompletion(e,GED_DOCS,{categories:CATEGORIES_EMBAUCHE});
  const asked=collecte?.piecesDemandees||[];
  // État par pièce calculé par le serveur (dépôts du salarié, revue RH) ; repli sur la présence d'un document.
  const pieces=collecte?.pieces||asked.map(category=>({category,statut:present.has(category)?'recue':'manquante'}));
  const received=pieces.filter(p=>p.statut!=='manquante'&&p.statut!=='a_remplacer');
  const toCheck=pieces.filter(p=>p.statut==='a_verifier').length,toReplace=pieces.filter(p=>p.statut==='a_remplacer').length;
  const lastReminder=(collecte?.relances||[]).at(-1);
  const start=e.date_embauche?new Date(`${e.date_embauche}T12:00:00`):null;
  const sinceDays=start?Math.floor((Date.now()-start.getTime())/86400000):null;
  const longDate=iso=>new Date(String(iso).length>10?iso:`${iso}T12:00:00`).toLocaleDateString('fr-FR',{day:'numeric',month:'long'});
  const writable=canManageRh();
  const piecesText=missing.length?`${missing.length} pièce${missing.length>1?'s':''} d’embauche manquante${missing.length>1?'s':''}`:'Pièces d’embauche complètes';
  slot.innerHTML=`<section class="arrival-banner" aria-labelledby="arrival-title">
    <div class="arrival-head"><span class="arrival-icon" aria-hidden="true">${icon('sparkle')}</span><div><h4 id="arrival-title">${recent?`Arrivée de ${escape(e.prenom)}`:`Collecte de pièces en cours`}</h4>
      <p>${recent?`${start?`Arrivé·e le ${escape(longDate(e.date_embauche))}${sinceDays!=null?` · J+${sinceDays}`:''}`:''}${e.date_fin_periode_essai_simulee?` · fin de période d’essai le ${escape(longDate(e.date_fin_periode_essai_simulee))}`:''}`:`Pièces demandées à ${escape(e.prenom)} ${escape(e.nom)}, déposées depuis Mon espace.`}</p></div></div>
    <div class="arrival-grid">
      <div class="arrival-step ${missing.length?'is-todo':'is-done'}"><span class="arrival-step-title">${icon(missing.length?'upload':'checkCircle')}Pièces d’embauche</span><strong>${piecesText}</strong>
        ${missing.length?`<p class="arrival-chips">${missing.map(([,label])=>`<span>${escape(label)}</span>`).join('')}</p>`:''}</div>
      <div class="arrival-step ${collecte?'is-open':''}"><span class="arrival-step-title">${icon('calendar')}Collecte des pièces</span>
        ${collecte?`<strong>Ouverte le ${escape(longDate(collecte.openedDate))}</strong><p>${received.length} reçue${received.length>1?'s':''} sur ${asked.length} demandée${asked.length>1?'s':''}${toCheck?` · <strong>${toCheck} à vérifier</strong>`:''}${toReplace?` · ${toReplace} à remplacer`:''}${lastReminder?` · relancé le ${escape(longDate(lastReminder.at))}`:' · pas encore de relance'}</p>`
          :`<strong>Aucune collecte ouverte</strong><p>Le collaborateur ne peut pas encore déposer ses pièces dans Mon espace.</p>`}
        ${writable?`<div class="arrival-actions">${collecte?`<button type="button" class="button-secondary" data-arrival="remind">${icon('send')}<span>Relancer</span></button><button type="button" class="button-tertiary" data-arrival="manage">Gérer</button>`:`<button type="button" class="button-secondary" data-arrival="open">${icon('send')}<span>${missing.length?`Demander ${missing.length>1?`les ${missing.length} pièces`:'la pièce'}`:'Ouvrir la collecte'}</span></button>`}</div>`:''}</div>
      ${recent?`<div class="arrival-step ${onboarding&&onboarding.done===onboarding.total?'is-done':''}"><span class="arrival-step-title">${icon('star')}Parcours d’arrivée</span>
        ${onboarding?`<strong>${onboarding.done} / ${onboarding.total} étapes</strong><div class="onboarding-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${onboarding.total}" aria-valuenow="${onboarding.done}" aria-label="Étapes du parcours réalisées"><span style="width:${Math.round(100*onboarding.done/onboarding.total)}%"></span></div>`:'<strong>Parcours indisponible</strong>'}
        <a class="link-button" href="core-rh.html?view=collaborateurs&amp;person=${encodeURIComponent(e.id)}&amp;section=integration">Voir le parcours</a></div>`:''}
    </div></section>`;
  slot.querySelector('[data-arrival="manage"]')?.addEventListener('click',()=>openCollecteManager());
  const act=async(button,url,body,done)=>{
    button.disabled=true;
    try{
      const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      const data=await res.json().catch(()=>({}));
      if(!res.ok)throw new Error(data.error||'Action impossible.');
      message(done);loadArrivalBanner(e,box);
    }catch(error){message(error.message);button.disabled=false;}
  };
  slot.querySelector('[data-arrival="open"]')?.addEventListener('click',event=>act(event.currentTarget,'/api/ged/collecte-open',{empId:e.id,userId:DATA.connectedUserId,piecesDemandees:missing.length?missing.map(([cat])=>cat):CATEGORIES_EMBAUCHE},`Collecte ouverte : ${e.prenom} ${e.nom} peut déposer ses pièces dans Mon espace.`));
  slot.querySelector('[data-arrival="remind"]')?.addEventListener('click',event=>act(event.currentTarget,'/api/ged/collecte-relance',{empId:e.id,userId:DATA.connectedUserId},`Relance enregistrée : elle apparaît dans Mon espace de ${e.prenom} ${e.nom}.`));
}
// F3 · Parcours d'arrivée dans la fiche : le manager direct et le RH cochent les étapes.
async function loadFicheOnboarding(person){
  const box=document.querySelector('#fiche-onboarding');
  const entry=DIRECTORY_SCOPE.find(item=>item.id===person?.id);
  if(!box||!entry?.nouvel_arrivant||!['MANAGER','RH_ADMIN'].includes(DATA.role)||person.id===DATA.connectedUserId)return;
  try{
    const res=await fetch('/api/onboarding/get',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empId:person.id})});
    if(!res.ok)return;
    const {onboarding}=await res.json();
    if(!onboarding||document.querySelector('#fiche-onboarding')!==box)return;
    renderOnboardingBlock(box,onboarding);
  }catch{}
}
// Suivi des échéances (lot 2) · Démarches de sortie : ouvertes par une fin de contrat ou d'essai validée par la RH.
async function loadFicheOffboarding(person){
  const box=document.querySelector('#fiche-offboarding');
  if(!box||!['MANAGER','RH_ADMIN'].includes(DATA.role)||person?.id===DATA.connectedUserId)return;
  try{
    const res=await fetch('/api/offboarding/get',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empId:person.id})});
    if(!res.ok)return;
    const {offboarding}=await res.json();
    if(!offboarding||document.querySelector('#fiche-offboarding')!==box)return;
    renderOffboardingBlock(box,offboarding);
  }catch{}
}
function renderOffboardingBlock(box,off){
  const days=Math.round((new Date(`${off.date}T12:00:00`)-new Date())/86400000);
  box.innerHTML=`<section class="fiche-block onboarding-block offboarding-block"><h4>${icon('logout')}Démarches de sortie <span class="onboarding-count">${off.done} / ${off.total}</span></h4>
    <div class="onboarding-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${off.total}" aria-valuenow="${off.done}" aria-label="Démarches réalisées"><span style="width:${Math.round(100*off.done/off.total)}%"></span></div>
    <p class="field-help">${escape(off.motif)} · dernier jour le ${escape(fmt(off.date))}${days>=0?` · J‑${days}`:''} · ouvertes par ${escape(off.openedBy||'le service RH')}</p>
    <ul class="onboarding-steps">${off.steps.map(step=>`<li><label><input type="checkbox" data-offboarding-step="${escape(step.key)}" ${step.done?'checked':''} ${off.canEdit?'':'disabled'}><span><strong>${escape(step.label)}</strong><small>${step.done&&step.by?`Fait par ${escape(step.by)} le ${escape(fmt(String(step.at).slice(0,10)))}`:escape(step.hint)}</small></span></label></li>`).join('')}</ul>
  </section>`;
  box.querySelectorAll('[data-offboarding-step]').forEach(input=>input.addEventListener('change',async()=>{
    input.disabled=true;
    try{
      const res=await fetch('/api/offboarding/check',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empId:off.empId,key:input.dataset.offboardingStep,done:input.checked})});
      const result=await res.json().catch(()=>({}));
      if(res.ok){renderOffboardingBlock(box,result.offboarding);box.querySelector(`[data-offboarding-step="${CSS.escape(input.dataset.offboardingStep)}"]`)?.focus();}
      else{input.checked=!input.checked;input.disabled=false;message(result.error||'Impossible d’enregistrer.');}
    }catch{input.checked=!input.checked;input.disabled=false;}
  }));
}
// Étapes cochées automatiquement (visite médicale, période d'essai) : état lu dans le dossier, raccourci pour le RH.
function onboardingAutoStep(step){
  const note=step.exempt?'Sans objet pour ce type de contrat.'
    :step.done?(step.at?`Renseigné dans le dossier (visite du ${fmt(String(step.at).slice(0,10))}).`:'Renseigné dans le dossier.')
    :step.hint;
  return `<li class="onboarding-auto${step.done?' is-done':''}"><label><input type="checkbox" ${step.done?'checked':''} disabled aria-describedby="onb-${escape(step.key)}"><span><strong>${escape(step.label)}</strong><small id="onb-${escape(step.key)}">${escape(note)}</small></span></label>${!step.done&&step.href?`<a class="button-secondary onboarding-shortcut" href="${escape(step.href)}" data-suivi-link="${escape(step.anchor)}">${icon('edit')}<span class="button-label">Renseigner</span></a>`:''}</li>`;
}
function renderOnboardingBlock(box,onboarding){
  const days=onboarding.finEssai?Math.round((new Date(`${onboarding.finEssai}T12:00:00`)-new Date())/86400000):null;
  box.innerHTML=`<section class="fiche-block onboarding-block"><h4>${icon('star')}Parcours d’arrivée <span class="onboarding-count">${onboarding.done} / ${onboarding.total}</span></h4>
    <div class="onboarding-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${onboarding.total}" aria-valuenow="${onboarding.done}" aria-label="Étapes réalisées"><span style="width:${Math.round(100*onboarding.done/onboarding.total)}%"></span></div>
    ${onboarding.finEssai?`<p class="field-help">Fin de période d’essai le ${escape(fmt(onboarding.finEssai))}${days!=null&&days>=0?` · J‑${days}`:''}</p>`:''}
    <ul class="onboarding-steps">${onboarding.steps.map(step=>step.automatic?onboardingAutoStep(step):`<li><label><input type="checkbox" data-onboarding-step="${escape(step.key)}" ${step.done?'checked':''} ${onboarding.canEdit?'':'disabled'}><span><strong>${escape(step.label)}</strong><small>${step.done&&step.by?`Fait par ${escape(step.by)} le ${escape(fmt(String(step.at).slice(0,10)))}`:escape(step.hint)}</small></span></label></li>`).join('')}</ul>
  </section>`;
  // Raccourci « Renseigner » : dans Administration du personnel, on bascule sur la rubrique sans recharger la page.
  box.querySelectorAll('[data-suivi-link]').forEach(link=>link.addEventListener('click',event=>{
    if(currentView!=='adp'||!DIRECTORY_SCOPE.some(person=>person.id===onboarding.empId))return;
    event.preventDefault();
    suiviFocus=link.dataset.suiviLink;
    openDossier(onboarding.empId,'suivi');
  }));
  box.querySelectorAll('[data-onboarding-step]').forEach(input=>input.addEventListener('change',async()=>{
    input.disabled=true;
    try{
      const res=await fetch('/api/onboarding/check',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empId:onboarding.empId,key:input.dataset.onboardingStep,done:input.checked})});
      const result=await res.json().catch(()=>({}));
      if(res.ok)renderOnboardingBlock(box,result.onboarding);else{input.checked=!input.checked;input.disabled=false;alert(result.error||'Impossible d’enregistrer.');}
    }catch{input.checked=!input.checked;input.disabled=false;}
  }));
}
// ---- Dossier · Essai et suivi médical (RH) : période d'essai et visites médicales historisées, saisie sur place ----
const TRIAL_STATUS={'en-cours':['En cours','soon'],renouvelee:['Renouvelée','soon'],confirmee:['Confirmée','ok'],rompue:['Rompue','info'],terminee:['Terminée sans décision','overdue'],'a-renseigner':['À renseigner','overdue'],'sans-objet':['Sans objet','info']};
const VISIT_STATUS={overdue:['En retard','overdue'],upcoming:['À planifier','soon'],ok:['À jour','ok'],missing:['À renseigner','info']};
const VISIT_LABELS={embauche:'Visite d’information et de prévention (embauche)','périodique':'Visite périodique',reprise:'Visite de reprise','pre-reprise':'Visite de pré-reprise','mi-carriere':'Visite de mi-carrière',demande:'Visite à la demande',aptitude:'Examen d’aptitude (suivi renforcé)',intermediaire:'Visite intermédiaire (suivi renforcé)'};
const TRIAL_HINTS={
  debut:'Début et fin prévue de la période d’essai, si elle diffère de la durée par défaut.',
  renouvellement:'Un seul renouvellement, s’il est prévu par un accord de branche étendu et par le contrat, avec l’accord écrit du salarié, avant la fin de l’essai. La fiche est mise à jour.',
  confirmation:'La date est notée dans la fiche ; l’alerte de fin d’essai disparaît.',
  rupture:'La date de sortie est notée dans la fiche et les démarches de sortie sont ouvertes. Respectez le délai de prévenance.',
  note:'Information libre, sans effet sur la fiche.'
};
let suiviFocus=new URLSearchParams(location.search).get('focus');
async function suiviJson(url,body){
  const res=await fetch(url,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
  const data=await res.json().catch(()=>({}));
  if(!res.ok)throw new Error(data.error||'Action impossible.');
  return data;
}
const suiviDate=value=>value?escape(fmt(value)):'<span class="value-empty">Non renseigné</span>';
const suiviAuthor=(by,at)=>by||at?`<small class="muted">Saisi${by?` par ${escape(by)}`:''}${at?` le ${escape(fmt(String(at).slice(0,10)))}`:''}</small>`:'';
function suiviHistory(items,empty,kind){
  if(!items.length)return `<p class="field-help">${escape(empty)}</p>`;
  return `<ol class="suivi-history">${items.map(item=>`<li><span class="suivi-history-date">${escape(fmt(item.date))}</span><div class="suivi-history-text"><strong>${escape(item.title)}</strong>${item.detail?`<small>${escape(item.detail)}</small>`:''}${suiviAuthor(item.by,item.at)}</div>${item.removable?`<button type="button" class="icon-button is-danger" data-suivi-remove="${kind}" data-id="${escape(item.id)}" aria-label="Supprimer : ${escape(item.title)} du ${escape(fmt(item.date))}" title="Supprimer (saisie erronée)">${icon('trash')}</button>`:''}</li>`).join('')}</ol>`;
}
async function loadFicheSuivi(e,box){
  await Promise.all([renderFicheEssai(e,box),renderFicheMedical(e,box)]);
  if(!suiviFocus||SELECTED_ID!==e.id)return;
  const target=box.querySelector(suiviFocus==='medical'?'#fiche-medical':'#fiche-essai');
  // La fiche peut être redessinée juste après l'ouverture (données rafraîchies) : la demande reste valable quelques secondes.
  const address=new URL(location.href);
  if(address.searchParams.has('focus')){address.searchParams.delete('focus');history.replaceState(history.state,'',address);}
  clearTimeout(loadFicheSuivi.timer);
  loadFicheSuivi.timer=setTimeout(()=>{suiviFocus=null;},4000);
  if(!target||target.closest('[hidden]'))return;
  target.scrollIntoView({behavior:'smooth',block:'start'});
  target.classList.add('is-focused');
  target.querySelector('[data-suivi-add]')?.focus({preventScroll:true});
}
async function renderFicheEssai(e,box){
  const slot=box.querySelector('#fiche-essai');
  if(!slot)return;
  let data;
  try{data=await suiviJson('/api/adp/essai?empId='+encodeURIComponent(e.id));}
  catch(err){if(slot.isConnected)slot.innerHTML=`<p class="form-error">${escape(err.message)}</p>`;return;}
  if(SELECTED_ID!==e.id||!slot.isConnected)return;
  const s=data.summary;
  const [label,tone]=TRIAL_STATUS[s.status]||[s.status,'info'];
  const open=s.applies&&!['confirmee','rompue'].includes(s.status);
  const source={classification:`Fin prévue calculée : ${s.months} mois après l’embauche (${s.categorie}).`,'référentiel':'Fin prévue reprise du référentiel importé.',saisie:'Fin prévue saisie dans le dossier.'}[s.source]||'Aucune fin prévue : renseignez la période d’essai.';
  const fv=(name,html)=>`<div><dt>${escape(name)}</dt><dd>${html}</dd></div>`;
  const events=[...s.events].reverse().map(ev=>({id:ev.id,date:ev.date,title:data.labels[ev.kind]||ev.kind,
    detail:[ev.dateFin?`${ev.kind==='debut'?'Fin prévue le':'Nouvelle fin le'} ${fmt(ev.dateFin)}`:'',ev.commentaire||''].filter(Boolean).join(' · '),by:ev.createdBy,at:ev.createdAt,removable:['debut','note'].includes(ev.kind)}));
  slot.innerHTML=`<section class="fiche-block suivi-block" aria-labelledby="suivi-essai-title">
    <div class="suivi-head"><h4 id="suivi-essai-title">${icon('clock')}Période d’essai</h4><span class="med-status ${tone}">${escape(label)}</span></div>
    ${s.applies?`<dl class="fiche-fields cols-2">${fv('Début',suiviDate(s.start))}${fv('Fin prévue',suiviDate(s.initialEnd))}${s.renewedEnd?fv('Fin après renouvellement',suiviDate(s.renewedEnd)):''}${s.confirmedOn?fv('Confirmée le',suiviDate(s.confirmedOn)):''}${s.brokenOn?fv('Rompue le',suiviDate(s.brokenOn)):''}</dl>
      <p class="field-help">${escape(source)}</p>
      <div class="suivi-actions"><button type="button" class="${open?'button-primary':'button-secondary'}" data-suivi-add="essai">${icon(open?'plus':'edit')}<span class="button-label">${open?'Renseigner la période d’essai':'Ajouter une note'}</span></button></div>`
      :`<p class="field-help">Pas de période d’essai suivie pour ce type de contrat (${escape(e.type_contrat||'non renseigné')}).</p>`}
    <h5 class="suivi-subtitle">Historique</h5>
    ${suiviHistory(events,'Aucun événement saisi pour le moment.','essai')}
  </section>`;
  slot.querySelector('[data-suivi-add]')?.addEventListener('click',()=>openSuiviDialog('essai',e,box,s));
  bindSuiviRemove(slot,e,box);
}
async function renderFicheMedical(e,box){
  const slot=box.querySelector('#fiche-medical');
  if(!slot)return;
  let data;
  try{data=await suiviJson('/api/adp/visites/historique?empId='+encodeURIComponent(e.id));}
  catch(err){if(slot.isConnected)slot.innerHTML=`<p class="form-error">${escape(err.message)}</p>`;return;}
  if(SELECTED_ID!==e.id||!slot.isConnected)return;
  const row=data.summary||{};
  const [label,tone]=VISIT_STATUS[row.status]||['À renseigner','info'];
  const delay=row.days==null?'':row.days<0?` · ${Math.abs(row.days)} j de retard`:row.days===0?' · aujourd’hui':` · dans ${row.days} j`;
  const fv=(name,html)=>`<div><dt>${escape(name)}</dt><dd>${html}</dd></div>`;
  const items=data.history.map(v=>({id:v.id,date:v.date,title:v.label||VISIT_LABELS[v.type]||v.type,
    detail:[v.nextDate?`Prochaine échéance le ${fmt(v.nextDate)}`:'',v.commentaire||'',v.source==='référentiel'?'Reprise du référentiel importé':''].filter(Boolean).join(' · '),by:v.createdBy,at:v.createdAt,removable:Boolean(v.id)}));
  slot.innerHTML=`<section class="fiche-block suivi-block" aria-labelledby="suivi-medical-title">
    <div class="suivi-head"><h4 id="suivi-medical-title">${icon('shieldCheck')}Suivi médical</h4><span class="med-status ${tone}">${escape(row.status==='missing'&&!row.date?'Aucune visite':label)}</span></div>
    <dl class="fiche-fields cols-2">${fv('Dernière visite',row.date?`${escape(fmt(row.date))} · ${escape(VISIT_LABELS[row.type]||row.type||'')}`:suiviDate(null))}${fv('Prochaine échéance',row.nextDate?`${escape(fmt(row.nextDate))}${escape(delay)}`:suiviDate(null))}</dl>
    <p class="field-help">Aucune information médicale : seulement le type de visite, les dates et un commentaire d’organisation. Les attestations se rangent dans Documents → Justificatifs médicaux (RH uniquement).</p>
    <div class="suivi-actions"><button type="button" class="button-primary" data-suivi-add="medical">${icon('plus')}<span class="button-label">Ajouter une visite</span></button></div>
    <h5 class="suivi-subtitle">Historique des visites</h5>
    ${suiviHistory(items,'Aucune visite enregistrée.','medical')}
  </section>`;
  slot.querySelector('[data-suivi-add]').addEventListener('click',()=>openSuiviDialog('medical',e,box));
  bindSuiviRemove(slot,e,box);
}
function bindSuiviRemove(slot,e,box){
  slot.querySelectorAll('[data-suivi-remove]').forEach(button=>button.addEventListener('click',async()=>{
    if(!confirm('Supprimer cette saisie ? À réserver aux erreurs de saisie.'))return;
    button.disabled=true;
    const medical=button.dataset.suiviRemove==='medical';
    try{
      await suiviJson(medical?'/api/adp/visites/supprimer':'/api/adp/essai/supprimer',{id:button.dataset.id});
      message('Saisie supprimée.');
      medical?renderFicheMedical(e,box):renderFicheEssai(e,box);
    }catch(err){message(err.message);button.disabled=false;}
  }));
}
function openSuiviDialog(kind,e,box,trial){
  const medical=kind==='medical';
  const open=!medical&&trial.applies&&!['confirmee','rompue'].includes(trial.status);
  const trialKinds=medical?[]:open?['debut',...(trial.renewals<1&&trial.end?['renouvellement']:[]),'confirmation','rupture','note']:['note'];
  const trialNames={debut:'Période d’essai prévue (début et fin)',renouvellement:'Renouvellement',confirmation:'Confirmation à l’issue de l’essai',rupture:'Rupture pendant l’essai',note:'Note'};
  const dialog=document.createElement('dialog');
  dialog.className='fiche-edit-dialog suivi-dialog';
  dialog.setAttribute('aria-labelledby','suivi-dialog-title');
  dialog.innerHTML=`<form method="dialog" class="fiche-edit-form">
    <h2 id="suivi-dialog-title">${medical?'Nouvelle visite médicale':'Période d’essai'} · ${escape(e.prenom)} ${escape(e.nom)}</h2>
    <p class="muted small">${medical?'La visite s’ajoute à l’historique : les visites précédentes sont conservées.':'Chaque saisie s’ajoute à l’historique, avec son auteur et sa date.'}</p>
    <div class="fiche-edit-grid">
      ${medical?`<label>Type de visite<select name="type" required><option value="">Choisir un type</option>${Object.entries(VISIT_LABELS).map(([key,name])=>`<option value="${escape(key)}">${escape(name)}</option>`).join('')}</select></label>
        <label>Date de la visite<input name="date" type="date" max="${TODAY}" required></label>
        <label data-suivi-next>Prochaine échéance (facultative)<input name="nextDate" type="date"></label>
        <p class="field-help" data-suivi-periodic hidden>Visite périodique : la prochaine échéance est calculée automatiquement (5 ans).</p>`
      :`<label>Événement<select name="kind" required>${trialKinds.map(key=>`<option value="${key}">${escape(trialNames[key])}</option>`).join('')}</select></label>
        <label><span data-suivi-date-label>Date</span><input name="date" type="date" required></label>
        <label data-suivi-end>Fin<input name="dateFin" type="date"></label>
        <p class="field-help is-wide" data-suivi-hint></p>`}
      <label class="is-wide">Commentaire (facultatif)<textarea name="commentaire" maxlength="300" rows="2" placeholder="${medical?'Organisation uniquement : service de santé, convocation… Aucune information médicale.':'Contexte de la décision, accord du salarié…'}"></textarea></label>
    </div>
    <p class="form-error" role="alert" hidden></p>
    <div class="fiche-edit-actions"><button type="button" class="secondary" data-suivi-cancel>Annuler</button><button type="submit" class="primary">Enregistrer</button></div>
  </form>`;
  const form=dialog.querySelector('form');
  const field=name=>form.elements.namedItem(name);
  const sync=()=>{
    if(medical){
      const periodic=field('type').value==='périodique';
      dialog.querySelector('[data-suivi-next]').hidden=periodic;
      dialog.querySelector('[data-suivi-periodic]').hidden=!periodic;
      field('nextDate').min=field('date').value||'';
      return;
    }
    const chosen=field('kind').value;
    const needsEnd=['debut','renouvellement'].includes(chosen);
    dialog.querySelector('[data-suivi-end]').hidden=!needsEnd;
    field('dateFin').required=needsEnd;
    dialog.querySelector('[data-suivi-end]').firstChild.textContent=chosen==='debut'?'Fin prévue':'Nouvelle date de fin';
    dialog.querySelector('[data-suivi-date-label]').textContent=chosen==='debut'?'Début':chosen==='rupture'?'Date de fin du contrat':'Date';
    dialog.querySelector('[data-suivi-hint]').textContent=TRIAL_HINTS[chosen]||'';
    field('date').max=chosen==='confirmation'?TODAY:'';
    if(chosen==='debut'&&!field('date').value)field('date').value=trial.start||e.date_embauche||'';
    if(chosen==='debut'&&!field('dateFin').value&&trial.initialEnd)field('dateFin').value=trial.initialEnd;
    if(chosen!=='debut'&&!field('date').value)field('date').value=TODAY;
  };
  form.addEventListener('change',sync);
  sync();
  dialog.querySelector('[data-suivi-cancel]').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>dialog.remove());
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const error=form.querySelector('.form-error');error.hidden=true;
    const values=Object.fromEntries(new FormData(form));
    const submit=form.querySelector('[type="submit"]');submit.disabled=true;
    try{
      if(medical){
        await suiviJson('/api/adp/visites',{empId:e.id,type:values.type,date:values.date,nextDate:values.type==='périodique'?null:values.nextDate||null,commentaire:values.commentaire});
      }else{
        await suiviJson('/api/adp/essai',{empId:e.id,kind:values.kind,date:values.date,dateFin:values.dateFin||'',commentaire:values.commentaire});
        // La fiche a été mise à jour par le serveur : on garde la même valeur à l'écran (bandeaux, alertes).
        const saved=values.kind==='confirmation'?{date_confirmation_essai:values.date}:values.kind==='renouvellement'?{date_fin_essai_renouvelee:values.dateFin}:values.kind==='rupture'?{date_sortie:values.date,motif_sortie:'Fin de période d’essai'}:null;
        if(saved)for(const list of [DATA.collaborateurs,DIRECTORY_SCOPE])for(const person of list)if(person.id===e.id)Object.assign(person,saved);
        if(saved)Object.assign(e,saved);
      }
      dialog.close();
      message(medical?'Visite ajoutée à l’historique.':values.kind==='rupture'?'Rupture enregistrée : fiche mise à jour et démarches de sortie ouvertes.':'Période d’essai mise à jour.');
      medical?renderFicheMedical(e,box):renderFicheEssai(e,box);
      loadFicheOnboarding(e);
    }catch(err){error.textContent=err instanceof TypeError?'Serveur injoignable : vérifiez qu’il est bien lancé.':err.message;error.hidden=false;submit.disabled=false;}
  });
  document.body.append(dialog);dialog.showModal();
  form.querySelector('select')?.focus();
}
let activeSkill='';
function exactSkill(q){
  const needle=normalizeText(q).trim();
  if(needle.length<2)return '';
  for(const e of DIRECTORY_SCOPE)for(const skill of entrySkills(e))if(normalizeText(skill)===needle)return skill;
  return '';
}
// Bouton « Écrire à propos de … » : e-mail prérempli vers un référent de la compétence cherchée.
function referentAction(person){
  if(!activeSkill||!person?.email||person.id===DATA.connectedUserId)return '';
  if(!entrySkills(person).some(skill=>normalizeText(skill)===normalizeText(activeSkill)))return '';
  const subject=encodeURIComponent(`Question sur ${activeSkill}`);
  const body=encodeURIComponent(`Bonjour ${person.prenom||''},\n\nJ’ai trouvé votre nom dans l’annuaire Synapse 360 pour la compétence « ${activeSkill} ». Auriez-vous un moment pour m’aider sur `);
  return `<a class="button-secondary referent-action" href="mailto:${escape(person.email)}?subject=${subject}&amp;body=${body}">${icon('mail')}<span class="button-label">Écrire à propos de « ${escape(activeSkill)} »</span></a>`;
}
// F8 : « Ajouter à mes contacts » télécharge une carte de contact (.vcf) avec les seules données de l’annuaire.
function contactCardButton(person){
  if(!person?.id||person.id===DATA.connectedUserId||currentView!=='collaborateurs'||ownFile)return '';
  return `<button type="button" class="button-tertiary contact-card-action" data-vcard="${escape(person.id)}">${icon('download')}<span class="button-label">Ajouter à mes contacts</span></button>`;
}
function downloadContactCard(id){
  const person=DIRECTORY_SCOPE.find(e=>e.id===id)||DATA.collaborateurs.find(e=>e.id===id);
  if(!person)return;
  const clean=value=>String(value||'').replace(/[\\;,]/g,match=>`\\${match}`).replace(/\r?\n/g,' ');
  const service=DATA.services?.[person.code_service]||person.code_service||'';
  const lines=['BEGIN:VCARD','VERSION:3.0',`N:${clean(person.nom)};${clean(person.prenom)};;;`,`FN:${clean(`${person.prenom||''} ${person.nom||''}`.trim())}`,'ORG:Synapse 360'+(service?`;${clean(service)}`:''),
    person.intitule_poste?`TITLE:${clean(person.intitule_poste)}`:'',person.email?`EMAIL;TYPE=WORK:${clean(person.email)}`:'',person.telephone_professionnel?`TEL;TYPE=WORK:${clean(person.telephone_professionnel)}`:'','END:VCARD'].filter(Boolean);
  const url=URL.createObjectURL(new Blob([lines.join('\r\n')+'\r\n'],{type:'text/vcard;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download=`${person.prenom||''}_${person.nom||''}.vcf`.replace(/[^\p{L}\p{N}_.-]/gu,'_');link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const skillButtons=skills=>`<span class="skill-pills">${skills.map(x=>`<button type="button" class="skill-pill-link" data-skill="${escape(x)}" title="Voir qui d’autre maîtrise ${escape(x)}">${escape(x)}</button>`).join('')}</span>`;

// ---- 8.1 Dossier salarié et GED ----
function buildDossiers(){
  const pageSizeSelect=document.querySelector('#dossier-page-size');
  pageSizeSelect.value=String(dossierPageSize);
  pageSizeSelect.onchange=()=>{
    const size=Number(pageSizeSelect.value);
    if(![10,30,50,100].includes(size))return;
    dossierPageSize=size;resetDossierPage();
  };
  const populationFilter=document.querySelector('#dossier-population');
  populationFilter.hidden=DATA.role!=='RH_ADMIN'||ownFile||currentView!=='collaborateurs';
  populationFilter.value=DATA.population||'courants';
  populationFilter.onchange=()=>{const url=new URL(location.href);url.searchParams.set('population',populationFilter.value);location.assign(url.href);};
  const services=[...new Set(DIRECTORY_SCOPE.map(e=>e.code_service))];
  const sel=document.querySelector('#dossier-filter-service');
  sel.innerHTML='<option value="">Tous les services</option>'+services.map(s=>`<option value="${escape(s)}">${escape(DATA.services[s]||s)}</option>`).join('');
  // Direction et site (Nanterre / Paris) : filtres combinables avec le service, la recherche et les puces.
  const fillFilter=(id,label,pairs)=>{const filter=document.getElementById(id);if(!filter)return;filter.replaceChildren(new Option(label,''));pairs.forEach(([value,text])=>filter.add(new Option(text,value)));filter.addEventListener('change',resetDossierPage);};
  fillFilter('dossier-filter-direction','Toutes les directions',[...new Set(DIRECTORY_SCOPE.map(e=>e.code_direction).filter(Boolean))].map(code=>[code,DATA.directions?.[code]||code]).sort((a,b)=>a[1].localeCompare(b[1],'fr')));
  fillFilter('dossier-filter-site','Tous les sites',[...new Map(DIRECTORY_SCOPE.filter(e=>e.code_etablissement).map(e=>[e.code_etablissement,siteLabel(e)])).entries()].sort((a,b)=>a[1].localeCompare(b[1],'fr')));
  const employee = new URLSearchParams(location.search).get('employee');
  const index = DIRECTORY_SCOPE.findIndex(person => person.id === employee);
  if (index >= 0) {
    SELECTED_ID = employee;
    dossierPage = Math.floor(index / dossierPageSize);
  }
  buildQuickFilters();
  renderDossiers();
  loadPresence();
  if (index >= 0) renderDetail();
  // Repère de la vue Annuaire pour sa mise en page (la même liste sert aussi à l'Administration du personnel).
  document.querySelector('#tab-dossiers')?.classList.toggle('is-directory', currentView === 'collaborateurs' && !ownFile);
  if (currentView === 'collaborateurs' && !ownFile) mountDirectoryHome();
  for (const [id, key, label] of [['dossier-filter-contract','type_contrat','Tous les contrats'], ['dossier-filter-role','role','Tous les profils']]) {
    const filter = document.getElementById(id);
    filter.replaceChildren(new Option(label, ''));
    for (const value of [...new Set(DIRECTORY_SCOPE.map(emp => emp[key]).filter(Boolean))].sort()) {
      filter.add(new Option(value, value));
    }
    filter.addEventListener('change', resetDossierPage);
  }
  if(DATA.role!=='RH_ADMIN'){
    document.querySelector('#dossier-filter-contract').hidden=true;
    document.querySelector('#dossier-filter-role').hidden=true;
  }
  sel.addEventListener('change', resetDossierPage);
  document.querySelector('#dossier-prev').onclick = () => { dossierPage--; renderDossiers(); };
  document.querySelector('#dossier-next').onclick = () => { dossierPage++; renderDossiers(); };
  if (ownFile) {
    for (const id of ['dossier-search','dossier-filter-direction','dossier-filter-service','dossier-filter-site','dossier-filter-contract','dossier-filter-role']) document.getElementById(id).hidden = true;
  }
}
function resetDossierPage(){dossierPage=0;renderDossiers();}
// État vide de l'annuaire : dire ce qui restreint la liste (puce, filtres) et tout effacer en un clic.
const DIRECTORY_CRITERIA=['#dossier-filter-direction','#dossier-filter-service','#dossier-filter-site','#dossier-filter-contract','#dossier-filter-role'];
function directoryEmptyRow(){
  const chip=activeQuickFilterLabel();
  const filters=DIRECTORY_CRITERIA.filter(selector=>document.querySelector(selector)?.value).length;
  const scope=[chip?`la sélection « ${chip} »`:'',filters?`${filters} filtre${filters>1?'s':''}`:''].filter(Boolean).join(' et ');
  return `<tr><td colspan="4" class="directory-empty"><strong>Aucun collaborateur ne correspond</strong><span>${scope?`Recherche limitée par ${escape(scope)}.`:'Vérifiez l’orthographe de la recherche.'}</span><button type="button" class="button-secondary" id="directory-clear-search">${scope?'Tout afficher':'Effacer la recherche'}</button></td></tr>`;
}
function clearDirectoryCriteria(){
  const search=document.querySelector('#dossier-search');search.value='';
  for(const selector of DIRECTORY_CRITERIA){const select=document.querySelector(selector);if(select&&select.value){select.value='';select.dispatchEvent(new Event('change',{bubbles:true}));}}
  clearQuickFilter();
  search.dispatchEvent(new Event('input',{bubbles:true}));search.focus();
}
// ---- Annuaire : widgets masquables sous les résultats (lot 2) ----
function applyQuickFilter(id){
  quickFilter=id;buildQuickFilters();resetDossierPage();
  document.querySelector('#directory-quick')?.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
}
let DIRECTORY_WIDGETS=null; // { openWelcome, isWelcomed } une fois les widgets chargés
document.addEventListener('synapse-welcome-sent',()=>{if(document.querySelector('#dossier-detail .profile-header'))renderDetail();});
// Annuaire : plus de bloc de raccourcis sous la liste ; le module ne sert qu'au message de bienvenue de la fiche.
let directoryHomeMounted=false;
function mountDirectoryHome(){
  if(directoryHomeMounted)return;
  directoryHomeMounted=true;
  const host=document.createElement('div');
  // Résultats raccourcis : la pagination reste visible sous la liste qui défile (comme dans l'ADP).
  const list=document.querySelector('#tab-dossiers .core-list');
  const footer=list?.querySelector('.directory-pagination-footer');
  if(footer&&footer.parentElement!==list)list.append(footer);
  import('./directory-widgets.js')
    .then(({mountDirectoryWidgets})=>mountDirectoryWidgets(host,{tiles:false,data:DATA,scope:DIRECTORY_SCOPE,teamIds:directoryTeamIds(),openProfile:id=>openDossier(id,'profil'),showNewcomers:()=>applyQuickFilter('new')}))
    .then(widgets=>{DIRECTORY_WIDGETS=widgets||null;if(document.querySelector('#dossier-detail .profile-header'))renderDetail();})
    .catch(error=>console.error('Message de bienvenue indisponible :',error));
}
// ---- Annuaire : filtres rapides (A2) et recherche par compétence (A1) ----
let quickFilter='';
function activeQuickFilterLabel(){
  const button=document.querySelector('#directory-quick [data-quick-filter][aria-pressed="true"]');
  return button?.firstChild?.textContent.trim()||'';
}
function clearQuickFilter(){
  if(!quickFilter)return;
  quickFilter='';buildQuickFilters();
}
const normalizeText=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('fr-FR');
function directoryTeamIds(){
  const me=DATA.collaborateurs.find(c=>c.id===DATA.connectedUserId);if(!me)return new Set();
  const people=DATA.organigramme||[];
  const reports=people.filter(p=>p.id_manager===me.id&&p.id!==me.id).map(p=>p.id);
  if(reports.length)return new Set(reports);
  const managerId=me.id_manager||people.find(p=>p.id===me.id)?.id_manager;
  return new Set(managerId?people.filter(p=>p.id_manager===managerId&&p.id!==me.id).map(p=>p.id):[]);
}
// A3 : vue « Cartes » (trombinoscope) mémorisée sur l’appareil.
function directoryCards(){try{return localStorage.getItem('synapse-annuaire-vue')==='cards';}catch{return false;}}
function quickFilterMatch(e){
  if(!quickFilter)return true;
  const me=DATA.collaborateurs.find(c=>c.id===DATA.connectedUserId);
  if(quickFilter==='team')return directoryTeamIds().has(e.id);
  if(quickFilter==='new')return e.nouvel_arrivant===true;
  if(quickFilter==='service')return Boolean(me)&&e.code_service===me.code_service&&e.id!==me.id;
  return true;
}
function buildQuickFilters(){
  const box=document.querySelector('#directory-quick');
  if(!box)return;
  const enabled=currentView==='collaborateurs'&&!ownFile;
  box.hidden=!enabled;if(!enabled){document.querySelector('.core-list')?.classList.remove('is-cards');return;}
  const me=DATA.collaborateurs.find(c=>c.id===DATA.connectedUserId);
  const team=directoryTeamIds();
  const reportsToMe=(DATA.organigramme||[]).some(p=>p.id_manager===me?.id&&p.id!==me?.id);
  const options=[
    ['team',reportsToMe?'Mon équipe':'Mes collègues d’équipe',DIRECTORY_SCOPE.filter(e=>team.has(e.id)).length],
    ['new','Nouveaux arrivants',DIRECTORY_SCOPE.filter(e=>e.nouvel_arrivant===true).length],
    ['service','Mon service',DIRECTORY_SCOPE.filter(e=>me&&e.code_service===me.code_service&&e.id!==me.id).length],
  ].filter(([, , count])=>count>0);
  const cards=directoryCards();
  document.querySelector('.core-list')?.classList.toggle('is-cards',cards);
  const toggle=`<span class="directory-view-toggle" role="group" aria-label="Affichage"><button type="button" data-directory-view="list" aria-pressed="${!cards}">${icon('list')}<span>Liste</span></button><button type="button" data-directory-view="cards" aria-pressed="${cards}">${icon('grid')}<span>Cartes</span></button></span>`;
  box.innerHTML=toggle+options.map(([id,label,count])=>`<button type="button" class="chip" data-quick-filter="${id}" aria-pressed="${quickFilter===id}" ${id==='new'?'title="Arrivés depuis moins de 3 mois"':''}>${escape(label)}<span class="chip-count">${count}</span></button>`).join('');
  box.querySelectorAll('[data-directory-view]').forEach(button=>button.addEventListener('click',()=>{
    const cardsOn=button.dataset.directoryView==='cards';
    try{localStorage.setItem('synapse-annuaire-vue',cardsOn?'cards':'list');}catch{}
    document.querySelector('.core-list')?.classList.toggle('is-cards',cardsOn);
    box.querySelectorAll('[data-directory-view]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  }));
  box.querySelectorAll('[data-quick-filter]').forEach(button=>button.addEventListener('click',()=>{
    quickFilter=quickFilter===button.dataset.quickFilter?'':button.dataset.quickFilter;
    box.querySelectorAll('[data-quick-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.quickFilter===quickFilter)));
    resetDossierPage();
  }));
}
function searchSkill(skill){
  const search=document.querySelector('#dossier-search');if(!search)return;
  clearQuickFilter();
  for(const selector of ['#dossier-filter-direction','#dossier-filter-service','#dossier-filter-site','#dossier-filter-contract','#dossier-filter-role']){const el=document.querySelector(selector);if(el)el.value='';}
  search.value=skill;resetDossierPage();
  search.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'nearest'});search.focus();
}
function completenessCell(c){
  if(!c)return '<td class="col-email">—</td>';
  const tone=c.percent===100?'is-ok':c.percent>=60?'is-mid':'is-low';
  const title=c.missing.length?`Manquant : ${c.missing.join(', ')}`:'Toutes les pièces obligatoires sont présentes';
  return `<td class="col-email col-dossier"><span class="dossier-meter ${tone}" title="${escape(title)}"><span class="dossier-meter-bar"><span style="width:${c.percent}%"></span></span><strong>${c.percent}\u202F%</strong></span><small>${c.missing.length?`${c.missing.length} pièce${c.missing.length>1?'s':''} manquante${c.missing.length>1?'s':''}`:'Complet'} · ${c.documents} doc.</small></td>`;
}
// Tri de l'annuaire : clic sur un en-tête de colonne (par défaut : ordre alphabétique des noms).
let directorySort={key:'nom',dir:1};
function directoryManagerName(e){
  const hierarchy=new Map((DATA.organigramme||[]).map(person=>[person.id,person]));
  const names=new Map([...(DATA.annuaire||[]),...(DATA.organigramme||[]),...DATA.collaborateurs].map(person=>[person.id,person]));
  const managerId=e.id_manager||hierarchy.get(e.id)?.id_manager;
  const manager=managerId!==e.id?names.get(managerId):null;
  return manager?[manager.prenom,manager.nom].filter(Boolean).join(' '):e.managerName||'';
}
const DIRECTORY_SORT_VALUES={
  nom:e=>`${e.nom||''} ${e.prenom||''}`,
  poste:e=>e.intitule_poste||'',
  email:e=>e.email||'',
  service:e=>DATA.services?.[e.code_service]||e.code_service||'',
  manager:e=>directoryManagerName(e)
};
function sortDirectory(){
  const value=DIRECTORY_SORT_VALUES[directorySort.key];
  const name=DIRECTORY_SORT_VALUES.nom;
  const compare=(a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'});
  // Valeurs vides toujours en fin de liste ; à égalité, ordre alphabétique des noms.
  DIRECTORY_SCOPE.sort((a,b)=>{
    const va=value(a),vb=value(b);
    if(!va!==!vb)return va?-1:1;
    return directorySort.dir*compare(va,vb)||compare(name(a),name(b));
  });
  document.querySelectorAll('[data-directory-sort]').forEach(button=>{
    const active=button.dataset.directorySort===directorySort.key;
    button.closest('th').setAttribute('aria-sort',active?(directorySort.dir===1?'ascending':'descending'):'none');
    button.dataset.state=active?(directorySort.dir===1?'asc':'desc'):'';
  });
}
document.querySelectorAll('[data-directory-sort]').forEach(button=>button.addEventListener('click',()=>{
  const key=button.dataset.directorySort;
  directorySort=directorySort.key===key?{key,dir:-directorySort.dir}:{key,dir:1};
  sortDirectory();dossierPage=0;renderDossiers();
}));
function renderDossiers(){
  const q=(document.querySelector('#dossier-search').value||'').toLowerCase();
  const svc=document.querySelector('#dossier-filter-service').value;
  const direction=document.querySelector('#dossier-filter-direction')?.value||'';
  const site=document.querySelector('#dossier-filter-site')?.value||'';
  const contract=document.querySelector('#dossier-filter-contract').value;
  const role=document.querySelector('#dossier-filter-role').value;
  const filtered=DIRECTORY_SCOPE.filter(e=>directoryMatches(e,{q,service:svc,direction,site,contract,role},{services:DATA.services||{},directions:DATA.directions||{},extra:[e.managerName,...entrySkills(e)]})&&quickFilterMatch(e));
  directoryFilterDrawer?.refresh();
  // F7 : quand la recherche correspond exactement à une compétence, on annonce les référents.
  activeSkill=currentView==='collaborateurs'&&!ownFile?exactSkill(q):'';
  const summary=document.querySelector('#directory-skill-summary');
  if(summary){
    summary.hidden=!activeSkill;
    summary.innerHTML=activeSkill?`${icon('users')}<span><strong>${filtered.length} ${filtered.length>1?'personnes maîtrisent':'personne maîtrise'} « ${escape(activeSkill)} »</strong>${filtered.length?' · ouvrez une fiche pour voir ses coordonnées':''}</span>`:'';
  }
  const totalPages=Math.max(1,Math.ceil(filtered.length/dossierPageSize));
  dossierPage=Math.min(Math.max(dossierPage,0),totalPages-1);
  const rows=filtered.slice(dossierPage*dossierPageSize,(dossierPage+1)*dossierPageSize);
  const previousId=SELECTED_ID;
  if(!rows.some(emp=>emp.id===SELECTED_ID)) SELECTED_ID=rows[0]?.id||null;
  document.querySelector('#dossier-pagination').hidden=totalPages===1;
  document.querySelector('#dossier-page').textContent=`${dossierPage+1} / ${totalPages}`;
  document.querySelector('#dossier-page').setAttribute('aria-label',`Page ${dossierPage+1} sur ${totalPages}`);
  document.querySelector('#dossier-prev').disabled=dossierPage===0;
  document.querySelector('#dossier-next').disabled=dossierPage===totalPages-1;
  const hierarchy=new Map((DATA.organigramme||[]).map(person=>[person.id,person]));
  const names=new Map([...(DATA.annuaire||[]),...(DATA.organigramme||[]),...DATA.collaborateurs].map(person=>[person.id,person]));
  document.querySelector('#dossier-rows').innerHTML=rows.length?rows.map(e=>{
    const managerId=e.id_manager||hierarchy.get(e.id)?.id_manager;
    const manager=managerId!==e.id?names.get(managerId):null;
    const managerName=manager?[manager.prenom,manager.nom].filter(Boolean).join(' '):e.managerName||'—';
    const initials=`${escape((e.prenom||'')[0]||'')}${escape((e.nom||'')[0]||'')}`;
    return `<tr data-id="${escape(e.id)}" class="${SELECTED_ID===e.id?'sel':''}" tabindex="0" aria-selected="${SELECTED_ID===e.id}"><td><span class="person-row"><span class="person-avatar has-art" aria-hidden="true">${avatarOf(e.id,40)}</span><span class="person-row-text"><strong>${presenceDot(e)}${escape(e.prenom)} ${escape(e.nom)}</strong><small>${escape(e.intitule_poste||'')}</small>${skillHits(e,q)}</span></span></td>${COMPLETENESS&&currentView==='adp'?completenessCell(COMPLETENESS[e.id]):`<td class="col-email">${e.email?`<a href="mailto:${escape(e.email)}">${escape(e.email)}</a>`:'—'}</td>`}<td>${escape(DATA.services[e.code_service]||e.code_service)}</td><td class="col-manager">${escape(managerName)}</td></tr>`;
  }).join(''):directoryEmptyRow();
  document.querySelector('#directory-clear-search')?.addEventListener('click',clearDirectoryCriteria);
  document.querySelectorAll('#dossier-rows tr[data-id]').forEach(r=>{
    const choose=()=>{SELECTED_ID=r.dataset.id;if(adpWorkspaceEnabled())document.querySelector('#dossier-detail').dataset.section='documents';else delete document.querySelector('#dossier-detail').dataset.section;renderDossiers();renderDetail();document.querySelector(`#dossier-rows tr[data-id="${CSS.escape(r.dataset.id)}"]`)?.focus();};
    r.addEventListener('click',event=>{if(!event.target.closest('a'))choose();});
    r.addEventListener('keydown',event=>{
      if(event.key==='Enter'||event.key===' '){event.preventDefault();choose();}
      else if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();const next=event.key==='ArrowDown'?r.nextElementSibling:r.previousElementSibling;if(next?.dataset.id){SELECTED_ID=next.dataset.id;if(adpWorkspaceEnabled())document.querySelector('#dossier-detail').dataset.section='documents';else delete document.querySelector('#dossier-detail').dataset.section;renderDossiers();renderDetail();document.querySelector(`#dossier-rows tr[data-id="${CSS.escape(next.dataset.id)}"]`)?.focus();}}
    });
  });
  if(previousId!==SELECTED_ID) renderDetail();
}
// Les fiches s’ouvrent sur l’onglet Identité (sauf rubrique demandée, ex. « Corriger »).
function openDossier(id, sectionOrExpanded='identity'){
  document.querySelector('.adp-drawer[open]')?.closeModal?.();
  const section=typeof sectionOrExpanded==='string'?sectionOrExpanded:'identity';
  detailExpandedId=sectionOrExpanded===true?id:null;
  const index=DIRECTORY_SCOPE.findIndex(emp=>emp.id===id);
  if(index<0) return;
  for(const selector of ['#dossier-search','#dossier-filter-direction','#dossier-filter-service','#dossier-filter-site','#dossier-filter-contract','#dossier-filter-role']){
    document.querySelector(selector).value='';
  }
  // Le filtre rapide reste actif si la personne en fait partie (ex. un collègue de « Mon équipe »).
  if(quickFilter&&!quickFilterMatch(DIRECTORY_SCOPE[index]))clearQuickFilter();
  const visibleList=quickFilter?DIRECTORY_SCOPE.filter(quickFilterMatch):DIRECTORY_SCOPE;
  dossierPage=Math.max(0,Math.floor(visibleList.findIndex(emp=>emp.id===id)/dossierPageSize));
  SELECTED_ID=id;
  document.querySelector('#dossier-detail').dataset.section=section;
  document.querySelector('[data-tab="dossiers"]').click();
  renderDossiers();
  renderDetail();
}
// Référentiel CSV : libellés accentués et en casse de phrase (les valeurs restent brutes).
const REFERENTIEL_LABELS={'Id collaborateur':'ID collaborateur','Prenom':'Prénom','Date naissance':'Date de naissance','Email':'E-mail','Telephone professionnel':'Téléphone professionnel','Profil acces':'Profil d’accès','Libelle direction':'Libellé direction','Libelle service':'Libellé service','Intitule poste':'Intitulé du poste','Id manager':'ID manager','Code etablissement':'Code établissement','Libelle etablissement':'Libellé établissement','Type contrat':'Type de contrat','Date embauche':'Date d’embauche','Date fin contrat':'Date de fin de contrat','Date sortie':'Date de sortie','Motif sortie':'Motif de sortie','Niveau classification':'Niveau de classification','Categorie professionnelle':'Catégorie professionnelle','Niveau grille interne':'Niveau de grille interne','Regime temps travail':'Régime de temps de travail','Taux temps travail':'Taux de temps de travail','Eligible rtt':'Éligible RTT','Solde cp':'Solde CP','Solde rtt':'Solde RTT','Competences cles':'Compétences clés','Email personnel':'E-mail personnel','Telephone personnel':'Téléphone personnel','Categorie personnel':'Catégorie de personnel'};
const referentielLabel=label=>REFERENTIEL_LABELS[label]||label;
const REFERENTIEL_ICONS={'Identité et formation':'user','Organisation':'hierarchy','Contrat':'document','Classification et rémunération':'shield','Temps de travail et soldes':'clock','Coordonnées':'mail'};

// =====================================================================
// Annuaire (maquette validée par Élodie le 22/11) : fiche « profil » pour trouver et situer quelqu’un,
// identique pour tous les rôles, avec un onglet Suivi pour le manager direct et le RH.
// Le dossier administratif (contrat, documents, modification de la fiche) reste dans
// Administration du personnel, avec sa fiche habituelle.
// =====================================================================
const DIRECTORY_TABS=[['profil','Profil','user'],['equipe','Équipe','hierarchy']];
function personById(id){return DIRECTORY_SCOPE.find(p=>p.id===id)||(DATA.organigramme||[]).find(p=>p.id===id)||DATA.collaborateurs.find(p=>p.id===id)||null;}
function managerIdOf(id){return (DATA.organigramme||[]).find(p=>p.id===id)?.id_manager||DATA.collaborateurs.find(p=>p.id===id)?.id_manager||null;}
function hierarchyChain(id){
  const chain=[],seen=new Set();let current=personById(id);
  while(current&&!seen.has(current.id)&&chain.length<8){chain.unshift(current);seen.add(current.id);const up=managerIdOf(current.id);current=up&&up!==current.id?personById(up):null;}
  return chain;
}
// Dossier administratif : RH (toutes les fiches de son périmètre) ou manager direct, jamais sa propre fiche.
function canOpenAdminDossier(id){
  if(!['RH_ADMIN','MANAGER'].includes(DATA.role)||id===DATA.connectedUserId||!DATA.collaborateurs.some(p=>p.id===id))return false;
  return DATA.role==='RH_ADMIN'||managerIdOf(id)===DATA.connectedUserId;
}
function adminDossierHref(id,section='documents'){return `core-rh.html?${new URLSearchParams({view:'adp',employee:id,section})}#dossiers`;}
const peopleChip=(p,note='')=>{
  const inDirectory=DIRECTORY_SCOPE.some(x=>x.id===p.id);
  const inner=`<span class="person-avatar has-art" aria-hidden="true">${avatarOf(p.id,36)}</span><span class="people-chip-text"><strong>${presenceDot(p)}${escape(p.prenom||'')} ${escape(p.nom||'')}</strong><small>${escape(note||p.intitule_poste||'')}</small></span>`;
  return inDirectory?`<button type="button" class="people-chip" data-open-profile="${escape(p.id)}" title="Ouvrir la fiche de ${escape(p.prenom||'')} ${escape(p.nom||'')}">${inner}</button>`:`<span class="people-chip">${inner}</span>`;
};
// Changement de photo retiré de la fiche : l'identité visuelle passe par le studio avatar (décision du 30/11).

function renderDirectoryProfile(box,id){
  const person=DIRECTORY_SCOPE.find(p=>p.id===id);
  if(!person){box.innerHTML='<p class="muted">Collaborateur introuvable.</p>';return;}
  const detail=DATA.collaborateurs.find(p=>p.id===id)||{};
  const self=id===DATA.connectedUserId;
  const follow=canOpenAdminDossier(id);
  // Administrateur RH : mêmes actions que le dossier de l'Administration du personnel (lien de connexion, historique, modification).
  const hrRecord=DATA.role==='RH_ADMIN'?DATA.collaborateurs.find(p=>p.id===id):null;
  const hrCanEdit=Boolean(hrRecord)&&(!DATA.demo||sandboxWritable());
  const hrActions=hrRecord?`<div class="fiche-corner-actions">
        <button type="button" class="fiche-history-button" id="fiche-access-btn" title="Envoyer un lien de connexion à la personne">${icon('key')}<span>Lien de connexion</span></button>
        <button type="button" class="fiche-history-button" id="fiche-history-btn" title="Historique de la fiche : modifications tracées, annulation possible">${icon('history')}<span>Historique</span></button>
        ${hrCanEdit?`<button type="button" class="fiche-edit-button" id="fiche-edit-btn" title="Modifier la fiche (tracé au journal)">${icon('edit')}<span>Modifier la fiche</span></button>`:''}
      </div>`:'';
  // Onglet Intégration : nouvel arrivant, visible de son manager direct et du RH (jamais d'objectifs ici).
  const integration=Boolean(person.nouvel_arrivant&&follow&&!self);
  const tabs=integration?[...DIRECTORY_TABS,['integration','Intégration','sparkle']]:DIRECTORY_TABS;
  const legacy={identity:'profil',contract:'equipe',suivi:integration?'integration':'profil'};
  const requested=legacy[box.dataset.section]||box.dataset.section;
  const selected=tabs.some(([key])=>key===requested)?requested:'profil';
  box.dataset.section=selected;
  const service=DATA.services?.[person.code_service]||person.code_service||'';
  const direction=person.code_direction?directionName(person.code_direction):'';
  const managerId=managerIdOf(id);
  const manager=managerId&&managerId!==id?personById(managerId):null;
  const org=DATA.organigramme||[];
  const reports=org.filter(p=>p.id_manager===id&&p.id!==id).sort((a,b)=>`${a.nom}`.localeCompare(`${b.nom}`,'fr'));
  const peers=managerId?org.filter(p=>p.id_manager===managerId&&p.id!==id).sort((a,b)=>`${a.nom}`.localeCompare(`${b.nom}`,'fr')):[];
  const chain=hierarchyChain(id);
  const skills=entrySkills(person);
  const empty=text=>`<span class="value-empty">${text}</span>`;
  const fv=(label,html,cls='')=>`<div class="${cls}"><dt>${escape(label)}</dt><dd>${html}</dd></div>`;
  const tel=person.telephone_professionnel;
  const dayLabel=date=>new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR',{day:'numeric',month:'long'});
  const milestones=[
    person.nouvel_arrivant?`<li class="profile-milestone is-new">${icon('sparkle')}<span><strong>Nouvel arrivant</strong><small>${self?'Bienvenue chez Synapse : vos messages de bienvenue apparaissent dans Mon espace.':'Arrivé·e depuis moins de trois mois.'}</small>${self||!DIRECTORY_WIDGETS?'':DIRECTORY_WIDGETS.isWelcomed(id)?`<span class="status-pill is-success profile-welcome-sent">${icon('checkCircle')}Bienvenue envoyée</span>`:`<button type="button" class="button-tertiary profile-welcome" data-profile-welcome="${escape(id)}">${icon('heart')}<span>Souhaiter la bienvenue</span></button>`}</span></li>`:'',
    person.jalon_anciennete?`<li class="profile-milestone is-seniority">${icon('star')}<span><strong>${person.jalon_anciennete.annees} an${person.jalon_anciennete.annees>1?'s':''} chez Synapse le ${escape(dayLabel(person.jalon_anciennete.date))}</strong><small>Anniversaire d’ancienneté à venir.</small></span></li>`:'',
    person.anniversaire?`<li class="profile-milestone is-birthday">${icon('heart')}<span><strong>Anniversaire le ${escape(dayLabel(person.anniversaire))}</strong><small>Cette semaine.</small></span></li>`:''
  ].filter(Boolean);
  // Aucun bouton qui dépende d’une messagerie ou d’un téléphone : seule la carte de contact (.vcf), qui se télécharge toujours.
  const contactCard=self?'':`<div class="fiche-contact-actions"><button type="button" class="button-secondary profile-action" data-vcard="${escape(id)}">${icon('download')}<span class="button-label">Ajouter à mes contacts</span></button></div>`;
  const links=[
    `<a class="profile-link" href="core-rh.html?view=organigramme&amp;person=${encodeURIComponent(id)}">${icon('hierarchy')}<span>Voir dans l’organigramme</span></a>`,
    follow&&DATA.role==='RH_ADMIN'?`<a class="profile-link is-admin" href="${escape(adminDossierHref(id))}">${icon('folder')}<span>Ouvrir le dossier administratif</span></a>`:'',
    follow?`<a class="profile-link" href="${escape(`${DATA.role==='RH_ADMIN'?'rh-entretiens.html':'entretiens-equipe.html'}?q=${encodeURIComponent([person?.prenom,person?.nom].filter(Boolean).join(' '))}${DATA.role==='RH_ADMIN'?'#entretiens':''}`)}">${icon('clipboard')}<span>Entretiens et performance</span></a>`:'',
    self?`<a class="profile-link" href="mon-espace.html">${icon('user')}<span>Mon espace</span></a>`:''
  ].join('');
  const teamGrid=(list,limit=12)=>`<div class="people-chips">${list.slice(0,limit).map(p=>peopleChip(p)).join('')}</div>${list.length>limit?`<details class="people-more"><summary>Voir les ${list.length-limit} autres</summary><div class="people-chips">${list.slice(limit).map(p=>peopleChip(p)).join('')}</div></details>`:''}`;
  box.innerHTML=`
    <header class="fiche-header profile-header">
      <div class="fiche-band" aria-hidden="true"></div>
      <span class="fiche-kind">${icon('users')}Annuaire · profil</span>
      ${hrActions}
      <button type="button" class="detail-expand-button fiche-expand" id="detail-expand" aria-expanded="false" aria-label="Agrandir la fiche" title="Agrandir la fiche">${icon('expand')}</button>
      <div class="fiche-identity">
        <div class="fiche-avatar-col">
          <span class="fiche-avatar">${detail.photo?`<img class="detail-photo" src="/api/core/photo?id=${encodeURIComponent(id)}" alt="" onerror="this.remove()">`:''}<span class="fiche-initials fiche-avatar-art" aria-hidden="true">${avatarOf(id,120)}</span></span>
        </div>
        <div class="fiche-title">
          <h3>${escape(person.prenom)} ${escape(person.nom)}${self?' <span class="you-pill">Vous</span>':''}</h3>
          <p>${escape(person.intitule_poste||'Poste non renseigné')}</p>
          ${presenceLine(person)}
          <p class="fiche-pills">${service?`<span class="fiche-pill is-service">${icon('users')}${escape(service)}</span>`:''}${person.nouvel_arrivant?`<span class="fiche-pill is-new">${icon('sparkle')}Nouvel arrivant</span>`:''}</p>
        </div>
      </div>
      <div class="adp-detail-nav fiche-tabs" role="group" aria-label="Rubriques de la fiche">
        ${tabs.map(([key,label,iconName])=>`<button type="button" data-detail-section="${key}" aria-pressed="${key===selected}">${icon(iconName)}${label}</button>`).join('')}
      </div>
    </header>
    <div class="fiche-body"><div class="fiche-main">
      <section data-detail-panel="profil" ${selected==='profil'?'':'hidden'}>
        <section class="fiche-block"><h4>${icon('mail')}Coordonnées professionnelles</h4>
          <dl class="fiche-fields">
            ${fv('E-mail',person.email?`<a class="fiche-link" href="mailto:${escape(person.email)}">${escape(person.email)}</a>`:empty('Non renseigné'),'is-wide')}
            ${fv('Téléphone professionnel',phoneLink(tel)||empty('Non renseigné'))}
            ${fv('Service',service?escape(service):empty('Non renseigné'))}
            ${direction?fv('Direction',escape(direction),'is-wide'):''}
          </dl>
          ${contactCard}
        </section>
        <section class="fiche-block"><h4>${icon('graduation')}Compétences clés</h4>
          ${skills.length?`${skillButtons(skills)}<p class="field-help profile-hint">Cliquez sur une compétence pour voir qui d’autre la maîtrise.</p>`:`<p class="field-help">Aucune compétence renseignée.</p>`}
        </section>
        ${(detail.niveau_formation||detail.diplome)&&(follow||DATA.role==='RH_ADMIN')?`<section class="fiche-block"><h4>${icon('briefcase')}Formation</h4><dl class="fiche-fields">${fv('Niveau d’études',detail.niveau_formation?escape(detail.niveau_formation):empty('Non renseigné'))}${fv('Diplôme',detail.diplome?escape(detail.diplome):empty('Non renseigné'))}</dl></section>`:''}
        ${milestones.length?`<section class="fiche-block"><h4>${icon('heart')}Vie d’équipe</h4><ul class="profile-milestones">${milestones.join('')}</ul></section>`:''}
      </section>
      <section data-detail-panel="equipe" ${selected==='equipe'?'':'hidden'}>
        <section class="fiche-block"><h4>${icon('hierarchy')}Ligne hiérarchique</h4>
          <ol class="profile-chain">${chain.map(p=>`<li class="${p.id===id?'is-current':''}">${p.id===id?`<span class="people-chip is-current"><span class="person-avatar has-art" aria-hidden="true">${avatarOf(p.id,36)}</span><span class="people-chip-text"><strong>${escape(p.prenom||'')} ${escape(p.nom||'')}</strong><small>${escape(p.intitule_poste||'')}</small></span><span class="you-pill">Fiche ouverte</span></span>`:peopleChip(p)}</li>`).join('')}</ol>
        </section>
        ${reports.length?`<section class="fiche-block"><h4>${icon('users')}Équipe directe <span class="fiche-count">${reports.length}</span></h4>${teamGrid(reports)}</section>`:''}
        ${peers.length?`<section class="fiche-block"><h4>${icon('users')}Collègues d’équipe <span class="fiche-count">${peers.length}</span></h4>${manager?`<p class="field-help">Rattachés comme ${escape(person.prenom||'')} à ${escape(manager.prenom||'')} ${escape(manager.nom||'')}.</p>`:''}${teamGrid(peers,8)}</section>`:''}
        ${!reports.length&&!peers.length&&!manager?'<p class="field-help">Aucun rattachement renseigné.</p>':''}
      </section>
      ${integration?`<section data-detail-panel="integration" ${selected==='integration'?'':'hidden'}>
        <div id="fiche-onboarding"><p class="field-help">Chargement du parcours d’arrivée…</p></div>
        <section class="fiche-block integration-links"><h4>${icon('folder')}Pièces et documents d’embauche</h4>
          <p class="field-help">${DATA.role==='RH_ADMIN'?'Collecte des pièces, relances et documents à générer : tout se fait depuis le dossier administratif.':'Les pièces d’embauche et les documents de votre collaborateur sont dans son dossier administratif.'}</p>
          <a class="button-secondary" href="${escape(adminDossierHref(id,'documents'))}">${icon('folder')}<span class="button-label">Ouvrir les pièces d’embauche</span></a>
        </section>
      </section>`:''}
      <nav class="profile-links" aria-label="Aller plus loin">${links}</nav>
    </div></div>`;
  box.querySelectorAll('[data-detail-section]').forEach(button=>button.onclick=()=>{
    box.dataset.section=button.dataset.detailSection;
    box.querySelectorAll('[data-detail-section]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
    box.querySelectorAll('[data-detail-panel]').forEach(panel=>{panel.hidden=panel.dataset.detailPanel!==box.dataset.section;});
  });
  box.querySelectorAll('[data-open-profile]').forEach(button=>button.addEventListener('click',()=>openDossier(button.dataset.openProfile,'profil')));
  // « Agrandir » : la fiche prend toute la largeur (option ; l’Annuaire reste en 50/50 par défaut).
  const expandButton=box.querySelector('#detail-expand');
  const setExpanded=expanded=>{
    detailExpandedId=expanded?id:null;
    document.querySelector('#tab-dossiers').classList.toggle('dossier-expanded',expanded);
    expandButton.setAttribute('aria-expanded',String(expanded));
    const label=expanded?'Réduire la fiche et revenir à la liste':'Agrandir la fiche';
    expandButton.setAttribute('aria-label',label);expandButton.title=label;expandButton.innerHTML=icon(expanded?'collapse':'expand');
  };
  expandButton.onclick=()=>setExpanded(expandButton.getAttribute('aria-expanded')!=='true');
  if(detailExpandedId===id)setExpanded(true);
  if(hrRecord){
    box.querySelector('#fiche-edit-btn')?.addEventListener('click',()=>openFicheEditor(hrRecord));
    box.querySelector('#fiche-history-btn')?.addEventListener('click',()=>openFicheHistory(hrRecord));
    box.querySelector('#fiche-access-btn')?.addEventListener('click',()=>openAccessLinkDialog(hrRecord));
  }
  if(integration)loadFicheOnboarding(person).then(()=>{const holder=box.querySelector('#fiche-onboarding');if(holder&&holder.querySelector('.field-help:only-child'))holder.innerHTML='<p class="field-help">Le parcours d’arrivée n’est pas disponible pour cette personne.</p>';});
}

function renderDetail(){
  const box=document.querySelector('#dossier-detail');
  document.querySelector('#tab-dossiers').classList.remove('dossier-expanded');
  if(detailExpandedId!==SELECTED_ID)detailExpandedId=null;
  if(!SELECTED_ID){box.innerHTML='<p class="muted">Sélectionnez un collaborateur pour afficher son dossier.</p>';return;}
  box.classList.toggle('is-profile',currentView==='collaborateurs'&&!ownFile);
  if(currentView==='collaborateurs'&&!ownFile){renderDirectoryProfile(box,SELECTED_ID);return;}
  const e=DATA.collaborateurs.find(c=>c.id===SELECTED_ID);
  if(!e || (currentView==='collaborateurs' && !ownFile && DATA.role==='COLLABORATEUR')){
    const person=DIRECTORY_SCOPE.find(person=>person.id===SELECTED_ID);
    if(!person){box.innerHTML='<p class="muted">Collaborateur introuvable.</p>';return;}
    // Fiche annuaire limitée (Manager hors équipe, Collaborateur) : mêmes informations, composants de la fiche complète.
    const team=escape(DATA.services[person.code_service]||person.code_service||'—');
    const direction=person.code_direction?escape(directionName(person.code_direction)):'';
    const empty=text=>`<span class="value-empty">${text}</span>`;
    box.innerHTML=`
    <header class="fiche-header">
      <div class="fiche-band" aria-hidden="true"></div>
      <div class="fiche-identity">
        <div class="fiche-avatar-col"><span class="fiche-avatar"><span class="fiche-initials fiche-avatar-art" aria-hidden="true">${avatarOf(person.id,120)}</span></span></div>
        <div class="fiche-title"><h3>${escape(person.prenom)} ${escape(person.nom)}</h3><p>${escape(person.intitule_poste||'—')}</p>${presenceLine(person)}</div>
      </div>
    </header>
    <div class="fiche-body"><div class="fiche-main">
      <section class="fiche-block"><h4>${icon('mail')}Contact et équipe</h4>
        <dl class="fiche-fields cols-1">
          <div><dt>E-mail</dt><dd>${person.email?`<a href="mailto:${escape(person.email)}">${escape(person.email)}</a>`:empty('E-mail non renseigné')}</dd></div>
          <div><dt>Téléphone professionnel</dt><dd>${phoneLink(person.telephone_professionnel)||empty('Téléphone non renseigné')}</dd></div>
          <div><dt>Équipe</dt><dd>${team}${direction?` · ${direction}`:''}</dd></div>
        </dl>
        <div class="fiche-contact-actions">${referentAction(person)}${contactCardButton(person)}</div>
      </section>
      ${entrySkills(person).length?`<section class="fiche-block"><h4>${icon('graduation')}Compétences clés</h4><dl class="fiche-fields cols-1"><div class="is-wide"><dt class="visually-hidden">Compétences clés</dt><dd>${skillButtons(entrySkills(person))}</dd></div></dl></section>`:''}
    </div></div>`;
    return;
  }
  const manager=e.managerName;
  const connected=DATA.collaborateurs.find(c=>c.id===DATA.connectedUserId);
  const canManage=connected.role==='RH_ADMIN' && (!DATA.demo || sandboxWritable());
  // Charger les documents GED et afficher
  loadAndRenderDetail(e,manager,connected,canManage,box);
}



// Modification d'une fiche par un administrateur RH : chaque enregistrement est tracé dans le journal des modifications (avant → après).
const FICHE_EDIT_GROUPS=[
  ['Identité',[['prenom','Prénom','text',true],['nom','Nom','text',true],['date_naissance','Date de naissance','date']]],
  ['Coordonnées professionnelles',[['email','E-mail professionnel','email',true],['telephone_professionnel','Téléphone professionnel','tel']]],
  ['Coordonnées personnelles',[['email_personnel','E-mail personnel','email'],['telephone_personnel','Téléphone personnel','tel'],['adresse_personnelle','Adresse','text'],['code_postal_personnel','Code postal','text'],['ville_personnelle','Ville','text'],['pays_personnel','Pays','text']]],
  ['Poste et contrat',[['intitule_poste','Intitulé de poste','text',true],['type_contrat','Type de contrat','contract'],['date_fin_contrat','Fin de contrat','date']]],
  ['Rattachements',[['code_entite_juridique','Structure juridique','ref:juridique'],['code_direction','Direction','ref:direction'],['code_etablissement','Établissement','ref:etablissement'],['code_equipe','Équipe','ref:equipe']]],
  ['Formation',[['niveau_formation','Niveau d’études','text'],['diplome','Diplôme','text'],['competences_cles','Compétences clés (séparées par |)','text']]]
];
async function openFicheEditor(person){
  // Valeurs des référentiels (page Administration) proposées pour les rattachements.
  let refs={};
  try{const res=await fetch('/api/adp/settings/referentiels');if(res.ok)refs=(await res.json()).lists||{};}catch{}
  const contracts=[...new Set(['CDI','CDD','Alternance','Stage','Freelance',...DATA.collaborateurs.map(c=>c.type_contrat).filter(Boolean)])];
  const input=([key,label,type,required])=>{
    const value=person[key]??'';
    const values=type.startsWith('ref:')?(refs[type.slice(4)]||[]):null;
    if(values&&value&&!values.some(v=>v.code===value))values.push({code:value,label:value});
    const control=type==='contract'
      ?`<select name="${key}">${contracts.map(c=>`<option${c===value?' selected':''}>${escape(c)}</option>`).join('')}</select>`
      :values?`<select name="${key}"><option value="">Non renseigné</option>${values.map(v=>`<option value="${escape(v.code)}"${v.code===value?' selected':''}>${escape(v.label)} (${escape(v.code)})</option>`).join('')}</select>`
      :`<input name="${key}" type="${type}" value="${escape(value)}" maxlength="200"${required?' required':''}>`;
    return `<label>${escape(label)}${control}</label>`;
  };
  const dialog=document.createElement('dialog');
  dialog.className='fiche-edit-dialog';
  dialog.setAttribute('aria-labelledby','fiche-edit-title');
  dialog.innerHTML=`<form method="dialog" class="fiche-edit-form">
    <h2 id="fiche-edit-title">Modifier la fiche de ${escape(person.prenom)} ${escape(person.nom)}</h2>
    <p class="muted small">Réservé aux administrateurs RH. Chaque modification est enregistrée dans le journal des modifications (auteur, date, valeur avant → après). Le service, le manager et le salaire se modifient dans leurs écrans dédiés (organisation, paie). Les rattachements proposent les valeurs gérées dans Administration → Valeurs des référentiels.</p>
    ${FICHE_EDIT_GROUPS.map(([group,fields])=>`<fieldset><legend>${escape(group)}</legend><div class="fiche-edit-grid">${fields.map(input).join('')}</div></fieldset>`).join('')}
    <p class="form-error" role="alert" hidden></p>
    <div class="fiche-edit-actions"><button type="button" class="secondary" data-fiche-cancel>Annuler</button><button type="submit" class="primary">Enregistrer</button></div>
  </form>`;
  const form=dialog.querySelector('form');
  dialog.querySelector('[data-fiche-cancel]').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>dialog.remove());
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const error=form.querySelector('.form-error');error.hidden=true;
    const fields={};
    for(const [key,value] of new FormData(form)){if(String(value).trim()!==String(person[key]??'').trim())fields[key]=String(value);}
    if(!Object.keys(fields).length){dialog.close();message('Aucune modification à enregistrer.');return;}
    const submit=form.querySelector('[type="submit"]');submit.disabled=true;
    try{
      const res=await fetch('/api/core/person',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empId:person.id,fields})});
      const result=await res.json().catch(()=>({}));
      if(!res.ok)throw new Error(result.error||(res.status===404||res.status===405
        ?'Le serveur n’a pas encore cette fonction : redémarrez-le (arrêter puis npm run dev) après la mise à jour.'
        :`Impossible d’enregistrer la fiche (réponse du serveur : ${res.status}).`));
      const saved=result.fields||fields;
      if(saved.code_direction&&saved.libelle_direction)DATA.directions={...(DATA.directions||{}),[saved.code_direction]:saved.libelle_direction};
      Object.assign(person,saved);
      for(const list of [DIRECTORY_SCOPE,DATA.collaborateurs]){const twin=list.find(c=>c.id===person.id);if(twin&&twin!==person)Object.assign(twin,saved);}
      dialog.close();
      const n=Object.keys(fields).length;
      message(`Fiche mise à jour (${n} champ${n>1?'s':''}) et tracée dans le journal.`);
      renderDossiers();renderDetail();
    }catch(err){error.textContent=err instanceof TypeError?'Serveur injoignable : vérifiez qu’il est bien lancé.':err.message;error.hidden=false;submit.disabled=false;}
  });
  document.body.append(dialog);dialog.showModal();
}

// Historique d'une fiche (RH) : étapes du parcours + toutes les modifications tracées au journal (quand, par qui, avant → après).
// Décision d'échéance appliquée à la fiche : annulable aussi (la fiche reprend ses valeurs, l'échéance redevient « à décider »).
const REVERTIBLE=['profile-hr-edit','profile-update','profile-revert','alert-decision-reviewed'];
const HISTORY_TECHNICAL=new Set(['adminUpdatedAt','adminUpdatedBy','updatedAt','updatedBy','updated_at','created_at']);
async function openFicheHistory(person){
  const dialog=document.createElement('dialog');
  dialog.className='fiche-edit-dialog fiche-history-dialog';
  dialog.setAttribute('aria-labelledby','fiche-history-title');
  dialog.innerHTML=`<div class="fiche-edit-form"><div class="fiche-history-head"><h2 id="fiche-history-title">Historique de ${escape(person.prenom)} ${escape(person.nom)}</h2><button type="button" class="detail-corner-button" data-history-close aria-label="Fermer" title="Fermer">✕</button></div><div class="fiche-history-body"><p class="muted">Chargement de l’historique…</p></div></div>`;
  dialog.querySelector('[data-history-close]').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>dialog.remove());
  document.body.append(dialog);dialog.showModal();
  const body=dialog.querySelector('.fiche-history-body');
  const when=iso=>{const d=new Date(iso);return Number.isNaN(d.getTime())?'—':d.toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});};
  const milestones=[
    ['Entrée dans l’entreprise',person.date_embauche,`${person.type_contrat||'Contrat'} · ${person.intitule_poste||''}`],
    ['Fin de contrat prévue',person.date_fin_contrat,person.type_contrat||''],
    ['Sortie',person.date_sortie,person.motif_sortie||'']
  ].filter(([,date])=>date);
  let entries=[],roles={};
  try{
    const res=await fetch('/api/core/journal?person='+encodeURIComponent(person.id),{cache:'no-store'});
    const data=await res.json();
    if(!res.ok)throw new Error(data.error||'Historique indisponible.');
    entries=data.entries.filter(entry=>!['profile-hr-edit','profile-update','profile-revert'].includes(entry.type)||(entry.changes||[]).length);roles=data.roles||{};
  }catch(err){body.innerHTML=`<p class="form-error">${escape(err.message)}</p>`;return;}
  const changeList=entry=>{
    const changes=(entry.changes||[]).filter(c=>!HISTORY_TECHNICAL.has(c.field));
    return changes.length?`<ul class="audit-changes">${changes.map(c=>`<li>${escape(c.label)} : <span class="audit-before">${escape(c.before)}</span> → <span class="audit-after">${escape(c.after)}</span></li>`).join('')}</ul>`:'';
  };
  body.innerHTML=`
    ${milestones.length?`<h3>Parcours</h3><ul class="fiche-history-milestones">${milestones.map(([label,date,detail])=>`<li><b>${escape(fmt(date))}</b> · ${escape(label)}${detail?` <span class="muted">(${escape(detail)})</span>`:''}</li>`).join('')}</ul>`:''}
    <h3>Modifications (${entries.length})</h3>
    ${entries.length?`<ol class="fiche-history-list">${entries.map(entry=>`<li>
      <div class="fiche-history-meta"><b>${escape(when(entry.at))}</b> · par <b>${escape(entry.actorName||'—')}</b> <span class="muted">(${escape(roles[entry.actorRole]||entry.actorRole||'')}${entry.proxyFor?` · en tant que ${escape(entry.proxyFor.name)}`:''})</span>${entry.demo?' <span class="status status-planned">Démo</span>':''}</div>
      <div class="fiche-history-label">${escape(entry.label)}${entry.summary&&(entry.type==='profile-revert'||!(entry.changes||[]).length)?` <span class="muted">— ${escape(entry.summary)}</span>`:''}</div>
      ${changeList(entry)}
      ${entry.revertedBy?`<p class="fiche-history-reverted">Annulée le ${escape(when(entry.revertedBy.at))} par ${escape(entry.revertedBy.actorName||'—')}</p>`
        :REVERTIBLE.includes(entry.type)&&(entry.changes||[]).length?`<button type="button" class="revert-button" data-revert="${escape(entry.id||entry.at)}">${icon('undo')}${entry.type==='profile-revert'?'Rétablir cette modification':entry.type==='alert-decision-reviewed'?'Annuler cette décision':'Annuler cette modification'}</button>`:''}
    </li>`).join('')}</ol>`:'<p class="muted">Aucune modification enregistrée pour ce collaborateur depuis la mise en place du journal.</p>'}
    <p class="muted small">Source : Journal des modifications (Administration › Journal). Les consultations ne sont pas tracées. Une modification annulée reste visible : l’annulation est elle-même tracée.</p>`;
  body.querySelectorAll('[data-revert]').forEach(button=>button.onclick=async()=>{
    const entry=entries.find(item=>(item.id||item.at)===button.dataset.revert);
    const detail=(entry.changes||[]).filter(c=>!HISTORY_TECHNICAL.has(c.field)).map(c=>`• ${c.label} : ${c.after} → ${c.before}`).join('\n');
    const isDecision=entry.type==='alert-decision-reviewed';
    if(!confirm(`${isDecision?'Annuler cette décision ? La fiche revient aux valeurs précédentes et l’échéance redevient « à décider ».':'Annuler cette modification et revenir aux valeurs précédentes ?'}\n\n${detail}\n\nL’annulation sera tracée dans le journal.`))return;
    button.disabled=true;
    try{
      const res=await fetch('/api/core/person/revert',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empId:person.id,entryId:button.dataset.revert})});
      const result=await res.json().catch(()=>({}));
      if(!res.ok)throw new Error(result.error||`Annulation impossible (réponse du serveur : ${res.status}).`);
      Object.assign(person,result.fields||{});
      const inScope=DIRECTORY_SCOPE.find(c=>c.id===person.id);if(inScope&&inScope!==person)Object.assign(inScope,result.fields||{});
      message(isDecision?'Décision annulée : l’échéance est de nouveau à décider. L’annulation est tracée dans le journal.':'Modification annulée et tracée dans le journal.');
      if(isDecision)buildAlertes().catch(()=>{});
      dialog.close();renderDossiers();renderDetail();openFicheHistory(person);
    }catch(err){button.disabled=false;alert(err.message);}
  });
}

async function loadAndRenderDetail(e,manager,connected,canManage,box){
  box.innerHTML='<p class="muted">Chargement du dossier…</p>';
  let gedAccessDenied=false,gedUnavailable=false;
  let documents=[];
  try{
    const res=await fetch('/api/ged/list',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empId:e.id,userId:DATA.connectedUserId})});
    if(res.ok){const data=await res.json();documents=data.documents||[];}
    else if(res.status===403){gedAccessDenied=true;}
    else gedUnavailable=true;
  }catch{gedUnavailable=true;}
  if (SELECTED_ID !== e.id) return;
  GED_DOCS=documents;

  try{
  const photoHtml=e.photo?`<img class="detail-photo" src="/api/core/photo?id=${encodeURIComponent(e.id)}" alt="${escape(e.prenom)} ${escape(e.nom)}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><span class="initials lg photo-fallback" style="display:none">${escape((e.prenom||'')[0]||'')}${escape((e.nom||'')[0]||'')}</span>`:`<span class="initials lg photo-fallback">${escape((e.prenom||'')[0]||'')}${escape((e.nom||'')[0]||'')}</span>`;

  const embaucheDocs=GED_DOCS.filter(d=>d.space==='embauche'&&!d.deleted);
  const internesDocs=GED_DOCS.filter(d=>d.space==='internes'&&!d.deleted);

  function renderDocCard(d){
    const statutLabel=d.statut==='a_verifier'?'À vérifier':d.statut==='accepte'?'Accepté':d.statut==='a_remplacer'?'À remplacer':'—';
    const statutClass=d.statut==='a_verifier'?'warning':d.statut==='accepte'?'ok':d.statut==='a_remplacer'?'error':'info';
    const origineLabel=d.origine==='collaborateur'?'Collaborateur':d.origine==='manager'?'Manager':'RH';
    const canPreview=d.filename.match(/\.(pdf|jpg|jpeg|png)$/i);
    return `<div class="ged-doc-card">
      <div class="ged-doc-icon">${icon('document')}</div>
      <div class="ged-doc-info"><strong>${escape(d.filename)}</strong><p class="muted small">${formatPill(d.filename)}${escape(d.category)} · document du ${fmt(d.dateDocument || d.dateDepot)} · ajouté le ${fmt(d.dateDepot)} · ${escape(d.auteurName)} · ${origineLabel}</p><span class="ged-statut ${statutClass}">${statutLabel}</span>${d.embaucheConfirmed?'<span class="ged-badge confirmed">Embauche confirmée</span>':''}${d.versions?.length?`<span class="ged-badge">Version ${d.versions.length+1}</span>`:''}${d.statut==='a_remplacer'&&d.motifRemplacement?`<p class="ged-review-motif">${uiIcon('alertCircle')}<span>Remplacement demandé : ${escape(d.motifRemplacement)}</span></p>`:''}
        ${canManage&&d.statut==='a_verifier'?`<div class="ged-review-actions"><button type="button" class="button-primary" data-ged-accept="${escape(d.docId)}">${uiIcon('check')}<span>Accepter</span></button><button type="button" class="button-secondary" data-ged-ask-replace="${escape(d.docId)}">${uiIcon('upload')}<span>Demander un remplacement</span></button></div>`:''}</div>
      <div class="ged-doc-actions">
        ${canPreview?`<button class="icon-button" data-ged-preview="${escape(d.docId)}" aria-label="Aperçu">${icon('eye')}</button>`:''}
        <button class="icon-button" data-ged-download="${escape(d.docId)}" aria-label="Télécharger">${icon('download')}</button>
        ${canManage?`<button class="icon-button" data-ged-replace="${escape(d.docId)}" aria-label="Remplacer">${icon('upload')}</button><button class="icon-button" data-ged-recat="${escape(d.docId)}" aria-label="Changer le type de document" title="Changer le type de document">${icon('folder')}</button>`:''}
        ${canManage?(d.category===MEDICAL_DOCUMENT?`<span class="ged-visibility is-locked" title="Les pièces médicales ne sont jamais visibles dans Mon espace">${icon('lock')}<span>RH uniquement</span></span>`:`<button type="button" class="ged-visibility" data-ged-visibility="${escape(d.docId)}" aria-pressed="${Boolean(d.visible)}" title="${d.visible?'Visible dans Mon espace du salarié : cliquer pour le réserver aux RH':'Réservé aux RH : cliquer pour le rendre visible dans Mon espace'}">${icon(d.visible?'eye':'eyeOff')}<span>${d.visible?'Visible du salarié':'RH uniquement'}</span></button>`):''}
        ${canManage&&d.space==='embauche'&&!d.embaucheConfirmed?`<button class="icon-button" data-ged-confirm="${escape(d.docId)}" aria-label="Confirmer embauche" title="Confirmer la provenance d'embauche">${icon('check')}</button>`:''}
        ${canManage?`<button class="icon-button is-danger" data-ged-remove="${escape(d.docId)}" aria-label="Retirer ${escape(d.filename)} de la consultation" title="Retirer de la consultation (fichier et historique conservés)">${icon('trash')}</button>`:''}
      </div>
    </div>`;
  }

  const field = (label, value) => `<div><dt>${escape(label)}</dt><dd>${escape(value ?? '—')}</dd></div>`;
  const folderRow=(cat,docs)=>`<details class="ged-folder"${docs.length?'':' data-empty'}><summary><span class="ged-folder-icon">${icon('document')}</span><span class="ged-folder-name"><strong>${escape(cat.replace(/'/g,'’'))}</strong>${docs.length?'':'<small>Aucun document.</small>'}</span><span class="ged-folder-count">${docs.length}</span>${docs.length?icon('chevronDown'):''}</summary>${docs.length?`<div class="ged-cat-docs">${docs.map(renderDocCard).join('')}</div>`:''}</details>`;
  const freelance = e.type_contrat === 'Freelance';
  const salary = freelance ? e.honoraires_mensuels : e.salaire_brut_mensuel;
  const labels = { RH_ADMIN: 'Administrateur RH', MANAGER: 'Manager', COLLABORATEUR: 'Collaborateur' };
  // Essai et suivi médical : rubrique RH (Administration du personnel), raccourci du parcours d'arrivée.
  const suiviTab = currentView === 'adp' && DATA.role === 'RH_ADMIN' && canManageRh();
  const panels = [['documents', 'Documents'], ['identity', 'Identité'], ['contract', 'Contrat et rattachement'], ...(suiviTab ? [['suivi', 'Essai et suivi médical']] : [])];
  const canUpload = canManage || (DATA.role === 'MANAGER' && e.id_manager === DATA.connectedUserId && (!DATA.demo || sandboxWritable()));
  const categories = DATA.role === 'MANAGER' && e.id !== DATA.connectedUserId
    ? CATEGORIES_INTERNES.filter(managerDocumentCategory) : CATEGORIES_INTERNES;
  const selected = panels.some(([id]) => id === box.dataset.section) ? box.dataset.section : (currentView === 'adp' ? 'documents' : 'identity');

  const personal=buildPersonalSpace({...DATA,connectedUserId:e.id});
  const fv=(label,html,cls='')=>`<div class="${cls}"><dt>${escape(label)}</dt><dd>${html}</dd></div>`;
  const val=v=>v==null||v===''||v==='Non renseigné'||v==='Non renseignée'||v==='—'?`<span class="value-empty">${escape(v==='Non renseignée'?'Non renseignée':'Non renseigné')}</span>`:escape(v);
  const block=(iconName,title,body,cols=2)=>`<section class="fiche-block"><h4>${icon(iconName)}${escape(title)}</h4><dl class="fiche-fields cols-${cols}">${body}</dl></section>`;
  const initials=`${escape((e.prenom||'')[0]||'')}${escape((e.nom||'')[0]||'')}`;
  const skills=(e.competences_cles||'').split('|').map(x=>x.trim()).filter(Boolean);
  const activeAccount=String(e.compte_actif||'').toLowerCase();
  const accountHtml=!e.compte_actif?val(''):['oui','true','actif','1'].includes(activeAccount)?`<span class="value-ok">● ${escape(e.compte_actif)}</span>`:escape(e.compte_actif);
  const money=v=>v==null?val(''):escape(new Intl.NumberFormat(globalThis.SynapseI18n?.locale||'fr-FR',{style:'currency',currency:'EUR'}).format(v));
  const referentiel=`<section class="dossier-source-fields fiche-referentiel">
      <div class="fiche-referentiel-card"><h4 class="fiche-referentiel-title">${icon('document')}<span>Informations du référentiel CSV</span></h4>
      ${[...new Set(DOSSIER_FIELDS.map(f=>f.group))].map(group=>`<details class="fiche-referentiel-section"><summary>${icon('chevronRight')}${icon(REFERENTIEL_ICONS[group]||'folder')}<span>${escape(group)}</span></summary><dl class="fiche-fields referentiel-grid">${DOSSIER_FIELDS.filter(f=>f.group===group && Object.hasOwn(e,f.field)).map(f=>fv(referentielLabel(f.label),e[f.field]==null || e[f.field]===''?val(''):escape(f.type==='date'?fmt(e[f.field]):f.field==='competences_cles'?String(e[f.field]).split('|').map(x=>x.trim()).filter(Boolean).join(' · '):String(e[f.field])))).join('')}</dl></details>`).join('')}
      </div>
    </section>`;
  // GED : complétude du dossier, recherche et types de documents (dossiers vides repliés).
  const liveDocs=[...embaucheDocs,...internesDocs];
  // Même calcul que le serveur (adp-rules.js) : une pièce « à remplacer » ne compte pas comme fournie.
  const {required,missing,percent}=dossierCompletion(e,liveDocs,{categories:[...CATEGORIES_EMBAUCHE,...categories]});
  const lastInterview=internesDocs.filter(d=>d.category==='Entretiens et évaluations').length;
  // Documents inconnus (panne réseau ou serveur) : pas de taux de complétion trompeur à 0 %.
  const gedOverview=gedAccessDenied||gedUnavailable?'':`<section class="ged-overview" aria-label="État du dossier">
      <div class="ged-overview-head"><div><h4>${icon('shieldCheck')}Complétion des documents</h4><p class="muted small">${required.length-missing.length} pièce${required.length-missing.length>1?'s':''} obligatoire${required.length-missing.length>1?'s':''} sur ${required.length} · ${liveDocs.length} document${liveDocs.length>1?'s':''} au total${lastInterview?` · ${lastInterview} compte${lastInterview>1?'s':''} rendu${lastInterview>1?'s':''} d’entretien`:''}</p></div><strong class="ged-percent ${percent===100?'is-ok':percent>=60?'is-mid':'is-low'}">${percent}\u202F%</strong></div>
      <div class="ged-progress ${percent===100?'is-ok':percent>=60?'is-mid':'is-low'}" role="progressbar" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100" aria-label="Complétion des documents"><span style="width:${percent}%"></span></div>
      ${missing.length?`<p class="ged-missing-label">Pièces manquantes</p><div class="ged-missing">${missing.map(([cat,label])=>canUpload?`<button type="button" class="ged-missing-chip" data-ged-missing="${escape(cat)}" title="Ajouter : ${escape(cat)}">${icon('plus')}${escape(label)}</button>`:`<span class="ged-missing-chip">${escape(label)}</span>`).join('')}</div>`:`<p class="ged-complete">${icon('check')}Dossier complet</p>`}
      ${liveDocs.length>4?`<label class="ged-search"><span class="visually-hidden">Rechercher un document</span>${icon('search')}<input type="search" id="ged-doc-search" placeholder="Rechercher un document (nom, type)…"></label>`:''}
    </section>`;
  const folderList=(cats,docs,space)=>{
    const filled=cats.filter(cat=>docs.some(d=>d.category===cat));
    const empty=cats.filter(cat=>!filled.includes(cat));
    return `<div class="ged-cat-list">${filled.map(cat=>folderRow(cat,docs.filter(d=>d.category===cat))).join('')}</div>${empty.length?`<details class="ged-empty-types"><summary>${empty.length} type${empty.length>1?'s':''} sans document</summary><div class="ged-empty-chips">${empty.map(cat=>canUpload?`<button type="button" class="ged-empty-chip" data-ged-add-cat="${escape(cat)}" data-ged-space="${space}">${icon('plus')}${escape(cat)}</button>`:`<span class="ged-empty-chip">${escape(cat)}</span>`).join('')}</div></details>`:''}`;
  };
  box.innerHTML = `
    <header class="fiche-header">
      <div class="fiche-band" aria-hidden="true"></div>
      <div class="fiche-corner-actions">
        ${DATA.role==='RH_ADMIN'?`<button type="button" class="fiche-history-button" id="fiche-access-btn" title="Envoyer un lien de connexion à la personne">${icon('key')}<span>Lien de connexion</span></button>`:''}
        ${DATA.role==='RH_ADMIN'?`<button type="button" class="fiche-history-button" id="fiche-history-btn" title="Historique de la fiche : modifications tracées, annulation possible">${icon('history')}<span>Historique</span></button>`:''}
        ${canManage?`<button type="button" class="fiche-edit-button" id="fiche-edit-btn" title="Modifier la fiche (tracé au journal)">${icon('edit')}<span>Modifier la fiche</span></button>`:''}
      </div>
      ${['collaborateurs','adp'].includes(currentView)&&['MANAGER','RH_ADMIN'].includes(DATA.role)?`<button type="button" class="detail-expand-button fiche-expand" id="detail-expand" aria-expanded="false" aria-label="Agrandir la fiche" title="Agrandir la fiche">${icon('expand')}</button>`:''}
      <div class="fiche-identity">
        <div class="fiche-avatar-col">
          <span class="fiche-avatar">${e.photo?`<img class="detail-photo" src="/api/core/photo?id=${encodeURIComponent(e.id)}" alt="${escape(e.prenom)} ${escape(e.nom)}" onerror="this.remove()">`:''}<span class="fiche-initials fiche-avatar-art" aria-hidden="true">${avatarOf(e.id,120)}</span></span>
        </div>
        <div class="fiche-title">
          <h3>${escape(e.prenom)} ${escape(e.nom)}</h3>
          <p>${escape([e.intitule_poste, DATA.services[e.code_service] || e.code_service].filter(Boolean).join(' · '))}</p>
          ${currentView==='collaborateurs'&&!ownFile?presenceLine(e):''}
          <p class="fiche-pills"><span class="fiche-pill is-contract">${icon('briefcase')}${escape(e.type_contrat || 'Contrat à renseigner')}</span><span class="fiche-pill">Matricule ${escape(e.id)}</span></p>
        </div>
      </div>
      <div class="adp-detail-nav fiche-tabs" role="group" aria-label="Rubriques de la fiche">
        ${panels.map(([id, label]) => `<button type="button" data-detail-section="${id}" aria-pressed="${id === selected}" aria-controls="adp-detail-${id}">${label}</button>`).join('')}
      </div>
    </header>
    <div class="fiche-body">
      <div class="fiche-main">
        <section id="adp-detail-identity" data-detail-panel="identity" ${selected === 'identity' ? '' : 'hidden'}>
          <div id="fiche-offboarding"></div>
          <div id="fiche-onboarding"></div>
          ${block('mail','Contact et compte',`${fv('Matricule',escape(e.id))}${fv('E-mail',e.email?`<a class="fiche-link" href="mailto:${escape(e.email)}">${escape(e.email)}</a>`:val(''))}${fv('Téléphone professionnel',e.telephone_professionnel?(phoneLink(e.telephone_professionnel)||escape(formatPhone(e.telephone_professionnel))):val(''))}${fv('Profil',escape(labels[e.role] || e.role))}${DATA.role === 'RH_ADMIN'?fv('Compte actif',accountHtml):''}${contactCardButton(e)?`<div class="is-wide fiche-contact-actions">${contactCardButton(e)}</div>`:''}`)}
          ${Object.hasOwn(e,'date_naissance')||Object.hasOwn(e,'sexe')?block('user','Personne',`${Object.hasOwn(e,'date_naissance')?`${fv('Date de naissance',e.date_naissance?escape(fmt(e.date_naissance)):val(''))}${fv('Âge',e.date_naissance?escape(elapsedYears(e.date_naissance)):val(''))}`:''}${Object.hasOwn(e,'sexe')?fv('Sexe',val(e.sexe)):''}`,3):''}
          ${block('graduation','Formation et compétences',`${fv('Niveau d’études',val(e.niveau_formation))}${fv('Diplôme',val(e.diplome))}${referentAction(e)?fv('Référent',referentAction(e),'is-wide'):''}${skills.length?fv('Compétences clés',currentView==='collaborateurs'&&!ownFile?skillButtons(skills):`<span class="skill-pills">${skills.map(x=>`<span>${escape(x)}</span>`).join('')}</span>`,'is-wide'):''}`)}
        </section>
        <section id="adp-detail-contract" data-detail-panel="contract" ${selected === 'contract' ? '' : 'hidden'}>
          ${block('hierarchy','Poste et rattachement',`${fv('Poste',val(e.intitule_poste))}${e.code_direction?fv('Direction',val(directionName(e.code_direction))):''}${fv('Service',val(DATA.services[e.code_service] || e.code_service))}${fv('Manager',val(manager))}`)}
          ${block('document','Contrat',`${fv('Statut',val(e.statut_collaborateur || 'Courant'))}${fv('Type de contrat',val(e.type_contrat))}${fv('Date d’embauche',e.date_embauche?escape(fmt(e.date_embauche)):val(''))}${fv('Fin de contrat',e.date_fin_contrat?escape(fmt(e.date_fin_contrat)):val(''))}${fv('Ancienneté',escape(formatSeniority(e.date_embauche)))}${fv('Catégorie',e.type_contrat==='Stage'?escape('Stagiaire'):val(e.categorie_personnel))}`)}
          ${block('shield','Classification, temps et rémunération',`${fv('Classification',freelance?escape('Non applicable'):e.type_contrat==='Stage'?escape('Sans objet (stage)'):val(e.classification))}${fv('Temps de travail',e.taux_temps_travail != null ? escape(formatIndicator(100 * e.taux_temps_travail, '%')) : val(''))}${Object.hasOwn(e,freelance?'honoraires_mensuels':'salaire_brut_mensuel')?fv(freelance ? 'Honoraires mensuels' : 'Salaire brut mensuel', money(salary)):''}${fv('Solde CP / RTT', freelance ? escape('Non applicable') : e.type_contrat==='Stage' ? escape('Sans objet (stage)') : escape(`${formatIndicator(e.solde_cp, 'CP')} / ${formatIndicator(e.solde_rtt, 'RTT')}`))}`)}
        </section>
        ${suiviTab ? `<section id="adp-detail-suivi" class="detail-suivi" data-detail-panel="suivi" ${selected === 'suivi' ? '' : 'hidden'}>
          <div id="fiche-essai" class="suivi-slot"><p class="field-help">Chargement de la période d’essai…</p></div>
          <div id="fiche-medical" class="suivi-slot"><p class="field-help">Chargement du suivi médical…</p></div>
        </section>` : ''}
        <section id="adp-detail-documents" class="detail-ged" data-detail-panel="documents" ${selected === 'documents' ? '' : 'hidden'}>
          ${canGenerateDocument() ? `<button type="button" class="button-primary button-block" id="ged-generate-from-dossier">${icon('plus')}<span class="button-label">Générer un document</span></button>` : ''}
          <div id="ged-arrival"></div>
          ${gedUnavailable?`<div class="ged-access-denied" role="alert"><span>${icon('alertCircle')}</span><p>Documents indisponibles pour le moment : le serveur n’a pas répondu. <button type="button" class="link-button" data-ged-retry>Réessayer</button></p></div>`:gedAccessDenied?`<div class="ged-access-denied"><span>${icon('lock')}</span><p>Accès refusé : vous n'avez pas accès à la GED de ce collaborateur.</p></div>`:`
          ${gedOverview}
          <div class="ged-section">
            <div class="ged-section-head"><h4>${icon('upload')}Pièces remises à l’embauche</h4>${canUpload?`<button type="button" class="button-secondary ged-add" id="ged-upload-embauche">${icon('upload')}<span class="button-label">Ajouter</span></button>`:''}</div>
            ${folderList(CATEGORIES_EMBAUCHE,embaucheDocs,'embauche')}
          </div>
          <div class="ged-section">
            <div class="ged-section-head"><h4>${icon('shieldCheck')}Documents internes RH</h4>${canUpload?`<button type="button" class="button-secondary ged-add" id="ged-upload-internes">${icon('upload')}<span class="button-label">Ajouter</span></button>`:''}</div>
            ${INTERNAL_GROUPS.map(([group,cats])=>{const allowed=cats.filter(c=>categories.includes(c));if(!allowed.length)return '';const docs=internesDocs.filter(d=>allowed.includes(d.category));return `<div class="ged-group"><h5 class="ged-group-title">${escape(group)}<span>${docs.length}</span></h5>${folderList(allowed,docs,'internes')}</div>`;}).join('')}
          </div>
          ${embaucheDocs.length===0&&internesDocs.length===0?'<p class="ged-empty">Aucun document pour ce collaborateur.</p>':''}`}
          ${canManage?`<div class="detail-collecte"><button type="button" class="button-secondary button-block" id="ged-collecte-btn">${icon('calendar')}<span class="button-label">Gérer la collecte d’embauche</span></button></div>`:''}
        </section>
        ${referentiel}
      </div>
      <aside class="detail-expanded-section fiche-aside" hidden>
        <section class="fiche-block"><h4>${icon('hierarchy')}Place dans l’organisation</h4>
          <dl class="fiche-fields cols-1">${fv('Entité juridique',val(personal.legalEntity))}${fv('Direction de rattachement',val(personal.direction))}${fv('Service',val(personal.department))}${fv('Équipe / responsable direct',val(personal.team))}</dl>
        </section>
        <section class="fiche-block"><h4>${icon('users')}Ligne hiérarchique</h4>
          <ol class="me-chain">${personal.chain.map(person=>`<li class="${person.id===e.id?'is-current':''}"><span class="person-avatar ${person.id===e.id?'is-clay':''}" aria-hidden="true">${escape((person.prenom||'')[0]||'')}${escape((person.nom||'')[0]||'')}</span><span><span class="me-chain-name"><strong>${escape(person.prenom||'')} ${escape(person.nom||'')}</strong>${person.id===e.id?'<span class="you-pill">Fiche ouverte</span>':''}</span><small>${escape(person.intitule_poste||'Poste non renseigné')}</small></span></li>`).join('')}</ol>
        </section>
      </aside>
    </div>
  `;
  }catch(renderErr){
    box.innerHTML=`<div class="detail-error"><p>Erreur lors de l'affichage du dossier.</p><p class="muted small">${escape(renderErr.message)}</p><button class="primary" id="detail-retry-btn">Réessayer</button></div>`;
    document.querySelector('#detail-retry-btn')?.addEventListener('click',()=>renderDetail());
    return;
  }

  loadFicheOnboarding(e);
  loadFicheOffboarding(e);
  if (box.querySelector('#adp-detail-suivi')) loadFicheSuivi(e, box);
  box.querySelectorAll('[data-detail-section]').forEach(button => button.onclick = () => {
    box.dataset.section = button.dataset.detailSection;
    box.querySelectorAll('[data-detail-section]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    box.querySelectorAll('[data-detail-panel]').forEach(panel => { panel.hidden = panel.dataset.detailPanel !== box.dataset.section; });
  });
  box.querySelector('#fiche-edit-btn')?.addEventListener('click',()=>openFicheEditor(e));
  box.querySelector('#fiche-history-btn')?.addEventListener('click',()=>openFicheHistory(e));
  box.querySelector('#fiche-access-btn')?.addEventListener('click',()=>openAccessLinkDialog(e));
  box.querySelector('#ged-generate-from-dossier')?.addEventListener('click', () => openDocumentTemplate(e.id));
  box.querySelector('#ged-upload-embauche')?.addEventListener('click', () => openGedUpload('embauche'));
  box.querySelector('#ged-upload-internes')?.addEventListener('click', () => openGedUpload('internes'));
  box.querySelectorAll('[data-ged-missing]').forEach(b=>b.addEventListener('click',()=>{const cat=b.dataset.gedMissing;openGedUpload(CATEGORIES_EMBAUCHE.includes(cat)?'embauche':'internes',cat);}));
  box.querySelectorAll('[data-ged-add-cat]').forEach(b=>b.addEventListener('click',()=>openGedUpload(b.dataset.gedSpace,b.dataset.gedAddCat)));
  box.querySelectorAll('[data-ged-recat]').forEach(b=>b.addEventListener('click',()=>openRecategorize(GED_DOCS.find(d=>d.docId===b.dataset.gedRecat))));
  box.querySelector('[data-ged-retry]')?.addEventListener('click',()=>renderDetail());
  // Visibilité d'un document dans Mon espace : un clic, enregistré et tracé au journal.
  box.querySelectorAll('[data-ged-visibility]').forEach(b=>b.addEventListener('click',async()=>{
    const doc=GED_DOCS.find(d=>d.docId===b.dataset.gedVisibility);if(!doc)return;
    const visible=b.getAttribute('aria-pressed')!=='true';
    b.disabled=true;
    try{
      const res=await fetch('/api/ged/visibility',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({docId:doc.docId,visible,userId:DATA.connectedUserId})});
      const data=await res.json().catch(()=>({}));
      if(!res.ok)throw new Error(data.error||'Impossible de changer la visibilité.');
      doc.visible=visible;
      b.setAttribute('aria-pressed',String(visible));
      b.title=visible?'Visible dans Mon espace du salarié : cliquer pour le réserver aux RH':'Réservé aux RH : cliquer pour le rendre visible dans Mon espace';
      b.innerHTML=`${icon(visible?'eye':'eyeOff')}<span>${visible?'Visible du salarié':'RH uniquement'}</span>`;
      message(visible?`« ${doc.filename} » est maintenant visible dans Mon espace.`:`« ${doc.filename} » est désormais réservé aux RH.`);
    }catch(error){message(error.message);}
    finally{b.disabled=false;}
  }));
  loadArrivalBanner(e,box);
  box.querySelector('#ged-doc-search')?.addEventListener('input',event=>{
    const q=normalizeText(event.target.value.trim());
    box.querySelectorAll('.ged-folder').forEach(folder=>{
      let hits=0;
      folder.querySelectorAll('.ged-doc-card').forEach(card=>{const ok=!q||normalizeText(card.textContent).includes(q);card.hidden=!ok;if(ok)hits++;});
      folder.hidden=Boolean(q)&&!hits; if(q&&hits)folder.open=true;
    });
    box.querySelectorAll('.ged-empty-types').forEach(x=>x.hidden=Boolean(q));
  });
  const expandButton=box.querySelector('#detail-expand');
  const setDetailExpanded=expanded=>{
    detailExpandedId=expanded?e.id:null;
    document.querySelector('#tab-dossiers').classList.toggle('dossier-expanded',expanded);
    expandButton.setAttribute('aria-expanded',String(expanded));
    const label=expanded?'Réduire la fiche et revenir à la liste':'Agrandir la fiche';
    expandButton.setAttribute('aria-label',label);expandButton.title=label;expandButton.innerHTML=icon(expanded?'collapse':'expand');
    box.querySelector('.detail-expanded-section').hidden=!expanded||(box.dataset.section||(currentView==='adp'?'documents':'identity'))==='documents';
  };
  if(expandButton){
    expandButton.onclick=()=>setDetailExpanded(expandButton.getAttribute('aria-expanded')!=='true');
    if(detailExpandedId===e.id)setDetailExpanded(true);
  }

  // Gestionnaires d'événements
  if(canManage){
    document.querySelector('#ged-collecte-btn')?.addEventListener('click',()=>openCollecteManager());
  }

  // Téléchargement et aperçu
  bindDocumentDownloads(box);
  document.querySelectorAll('[data-ged-preview]').forEach(b=>b.addEventListener('click',async()=>{
    const res=await fetch('/api/ged/preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({docId:b.dataset.gedPreview,userId:DATA.connectedUserId})});
    if(res.ok){const blob=await res.blob();const url=URL.createObjectURL(blob);window.open(url,'_blank');setTimeout(()=>URL.revokeObjectURL(url),60000);}
    else{const err=await res.json();message(err.error||'Aperçu impossible.');}
  }));
  // Revue d'une pièce : acceptation ou demande de remplacement (motif obligatoire), pour cette pièce précise.
  box.querySelectorAll('[data-ged-remove]').forEach(b=>b.addEventListener('click',async()=>{
    const doc=GED_DOCS.find(d=>d.docId===b.dataset.gedRemove);
    if(await confirmRemoval({docId:b.dataset.gedRemove,filename:doc?.filename,personName:`${e.prenom} ${e.nom}`,trigger:b})){renderDetail();ADP_WORKSPACE?.refreshCounts?.();}
  }));
  box.querySelectorAll('[data-ged-accept]').forEach(b=>b.addEventListener('click',async()=>{
    const doc=GED_DOCS.find(d=>d.docId===b.dataset.gedAccept);
    if(await acceptPiece({docId:b.dataset.gedAccept,filename:doc?.filename,button:b})){renderDetail();ADP_WORKSPACE?.refreshCounts?.();}
  }));
  box.querySelectorAll('[data-ged-ask-replace]').forEach(b=>b.addEventListener('click',async()=>{
    const doc=GED_DOCS.find(d=>d.docId===b.dataset.gedAskReplace);
    if(await requestReplacement({docId:b.dataset.gedAskReplace,filename:doc?.filename,category:doc?.category,personName:`${e.prenom} ${e.nom}`,trigger:b})){renderDetail();ADP_WORKSPACE?.refreshCounts?.();}
  }));
  document.querySelectorAll('[data-ged-confirm]').forEach(b=>b.addEventListener('click',async()=>{
    const res=await fetch('/api/ged/confirm-embauche',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({docId:b.dataset.gedConfirm,userId:DATA.connectedUserId})});
    if(res.ok){message('Provenance d\'embauche confirmée.');renderDetail();}
    else{const err=await res.json();message(err.error||'Confirmation impossible.');}
  }));
  document.querySelectorAll('[data-ged-replace]').forEach(b=>b.addEventListener('click',()=>{
    const input=document.createElement('input');input.type='file';input.accept='.pdf,.jpg,.jpeg,.png,.docx,.xlsx';
    input.addEventListener('change',async()=>{
      const file=input.files[0];if(!file)return;
      const reader=new FileReader();
      reader.onload=async()=>{
        const base64=reader.result.split(',')[1];
        const res=await fetch('/api/ged/replace',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({docId:b.dataset.gedReplace,filename:file.name,base64Content:base64,mimeType:file.type,userId:DATA.connectedUserId})});
        if(res.ok){message('Document remplacé. L\'ancienne version est conservée.');renderDetail();}
        else{const err=await res.json();message(err.error||'Remplacement impossible.');}
      };
      reader.readAsDataURL(file);
    });
    input.click();
  }));
}
function setupSearch(){
  const initialQuery=new URLSearchParams(location.search).get('q');
  if(initialQuery&&currentView==='collaborateurs'){document.querySelector('#dossier-search').value=initialQuery.slice(0,80);resetDossierPage();}
  // Rechercher, c'est chercher dans tout l'annuaire : le filtre rapide (ex. « Mon équipe ») est levé.
  document.querySelector('#dossier-search').addEventListener('input',event=>{
    if(event.target.value.trim()&&currentView==='collaborateurs')clearQuickFilter();
    resetDossierPage();
  });
  document.querySelector('#dossier-detail')?.addEventListener('click',event=>{const welcome=event.target.closest('[data-profile-welcome]');if(welcome){DIRECTORY_WIDGETS?.openWelcome(welcome.dataset.profileWelcome,welcome);return;}});
  document.querySelector('#dossier-detail')?.addEventListener('click',event=>{const button=event.target.closest('[data-skill]');if(button)searchSkill(button.dataset.skill);const card=event.target.closest('[data-vcard]');if(card)downloadContactCard(card.dataset.vcard);});
}

// ---- Fenêtres de l’annuaire : en-tête commun (pictogramme, titre, sous-titre, fermeture) ----
function modalHeader({iconName,title,subtitle='',pill='',closeId,titleId}){
  return `<div class="modal-head modal-head-rich"><span class="modal-head-icon">${icon(iconName)}</span><div class="modal-head-text"><h2${titleId?` id="${titleId}"`:''}>${escape(title)}</h2>${subtitle?`<p>${escape(subtitle)}</p>`:''}${pill?`<span class="modal-step-pill">${escape(pill)}</span>`:''}</div><button type="button" class="icon-button modal-close" id="${closeId}" aria-label="Fermer">${icon('close')}</button></div>`;
}
const personSubtitle=id=>{const p=DATA.collaborateurs.find(x=>x.id===id);return p?`${p.prenom} ${p.nom} · Matricule ${p.id}`:'';};
// Taille maximale d'un document : 3 Mo sur Vercel (limite des envois), 10 Mo sinon.
const gedMaxMb=()=>DATA?.uploadLimitMb||10;

// ---- Upload GED ----
function openRecategorize(doc){
  if(!doc)return;
  const dialog=document.createElement('dialog');
  dialog.className='fiche-edit-dialog';
  const options=[['Pièces d’embauche',CATEGORIES_EMBAUCHE],...INTERNAL_GROUPS];
  dialog.innerHTML=`<form method="dialog" class="fiche-edit-form"><h2>Changer le type de document</h2><p class="muted small">${escape(doc.filename)}</p>
    <label class="ged-recat-label">Nouveau type<select name="category">${options.map(([g,cats])=>`<optgroup label="${escape(g)}">${cats.map(c=>`<option${c===doc.category?' selected':''}>${escape(c)}</option>`).join('')}</optgroup>`).join('')}</select></label>
    <p class="muted small">Le changement est tracé dans le journal de la GED.</p><p class="form-error" role="alert" hidden></p>
    <div class="fiche-edit-actions"><button type="button" class="secondary" data-cancel>Annuler</button><button type="submit" class="primary">Reclasser</button></div></form>`;
  dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>dialog.remove());
  dialog.querySelector('form').addEventListener('submit',async event=>{
    event.preventDefault();
    const category=new FormData(event.target).get('category');
    const error=dialog.querySelector('.form-error');
    try{
      const res=await fetch('/api/ged/recategorize',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({docId:doc.docId,category})});
      const result=await res.json().catch(()=>({}));
      if(!res.ok)throw new Error(result.error||'Reclassement impossible.');
      dialog.close();message(`Document classé dans « ${category} ».`);renderDetail();
    }catch(err){error.textContent=err.message;error.hidden=false;}
  });
  document.body.append(dialog);dialog.showModal();
}

function openGedUpload(space,preset=''){
  const empId = SELECTED_ID;
  const categories = space === 'embauche' ? CATEGORIES_EMBAUCHE : DATA.role === 'MANAGER'
    ? CATEGORIES_INTERNES.filter(managerDocumentCategory) : CATEGORIES_INTERNES;
  // Créer une modale d'upload temporaire
  const overlay=document.createElement('div');
  overlay.className='modal-overlay';
  overlay.style.zIndex='60';
  overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-labelledby','ged-upload-title');
  overlay.innerHTML=`
    <div class="modal-box modal-rich" style="max-width:620px">
      ${modalHeader({iconName:'document',title:`Ajouter des documents — ${space==='embauche'?'Pièces d’embauche':'Documents internes'}`,subtitle:personSubtitle(empId),closeId:'ged-upload-close',titleId:'ged-upload-title'})}
      <div class="modal-body">
        <div class="ged-drop-zone" id="ged-drop-zone" role="button" tabindex="0" aria-describedby="ged-drop-help">
          <span class="ged-drop-icon">${icon('upload')}</span>
          <p class="ged-drop-title">Glissez-déposez vos fichiers ici ou cliquez pour parcourir</p>
          <p class="muted small" id="ged-drop-help">PDF, Word (DOCX), Excel (XLSX), JPG ou PNG · ${gedMaxMb()} Mo maximum par fichier</p>
          <input type="file" id="ged-file-input" accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx" multiple hidden>
        </div>
        <p class="field-error" id="ged-file-error" role="alert" hidden></p>
        <div class="ged-upload-fields">
          <div class="ged-cat-select"><label for="ged-cat-select" id="ged-cat-label">Catégorie</label>
          <select id="ged-cat-select">${categories.map(c=>`<option value="${escape(c)}"${c===preset?' selected':''}>${escape(c)}</option>`).join('')}</select></div>
          <div class="ged-cat-select"><label for="ged-document-date">Date du document</label><input id="ged-document-date" type="date" value="${TODAY}" max="${TODAY}" required><p class="field-error" id="ged-date-error" role="alert" hidden>Choisissez la date du document.</p></div>
        </div>
        <div id="ged-upload-list"></div>
      </div>
      <div class="modal-foot"><button type="button" class="button-tertiary" id="ged-upload-cancel">Annuler</button><button type="button" class="button-primary" id="ged-upload-validate" disabled>Valider le dépôt</button></div>
    </div>`;
  document.body.appendChild(overlay);
  enhanceSelect(overlay.querySelector('#ged-cat-select'),{labelledBy:'ged-cat-label'});
  createDatePicker(overlay.querySelector('#ged-document-date'),{max:TODAY,today:TODAY});
  const dateError=overlay.querySelector('#ged-date-error');
  overlay.querySelector('#ged-document-date').addEventListener('change',event=>{dateError.hidden=Boolean(event.target.value);});
  const closeUpload=()=>{if(!uploadInProgress){overlay.remove();document.removeEventListener('keydown',onUploadKey);}};
  const onUploadKey=event=>{if(event.key==='Escape'&&!event.defaultPrevented)closeUpload();};
  document.addEventListener('keydown',onUploadKey);
  const dropZone=overlay.querySelector('#ged-drop-zone');
  const fileInput=overlay.querySelector('#ged-file-input');
  let pendingFiles=[];
  let uploadInProgress = false;
  const failures = new Map();
  dropZone.addEventListener('click',()=>fileInput.click());
  dropZone.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();fileInput.click();}});
  dropZone.addEventListener('dragover',e=>{e.preventDefault();dropZone.classList.add('drag-over');});
  dropZone.addEventListener('dragleave',()=>dropZone.classList.remove('drag-over'));
  dropZone.addEventListener('drop',e=>{e.preventDefault();dropZone.classList.remove('drag-over');handleGedFiles(e.dataTransfer.files);});
  fileInput.addEventListener('change',()=>handleGedFiles(fileInput.files));
  function handleGedFiles(files){
    if (uploadInProgress) return;
    const all=Array.from(files);
    const refused=all.filter(f=>!/\.(pdf|jpe?g|png|docx|xlsx)$/i.test(f.name)||f.size>gedMaxMb()*1024*1024);
    const error=overlay.querySelector('#ged-file-error');
    error.hidden=!refused.length;
    error.textContent=refused.length?`Fichier refusé : ${refused.map(f=>f.name).join(', ')}. Formats acceptés : PDF, DOCX, XLSX, JPG et PNG, ${gedMaxMb()} Mo maximum par fichier.`:'';
    pendingFiles=[...pendingFiles,...all.filter(f=>!refused.includes(f))];
    fileInput.value='';
    renderPendingFiles();
  }
  function renderPendingFiles(){
    const list=overlay.querySelector('#ged-upload-list');
    list.innerHTML=pendingFiles.map((f,i)=>`<div class="ged-pending-file" data-idx="${i}"><span class="ged-pending-name">${icon('document')} ${escape(f.name)}</span><span class="ged-pending-size muted small">${(f.size/1024).toFixed(0)} Ko</span><span class="ged-pending-status">${escape(failures.get(f) || 'En attente')}</span><button class="icon-button" data-remove="${i}" aria-label="Retirer">${icon('x')}</button></div>`).join('');
    overlay.querySelector('#ged-upload-validate').disabled=pendingFiles.length===0;
    list.querySelectorAll('[data-remove]').forEach(b=>b.addEventListener('click',()=>{if(!uploadInProgress){pendingFiles.splice(parseInt(b.dataset.remove),1);renderPendingFiles();}}));
  }
  overlay.querySelector('#ged-upload-close').addEventListener('click',closeUpload);
  overlay.querySelector('#ged-upload-cancel').addEventListener('click',closeUpload);
  overlay.querySelector('#ged-upload-validate').addEventListener('click',async()=>{
    const dateField = overlay.querySelector('#ged-document-date');
    if (uploadInProgress) return;
    if (!dateField.value || !dateField.checkValidity()) { dateError.hidden=false; dateField._datePicker?.focus(); return; }
    const category=overlay.querySelector('#ged-cat-select').value;
    const validateBtn=overlay.querySelector('#ged-upload-validate');
    const dateDocument = dateField.value;
    uploadInProgress = true;
    failures.clear();
    validateBtn.disabled=true;validateBtn.textContent='Dépôt en cours…';
    let success=0;
    for(let i=0;i<pendingFiles.length;i++){
      const f=pendingFiles[i];
      const rowEl=overlay.querySelector(`.ged-pending-file[data-idx="${i}"]`);
      const statusEl=rowEl?.querySelector('.ged-pending-status');
      try{
        const reader=new FileReader();
        const base64=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=reject;r.readAsDataURL(f);});
        const res=await fetch('/api/ged/upload',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empId,filename:f.name,category,space,base64Content:base64,dateDocument})});
        const result = await res.json().catch(() => ({}));
        if(res.ok && result.success && result.doc?.docId){success++;if(statusEl){statusEl.textContent='Déposé';statusEl.className='ged-pending-status ok';}}
        else{failures.set(f,result.error||'Dépôt impossible.');}
      }catch(err){failures.set(f,'Dépôt impossible.');}
    }
    uploadInProgress = false;
    pendingFiles = pendingFiles.filter(file => failures.has(file));
    if(!pendingFiles.length){message(`${success} fichier(s) déposé(s) avec succès.`);overlay.remove();document.removeEventListener('keydown',onUploadKey);}
    else{message(`${success} déposé(s), ${pendingFiles.length} en erreur.`);validateBtn.textContent='Relancer les fichiers en échec';renderPendingFiles();}
    if (success && SELECTED_ID === empId) renderDetail();
  });
}

// ---- Gestion des collectes d'embauche ----
async function openCollecteManager(){
  const overlay=document.createElement('div');
  overlay.className='modal-overlay';
  overlay.style.zIndex='60';
  overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-labelledby','col-title');
  overlay.innerHTML=`
    <div class="modal-box modal-rich" style="max-width:620px">
      ${modalHeader({iconName:'calendar',title:'Collecte d’embauche',subtitle:personSubtitle(SELECTED_ID),closeId:'col-close',titleId:'col-title'})}
      <div class="modal-body" id="col-body"><p class="muted">Chargement…</p></div>
      <div class="modal-foot" id="col-foot"></div>
    </div>`;
  document.body.appendChild(overlay);
  const closeCollecte=()=>{overlay.remove();document.removeEventListener('keydown',onCollecteKey);};
  const onCollecteKey=event=>{if(event.key==='Escape')closeCollecte();};
  document.addEventListener('keydown',onCollecteKey);
  overlay.querySelector('#col-close').addEventListener('click',closeCollecte);
  overlay.querySelector('#col-close').focus();
  try{
    const res=await fetch('/api/ged/collecte-get',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empId:SELECTED_ID,userId:DATA.connectedUserId})});
    const data=await res.json();
    const body=overlay.querySelector('#col-body');
    const foot=overlay.querySelector('#col-foot');
    if(data.collecte){
      body.innerHTML=`<div class="collecte-panel"><span class="status-pill is-success">${icon('checkCircle')}Collecte ouverte</span><p>Ouverte le ${new Date(data.collecte.openedDate).toLocaleDateString(globalThis.SynapseI18n?.locale||'fr-FR')}</p><h4>Pièces demandées :</h4><ul class="collecte-requested">${(data.collecte.pieces||data.collecte.piecesDemandees.map(category=>({category,statut:'manquante'}))).map(p=>{const st={manquante:['is-archived','Attendue'],a_verifier:['is-warning','Déposée · à vérifier'],accepte:['is-success','Acceptée'],a_remplacer:['is-error','Remplacement demandé'],recue:['is-info','Reçue par le service RH']}[p.statut]||['is-archived','Attendue'];return `<li>${icon('document')}<span>${escape(p.category)}${p.filename?`<small>${escape(p.filename)}</small>`:''}</span><span class="status-pill ${st[0]}">${st[1]}</span></li>`;}).join('')}</ul></div>`;
      foot.innerHTML=`<button type="button" class="button-tertiary" id="col-cancel">Annuler</button><button type="button" class="button-secondary" id="col-close-collecte">Fermer la collecte</button>`;
      overlay.querySelector('#col-cancel').addEventListener('click',closeCollecte);
      overlay.querySelector('#col-close-collecte').addEventListener('click',async()=>{
        await fetch('/api/ged/collecte-close',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empId:SELECTED_ID,userId:DATA.connectedUserId})});
        message('Collecte fermée. Le collaborateur ne peut plus déposer de pièces.');closeCollecte();
      });
    }else{
      body.innerHTML=`<div class="collecte-panel"><span class="status-pill is-archived">${icon('folder')}Aucune collecte ouverte</span><p>Le collaborateur ne peut pas déposer de pièces d’embauche actuellement.</p><h4>Sélectionnez les pièces à demander :</h4><div class="collecte-pieces">${['Identité et droit au travail','Diplômes et qualifications','Autres pièces d\'embauche'].map(p=>`<label class="check-card"><input type="checkbox" value="${escape(p)}" checked><span class="check-card-box" aria-hidden="true">${icon('check')}</span><span>${escape(p.replace("'",'’'))}</span></label>`).join('')}</div></div>`;
      foot.innerHTML=`<button type="button" class="button-tertiary" id="col-cancel">Annuler</button><button type="button" class="button-primary" id="col-open-collecte">${icon('calendar')}<span class="button-label">Ouvrir une collecte</span></button>`;
      overlay.querySelector('#col-cancel').addEventListener('click',closeCollecte);
      const openBtn=overlay.querySelector('#col-open-collecte');
      overlay.querySelectorAll('.collecte-pieces input').forEach(box=>box.addEventListener('change',()=>{openBtn.disabled=!overlay.querySelector('.collecte-pieces input:checked');}));
      overlay.querySelector('#col-open-collecte').addEventListener('click',async()=>{
        const pieces=Array.from(overlay.querySelectorAll('.collecte-pieces input:checked')).map(c=>c.value);
        await fetch('/api/ged/collecte-open',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empId:SELECTED_ID,userId:DATA.connectedUserId,piecesDemandees:pieces})});
        message('Collecte ouverte. Le collaborateur peut désormais déposer ses pièces.');closeCollecte();
      });
    }
  }catch(err){const bodyEl=overlay.querySelector('#col-body');if(bodyEl)bodyEl.innerHTML='<p class="muted">Erreur lors du chargement.</p>';}
}

// ---- 8.2 Centre de notification : trois tableaux et calcul serveur ----
let ACTIVE_ALERTS=[];
// Suivi des échéances : par défaut, seules les échéances à traiter (sans décision validée) sont listées.
let alertSelection={type:'',urgence:'',etat:'a-traiter'};
// Tri des trois tableaux d'échéances : par tableau, colonne et sens (clic sur l'en-tête ; second clic : sens inverse).
const alertSort={finContrat:null,periodeEssai:null,anciennete:null};
let renderAlertTables=()=>{};
const URGENCY_RANK={rouge:0,orange:1,vert:2};
const FOLLOW_RANK=a=>a.retard?0:a.etat==='todo'?1:a.etat==='proposed'?2:3;
const ALERT_SORT_VALUES={
  'Urgence':a=>URGENCY_RANK[a.urgence]??9,'Salarié':a=>`${a.nom} ${a.prenom}`,'Équipe':a=>a.equipe||'',
  'Contrat':a=>a.details?.typeContrat||'','Date de fin':a=>a.dateEcheance,'Jalon franchi':a=>({'J-15':0,'J-30':1,'J-60':2})[a.details?.jalonFranchi]??9,
  'Jours':a=>a.joursRestants,'Suivi':FOLLOW_RANK,'Catégorie':a=>a.details?.categorie||'','Embauche':a=>a.details?.dateEmbauche||'',
  'Durée':a=>Number(a.details?.dureeMois)||0,'Fin d’essai':a=>a.dateEcheance,'Palier':a=>Number(a.details?.palierAnnees)||0,'Anniversaire':a=>a.dateEcheance
};
function sortedAlerts(type,rows){
  const sort=alertSort[type];if(!sort)return rows;
  const value=ALERT_SORT_VALUES[sort.col];if(!value)return rows;
  const compare=(x,y)=>typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'fr',{sensitivity:'base',numeric:true});
  return [...rows].sort((a,b)=>sort.dir*compare(value(a),value(b))||a.joursRestants-b.joursRestants);
}
let notificationData=null;
const NOTIFICATION_TYPES=[
  {id:'finContrat',label:'Fin de CDD ou de stage',icon:'calendar',description:'Échéance : date de fin du contrat · jalons J-60, J-30 et J-15'},
  {id:'periodeEssai',label:"Fin de période d’essai",icon:'clock',description:'CDI uniquement · Employé : 2 mois, TAM : 3 mois, Cadre : 4 mois'},
  {id:'anciennete',label:'Anniversaire d’ancienneté',icon:'users',description:'Prochain anniversaire d’embauche · paliers : 1, 5, 10, 15 et 20 ans'}
];
const NOTIFICATION_BANDS=[{id:'rouge',label:'Rouge',range:'De 0 à 14 jours',css:'red'},
  {id:'orange',label:'Orange',range:'De 15 à 29 jours',css:'orange'},
  {id:'vert',label:'Vert',range:'De 30 à 60 jours',css:'green'}];
async function buildAlertes(){
  if(!['RH_ADMIN','MANAGER'].includes(DATA.role))return;
  const query=new URLSearchParams(alertSelection);
  // Les compteurs globaux restent lisibles pendant le filtrage ; les tableaux sont filtrés par l’API.
  // Les deux lectures partent en même temps.
  const filtered=alertSelection.type||alertSelection.urgence||alertSelection.etat;
  const [res,all]=await Promise.all([fetch('/api/alertes?'+query,{cache:'no-store'}),
    filtered?fetch('/api/alertes'+(alertSelection.etat?'?etat='+alertSelection.etat:''),{cache:'no-store'}):null]);
  if(!res.ok||(all&&!all.ok))throw new Error('Alertes indisponibles');
  notificationData=await res.json();
  const totals=all?await all.json():notificationData;
  document.querySelector('#tab-alertes')?.removeAttribute('data-loading');
  ACTIVE_ALERTS=NOTIFICATION_TYPES.flatMap(t=>notificationData[t.id]);
  const section=document.querySelector('#tab-alertes');
  if(!section.dataset.notificationsBound){
    section.dataset.notificationsBound='true';
    section.addEventListener('click',async event=>{
      const button=event.target.closest('button');if(!button||!section.contains(button))return;
      if(button.dataset.alertSort){
        const type=button.dataset.alertSort,col=button.dataset.alertCol,current=alertSort[type];
        alertSort[type]={col,dir:current?.col===col?-current.dir:1};
        renderAlertTables();
        section.querySelector(`[data-alert-sort="${type}"][data-alert-col="${CSS.escape(col)}"]`)?.focus();
        return;
      }
      if(button.dataset.open){openDossier(button.dataset.open);return;}
      if(button.dataset.decide){
        const alert=ACTIVE_ALERTS.find(a=>a.key===button.dataset.decide);if(!alert)return;
        openDecisionPanel({alert:{key:alert.key,person:{id:alert.salarieId,prenom:alert.prenom,nom:alert.nom},joursRestants:alert.joursRestants,decision:alert.decision,echeance:alert.echeance,retard:alert.retard},role:DATA.role,trigger:button,
          onDone:()=>buildAlertes().then(()=>section.querySelector(`[data-decide="${CSS.escape(alert.key)}"]`)?.focus()).catch(error=>message(error.message))});
        return;
      }
      if(button.id==='alert-reset')alertSelection={type:'',urgence:'',etat:'a-traiter'};
      else if(button.hasAttribute('data-notification-etat'))alertSelection.etat=button.dataset.notificationEtat;
      else if(button.hasAttribute('data-notification-type'))alertSelection.type=button.dataset.notificationType;
      else if(button.hasAttribute('data-notification-urgency'))alertSelection.urgence=button.dataset.notificationUrgency;
      else return;
      const selector=button.id?'#'+button.id:button.hasAttribute('data-notification-etat')?`[data-notification-etat="${alertSelection.etat}"]`:button.hasAttribute('data-notification-type')?`[data-notification-type="${alertSelection.type}"]`:`[data-notification-urgency="${alertSelection.urgence}"]`;
      try{await buildAlertes();section.querySelector(selector)?.focus({preventScroll:true});}catch(error){message(error.message);}
    });
  }
  document.querySelector('#alert-date-subtitle').textContent=`Alertes actives au ${fmt(notificationData.dateCalcul)}, calculées à la demande depuis les données salariés`;
  const manager=document.querySelector('#alert-manager-notice');manager.hidden=DATA.role!=='MANAGER';
  manager.innerHTML=icon('lock')+'<span>Vue MANAGER — seules les alertes de votre équipe directe sont affichées, hors vos propres alertes.</span>';
  document.querySelector('#alert-urgency-summary').innerHTML=[{id:'',label:'Alertes actives',range:'Dans votre périmètre',css:''},...NOTIFICATION_BANDS].map(b=>`<button type="button" class="alert-urgency-tile" data-notification-urgency="${b.id}" aria-pressed="${alertSelection.urgence===b.id}"><span class="alert-tile-label">${b.css?`<span class="alert-status-dot ${b.css}" aria-hidden="true"></span>`:''}${b.label}</span><strong>${b.id?totals.compteurs[b.id]:totals.compteurs.total}</strong><span class="muted small">${b.range}</span></button>`).join('');
  document.querySelector('#alert-type-filters').innerHTML='<span class="small muted">Type d’alerte</span>'+[{id:'',label:'Tous les types'},...NOTIFICATION_TYPES].map(t=>`<button type="button" class="notification-type" data-notification-type="${t.id}" aria-pressed="${alertSelection.type===t.id}">${escape(t.label)} <span>${t.id?totals.compteurs.parType[t.id]:totals.compteurs.total}</span></button>`).join('');
  // Suivi des décisions (fins de CDD, de stage et de période d'essai) : filtres explicites et légende des états.
  let etatBox=document.querySelector('#alert-etat-filters');
  if(!etatBox){etatBox=document.createElement('section');etatBox.id='alert-etat-filters';etatBox.className='card follow-panel';etatBox.setAttribute('aria-labelledby','follow-panel-title');document.querySelector('#alert-type-filters').after(etatBox);}
  const parEtat=notificationData.compteurs.parEtat||{aTraiter:0,enRetard:0,traitees:0};
  const etats=[['a-traiter','À traiter','clock','Sans décision ou en attente de la RH',parEtat.aTraiter,''],['en-retard','En retard','alert','Date limite de décision dépassée',parEtat.enRetard||0,'is-late'],['traitees','Traitées','checkCircle','Décision validée, fiche mise à jour',parEtat.traitees,'is-done'],['','Toutes','list','Toutes les échéances à suivre',parEtat.aTraiter+parEtat.traitees,'']];
  etatBox.innerHTML=`<header class="follow-panel-head"><div><h2 id="follow-panel-title">Suivi des décisions</h2><p class="muted small">Fins de CDD, de stage et de période d’essai : le manager propose une décision, la RH la valide et la fiche est mise à jour. Les anniversaires d’ancienneté sont une simple information.</p></div>
    <ul class="follow-legend" aria-label="États du suivi"><li><span class="status-pill is-warning">À décider</span></li><li><span class="status-pill is-info">En attente de la RH</span></li><li><span class="status-pill is-error">En retard</span></li><li><span class="status-pill is-success">Traitée</span></li></ul></header>
    <div class="follow-filters" role="group" aria-label="Filtrer par suivi">${etats.map(([id,label,iconName,hint,n,tone])=>`<button type="button" class="follow-filter ${tone}" data-notification-etat="${id}" aria-pressed="${alertSelection.etat===id}">${icon(iconName)}<span class="follow-filter-text"><strong>${label}</strong><small>${hint}</small></span><span class="follow-filter-count">${n}</span></button>`).join('')}</div>`;
  const anomalies=document.querySelector('#alert-anomalies');anomalies.hidden=!notificationData.anomalies.length;
  anomalies.textContent=notificationData.anomalies.length?`Classification à vérifier : ${notificationData.anomalies.map(a=>`${a.prenom} ${a.nom}`).join(', ')}. La fin d’essai ne peut pas être calculée.`:'';
  const common=['Urgence','Salarié','Équipe'];
  const columns={finContrat:[...common,'Contrat','Date de fin','Jalon franchi','Jours','Suivi'],periodeEssai:[...common,'Catégorie','Embauche','Durée','Fin d’essai','Jours','Suivi'],anciennete:[...common,'Embauche','Palier','Anniversaire','Jours']};
  const cell=value=>`<td>${escape(String(value??'Non renseigné'))}</td>`;
  renderAlertTables=()=>{
  document.querySelector('#alert-tables').innerHTML=NOTIFICATION_TYPES.map(t=>{
    const rows=sortedAlerts(t.id,notificationData[t.id]);
    // L'ancienneté n'a pas de suivi : son tableau n'apparaît qu'avec « À traiter » ou « Toutes ».
    const hidden=(alertSelection.type&&alertSelection.type!==t.id)||(t.id==='anciennete'&&['en-retard','traitees'].includes(alertSelection.etat));
    return `<section class="card notification-table-card" data-notification-table="${t.id}" ${hidden?'hidden':''}><div class="notification-table-heading">${icon(t.icon)}<div><h2>${escape(t.label)} <span class="muted">· ${rows.length}</span></h2><p class="muted small">${escape(t.description)}${t.id==='anciennete'?' · information, sans décision à prendre':''}</p></div></div><div class="table-scroll"><table><caption class="alert-sr-only">${escape(t.label)}</caption><thead><tr>${columns[t.id].map(c=>{const sort=alertSort[t.id],active=sort?.col===c,state=active?(sort.dir===1?'asc':'desc'):'';return `<th scope="col"${c==='Suivi'?' class="notification-follow-col"':''} aria-sort="${active?(sort.dir===1?'ascending':'descending'):'none'}"><button type="button" class="sort-header" data-alert-sort="${t.id}" data-alert-col="${escape(c)}" data-state="${state}" title="Trier par ${escape(c.toLowerCase())}">${c}<span class="sort-indicator" aria-hidden="true"></span></button></th>`;}).join('')}</tr></thead><tbody>${rows.length?rows.map(a=>{
      const b=NOTIFICATION_BANDS.find(b=>b.id===a.urgence),d=a.details;
      const commonCells=`<td><span class="notification-urgency ${b.css}"><span class="alert-status-dot ${b.css}" aria-hidden="true"></span>${b.label}</span></td><td><button type="button" class="notification-employee" data-open="${escape(a.salarieId)}">${escape(a.prenom)} ${escape(a.nom)}</button><span class="muted small notification-poste">${escape(a.poste)}</span></td>${cell(a.equipe)}`;
      const specific=t.id==='finContrat'?cell(d.typeContrat)+cell(fmt(a.dateEcheance))+`<td><span class="notification-milestones">${['J-60','J-30','J-15'].map(j=>`<span class="${j===d.jalonFranchi?'active':''}" ${j===d.jalonFranchi?'aria-label="Jalon franchi '+j+'"':''}>${j}</span>`).join('')}</span></td>`:t.id==='periodeEssai'?cell(d.categorie)+cell(fmt(d.dateEmbauche))+cell('+'+d.dureeMois+' mois')+cell(fmt(a.dateEcheance)):cell(fmt(d.dateEmbauche))+cell(d.palierAnnees+(d.palierAnnees===1?' an':' ans'))+cell(fmt(a.dateEcheance));
      // Suivi : état de la décision et bouton « Décider » (ou « Voir » si rien n'est possible pour ce profil).
      const label=a.etat==='done'?'Voir':a.etat==='proposed'&&DATA.role==='RH_ADMIN'?'Valider':a.etat==='proposed'?'Voir':'Décider';
      // Lot 3 : date limite de décision (rouge si dépassée) ; échéance traitée : décision et date.
      const limit=a.echeance?.decideBy&&a.etat!=='done'?`<span class="notification-deadline ${a.retard?'is-late':''}">${icon(a.retard?'alertCircle':'clock')}Décider avant le ${escape(fmt(a.echeance.decideBy))}</span>`
        :a.etat==='done'&&a.decision?.decidedAt?`<span class="notification-deadline">${icon('checkCircle')}Décidée le ${escape(fmt(String(a.decision.decidedAt).slice(0,10)))}</span>`:'';
      const follow=t.id==='anciennete'?'':`<td class="notification-follow-cell"><div class="notification-follow">${decisionBadge(a.decision,a.retard)}${limit}<button type="button" class="${label==='Voir'?'secondary':'primary'} notification-decide" data-decide="${escape(a.key)}" aria-label="${label} : ${escape(a.prenom)} ${escape(a.nom)}">${label}</button></div></td>`;
      return `<tr>${commonCells}${specific}<td class="notification-days ${b.css}">${a.joursRestants===0?'Aujourd’hui':'J-'+a.joursRestants}</td>${follow}</tr>`;
    }).join(''):`<tr><td colspan="${columns[t.id].length}" class="notification-empty">Aucune alerte active pour cette sélection.</td></tr>`}</tbody></table></div></section>`;
  }).join('');
  };
  renderAlertTables();
  // La cloche et l'identité sont rendues par le bandeau commun (navigation.js) ;
  // la cloche demande ici l'ouverture des alertes rouges.
  if(!window.__synapseAlertsBound){
    window.__synapseAlertsBound=true;
    window.addEventListener('synapse-open-alerts',event=>{alertSelection={type:'',urgence:event.detail?.urgence||'rouge'};document.querySelector('[data-tab="alertes"]')?.click();buildAlertes().catch(e=>message(e.message));});
  }
}

// ---- 8.3 Génération de documents ----
function canGenerateDocument(){return canManageRh();}
function bindDocumentDownloads(container){
  container.querySelectorAll('[data-ged-download]').forEach(button=>{
    button.onclick=async()=>{
      button.disabled=true;
      try{
        const res=await fetch('/api/ged/download',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({docId:button.dataset.gedDownload})});
        if(!res.ok){const error=await res.json().catch(()=>({}));throw new Error(error.error||'Le téléchargement a échoué.');}
        const blob=await res.blob();
        const url=URL.createObjectURL(blob);
        const link=document.createElement('a');
        const stored=GED_DOCS.find(doc=>doc.docId===button.dataset.gedDownload);
        link.href=url;link.download=safeFileName(button.dataset.filename||stored?.filename||'document.pdf');
        document.body.append(link);link.click();link.remove();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
      }catch(error){message(error instanceof TypeError?'Le téléchargement a échoué. Vérifiez votre connexion puis réessayez.':error.message||'Le téléchargement a échoué.');}
      finally{button.disabled=false;}
    };
  });
}
function openDocumentTemplate(id) {
  if (currentView === 'adp' && ADP_WORKSPACE) { ADP_WORKSPACE.openGenerate(id); return; }
  if (currentView !== 'adp') {
    const query = new URLSearchParams({ view: 'adp', employee: id, population: DATA.population || 'courants' });
    location.assign('core-rh.html?' + query + '#documents');
    return;
  }
  const select = document.querySelector('#doc-collab');
  if (select.disabled) return;
  select.value = id;
  select.dispatchEvent(new Event('change'));
  document.querySelector('[data-tab="documents"]').click();
  document.querySelector('#doc-modele').focus();
}

function buildDocuments(){
  const sel=document.querySelector('#doc-collab');
  sel.innerHTML='<option value="">— Collaborateur —</option>'+[...SCOPE].sort((a,b)=>`${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`,'fr')).map(e=>`<option value="${escape(e.id)}">${escape(e.prenom)} ${escape(e.nom)} — ${escape(e.intitule_poste)}</option>`).join('');
  const clearPreview=()=>{const preview=document.querySelector('#doc-preview');preview.hidden=true;preview.innerHTML='';};
  const generate = document.querySelector('#doc-generate');
  // « Générer et archiver » reste désactivé tant qu’aucun collaborateur n’est choisi.
  const syncGenerate=()=>{generate.disabled=!canGenerateDocument()||!sel.value;document.querySelector('#doc-generate-help').hidden=!canGenerateDocument()||Boolean(sel.value);};
  sel.addEventListener('change',()=>{clearPreview();renderArchives();syncGenerate();});
  // Catalogue complet des modèles, rangés par familles ; ceux qui ne s'appliquent pas au contrat choisi sont masqués.
  const modelSel=document.querySelector('#doc-modele');
  const fillModels=()=>{
    const person=DATA.collaborateurs.find(c=>c.id===sel.value);
    const current=modelSel.value;
    modelSel.innerHTML=TEMPLATE_GROUPS.map(([group,list])=>`<optgroup label="${escape(group)}">${list.map(([id,label,,applies])=>{const off=person&&!applies(person);return `<option value="${id}"${off?' hidden disabled':''}>${escape(label)}</option>`;}).join('')}</optgroup>`).join('');
    const keep=[...modelSel.options].find(o=>o.value===current&&!o.disabled)||[...modelSel.options].find(o=>!o.disabled);
    if(keep)modelSel.value=keep.value;
    modelSel.dispatchEvent(new Event('ss:refresh'));
    renderTemplateInfo();
  };
  const renderTemplateInfo=()=>{
    const t=TEMPLATES.find(x=>x.id===modelSel.value);
    const box=document.querySelector('#doc-template-info');
    if(!t){box.innerHTML='';return;}
    const person=DATA.collaborateurs.find(c=>c.id===sel.value);
    box.innerHTML=`<div class="doc-template-card"><span class="doc-template-tag">${escape(t.group)}</span><div><strong>${escape(t.label)}</strong><p>${escape(t.description)}</p>${person?`<p class="muted small">Prérempli pour ${escape(person.prenom)} ${escape(person.nom)} : ${escape(person.intitule_poste||'poste non renseigné')}, ${escape(person.type_contrat||'contrat non renseigné')}. Classé dans son dossier, rubrique adaptée.</p>`:'<p class="muted small">Choisissez un collaborateur pour préremplir le document.</p>'}</div></div>
      <p class="doc-template-count muted small">${TEMPLATES.length} modèles disponibles · ${TEMPLATE_GROUPS.map(([g,l])=>`${escape(g)} (${l.length})`).join(' · ')}</p>`;
  };
  fillModels();
  sel.addEventListener('change',fillModels);
  modelSel.addEventListener('change',renderTemplateInfo);
  document.querySelector('#doc-modele').addEventListener('change',clearPreview);
  enhanceSelect(document.querySelector('#doc-modele'),{labelledBy:'doc-modele-label'});
  generate.disabled = !canGenerateDocument();
  const notice=document.querySelector('#doc-access-notice');
  notice.hidden=canGenerateDocument();
  notice.textContent=DATA.demo&&!sandboxWritable()?'Le mode Démo est en lecture seule.':DATA.role!=='RH_ADMIN'?'La génération et l’archivage des documents sont réservés au service RH.':'';
  generate.addEventListener('click',generateDoc);
  sel.value = new URLSearchParams(location.search).get('employee') || '';
  fillModels();
  syncGenerate();
  renderArchives();
}
async function generateDoc(){
  if(!canGenerateDocument()){message('La génération nécessite une connexion RH, hors mode Démo et Proxy.');return;}
  const id=document.querySelector('#doc-collab').value;
  const modele=document.querySelector('#doc-modele').value;
  if(!id){message('Sélectionnez un collaborateur.');return;}
  const e=DATA.collaborateurs.find(c=>c.id===id);
  if(!e){message('Collaborateur introuvable.');return;}
  const generate=document.querySelector('#doc-generate');
  const employeeSelect=document.querySelector('#doc-collab');
  const modelSelect=document.querySelector('#doc-modele');
  generate.disabled=true;
  employeeSelect.disabled=true;modelSelect.disabled=true;
  generate.querySelector('.button-label').textContent='Génération en cours…';
  const preview=document.querySelector('#doc-preview');
  preview.hidden=false;
  preview.innerHTML=`<div class="doc-page"><p class="muted">Génération du PDF en cours…</p></div>`;
  try{
    const res=await fetch('/api/ged/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empId:id,modele,userId:DATA.connectedUserId})});
    if(!res.ok){
      const err=await res.json().catch(()=>({}));
      if(res.status===404&&err.error==='Route GED inconnue.')throw new Error('Le service PDF n’est pas encore chargé. Redémarrez l’application puis réessayez.');
      throw new Error(err.error||'La génération a échoué.');
    }
    const result=await res.json();
    if(!result.success||!result.doc?.docId||!result.doc.filename)throw new Error('Le serveur n’a pas confirmé l’archivage du document.');
    preview.innerHTML=`<div class="doc-page doc-ready"><span class="doc-ready-icon" aria-hidden="true">${icon('checkCircle')}</span><div class="doc-ready-body"><h3>Votre PDF est prêt</h3><p class="doc-ready-file">${icon('file')}<span>${escape(result.doc.filename)}</span></p><p>Enregistré dans le dossier de ${escape(e.prenom)} ${escape(e.nom)}.</p>
      <div class="doc-ready-actions"><button type="button" class="button-primary" data-ged-download="${escape(result.doc.docId)}" data-filename="${escape(result.doc.filename)}">${icon('download')}<span class="button-label">Télécharger le PDF</span></button><button type="button" class="button-secondary" id="doc-open-dossier">${icon('folder')}<span class="button-label">Voir dans le dossier</span></button><button type="button" class="button-secondary" id="doc-send-email" ${result.emailAvailable?'':'disabled'}>${icon('mail')}<span class="button-label">Envoyer par e-mail</span></button><button type="button" class="button-secondary doc-ready-again" id="doc-generate-again">${icon('plus')}<span class="button-label">Générer un autre document</span></button></div>
      <p class="muted small doc-ready-note" id="doc-email-status" role="status">${icon('info')}<span>${result.emailAvailable?'Le PDF sera envoyé à l’adresse e-mail du dossier du collaborateur.':'L’envoi par e-mail est indisponible dans cet environnement.'}</span></p></div></div>`;
    preview.hidden=false;
    bindDocumentDownloads(preview);
    preview.querySelector('#doc-open-dossier').onclick=()=>openDossier(id,'documents');
    preview.querySelector('#doc-generate-again').onclick=()=>{preview.hidden=true;preview.innerHTML='';document.querySelector('#doc-modele-menu .select-trigger')?.focus();};
    const sendEmail=preview.querySelector('#doc-send-email');
    const emailStatus=preview.querySelector('#doc-email-status');
    sendEmail.onclick=async()=>{
      sendEmail.disabled=true;
      emailStatus.lastElementChild.textContent='Envoi en cours…';
      try{
        const response=await fetch('/api/ged/email',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({docId:result.doc.docId})});
        const emailResult=await response.json();
        if(!response.ok||!emailResult.success)throw new Error(emailResult.error||'Impossible de confirmer l’envoi.');
        emailStatus.lastElementChild.textContent='Envoi accepté par le service de messagerie.';
      }catch(error){
        emailStatus.lastElementChild.textContent=error instanceof TypeError||error instanceof SyntaxError?'Impossible de confirmer l’envoi. Réessayez.':error.message;
        sendEmail.disabled=false;
      }
    };
    message(`« ${result.doc.filename} » généré et archivé dans le dossier de ${e.prenom} ${e.nom}.`);
    await renderArchives();
    if(SELECTED_ID===id&&currentView==='adp'){renderDetail();refreshGedCompleteness().catch(()=>{});}
  }catch(err){
    preview.hidden=true;
    message(err instanceof TypeError?'La génération a échoué. Vérifiez votre connexion puis réessayez.':err.message||'La génération a échoué.');
  }finally{
    generate.disabled=!canGenerateDocument()||!employeeSelect.value;
    employeeSelect.disabled=false;modelSelect.disabled=false;
    generate.querySelector('.button-label').textContent='Générer et archiver';
  }
}
async function renderArchives(){
  const box=document.querySelector('#doc-archives');
  const id=document.querySelector('#doc-collab').value;
  if(!id){box.innerHTML='';return;}
  box.innerHTML='<p class="muted small">Chargement des documents archivés…</p>';
  try{
    const res=await fetch('/api/ged/list',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empId:id,userId:DATA.connectedUserId})});
    if(!res.ok){box.innerHTML='<p class="muted small">Impossible de charger les documents archivés.</p>';return;}
    const data=await res.json();
    if(document.querySelector('#doc-collab').value!==id)return;
    const generated=(data.documents||[]).filter(d=>d.generatedModele&&!d.deleted);
    if(!generated.length){box.innerHTML='';return;}
    box.innerHTML=`<h4>Documents générés pour ce collaborateur</h4>`+generated.map(d=>{
      const label=templateLabel(d.generatedModele);
      return `<div class="doc-row"><span class="doc-row-icon">${icon('file')}</span><span>${escape(d.filename)}</span><small>${escape(label)} · ${fmt(d.dateDepot)}</small><button type="button" class="icon-button" data-ged-download="${escape(d.docId)}" data-filename="${escape(d.filename)}" aria-label="Télécharger ${escape(d.filename)}">${icon('download')}</button></div>`;
    }).join('');
    bindDocumentDownloads(box);
  }catch{
    box.innerHTML='<p class="muted small">Impossible de charger les documents archivés.</p>';
  }
}

// ---- 8.4 Organigramme dynamique ----
let organization, organizationRoot, organizationExpanded;
let organizationZoom=1;
let organizationSearchTarget=null;
let organizationRenderFrame=0;
let organizationLayoutObserver=null;
let cleanupOrganizationProfile=()=>{};
let organizationZoomTarget=1,organizationZoomFrame=0,organizationZoomAnimation=null,organizationMotionFrame=0;
const organizationMotionAllowed=()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function updateOrganizationZoomControls(){
  document.querySelector('#orga-zoom-level').textContent=Math.round(organizationZoom*100)+' %';
  document.querySelector('#orga-zoom-out').disabled=organizationZoomTarget<=.35;
  document.querySelector('#orga-zoom-in').disabled=organizationZoomTarget>=1.4;
}
function setOrganizationZoom(value,pointer=null){
  const canvas=document.querySelector('#orga-tree'),root=canvas.querySelector('.org-root');if(!root)return;
  organizationZoomTarget=Math.max(.35,Math.min(1.4,value));
  const cards=[...canvas.querySelectorAll('[data-org-person]')];
  let focus=document.activeElement?.closest('[data-org-person]')||canvas.querySelector('.is-centered')||canvas.querySelector('.is-me')||cards[0];
  if(pointer)focus=cards.reduce((best,card)=>{
    const rect=card.getBoundingClientRect(),distance=Math.hypot(rect.left+rect.width/2-pointer.x,rect.top+rect.height/2-pointer.y);
    return !best||distance<best.distance?{card,distance}:best;
  },null)?.card||focus;
  const popover=document.querySelector('#organization-profile-popover');if(popover?.matches(':popover-open'))popover.hidePopover();
  organizationZoomAnimation={from:organizationZoom,to:organizationZoomTarget,start:performance.now(),focus};
  const step=now=>{
    const state=organizationZoomAnimation;if(!state||!root.isConnected){organizationZoomFrame=0;return;}
    const progress=organizationMotionAllowed()?Math.min(1,(now-state.start)/160):1;
    const before=state.focus?.isConnected?state.focus.getBoundingClientRect():null;
    organizationZoom=state.from+(state.to-state.from)*(1-Math.pow(1-progress,3));root.style.zoom=organizationZoom;
    if(before){
      const after=state.focus.getBoundingClientRect(),scale=canvas.getBoundingClientRect().width/canvas.offsetWidth||1;
      canvas.scrollLeft+=(after.left-before.left)/scale;canvas.scrollTop+=(after.top-before.top)/scale;
    }
    updateOrganizationZoomControls();
    if(progress<1)organizationZoomFrame=requestAnimationFrame(step);
    else{organizationZoomAnimation=null;organizationZoomFrame=0;drawOrganizationConnections(root);}
  };
  if(!organizationZoomFrame)organizationZoomFrame=requestAnimationFrame(step);
}
function animateOrganizationChange(previous,tree){
  if(!organizationMotionAllowed())return;
  const root=tree.querySelector('.org-root');if(!root)return;
  for(const card of root.querySelectorAll('[data-org-person]')){
    const before=previous.get(card.dataset.orgPerson),after=card.getBoundingClientRect();
    const scale=after.width/card.offsetWidth||1;
    const dx=before?Math.max(-240,Math.min(240,before.left-after.left))/scale:0;
    const dy=before?Math.max(-240,Math.min(240,before.top-after.top))/scale:8;
    if(before&&Math.abs(dx)<.5&&Math.abs(dy)<.5)continue;
    card.animate([{transform:`translate(${dx}px,${dy}px)`,opacity:before?1:0},{transform:'none',opacity:1}],{duration:190,easing:'cubic-bezier(.2,.7,.3,1)'});
  }
  const until=performance.now()+210;
  const redraw=now=>{
    if(!root.isConnected){organizationMotionFrame=0;return;}
    drawOrganizationConnections(root);
    if(now<until)organizationMotionFrame=requestAnimationFrame(redraw);else organizationMotionFrame=0;
  };
  cancelAnimationFrame(organizationMotionFrame);drawOrganizationConnections(root);organizationMotionFrame=requestAnimationFrame(redraw);
}
document.addEventListener('keydown',event=>{
  if(!(event.ctrlKey||event.metaKey)||document.querySelector('#tab-organigramme')?.hidden||!organization)return;
  const key=event.key;
  if(!['+','=','-','_','0'].includes(key))return;
  event.preventDefault();
  setOrganizationZoom(key==='0'?1:organizationZoomTarget+(key==='+'||key==='='?0.1:-0.1));
});
function resetOrganization(){
  organizationSearchTarget=null;
  document.querySelector('#orga-filter-service').value='';
  document.querySelector('#orga-person').value='';
  document.querySelector('#orga-search-status').textContent='';
  const initial=organization.myTeam(DATA.connectedUserId);
  organizationRoot=initial.root;
  organizationExpanded=initial.expanded;
  renderOrganigramme();
}
function focusOrganizationPerson(id){
  const person=organization.byId.get(id);if(!person)return;
  document.querySelector('#orga-filter-service').value='';
  document.querySelector('#orga-person').value=`${person.prenom} ${person.nom} (${person.id})`;
  document.querySelector('#orga-search-status').textContent='';
  const initial=organization.initial(id);
  organizationRoot=initial.root;organizationExpanded=initial.expanded;organizationSearchTarget=id;
  renderOrganigramme();
  // Faire tenir le N+1, la personne et le premier rang de son équipe dans la vue.
  requestAnimationFrame(()=>{
    if(organizationSearchTarget!==id)return;
    const canvas=document.querySelector('#orga-tree');
    const cards=new Map([...canvas.querySelectorAll('[data-org-person]')].map(card=>[card.dataset.orgPerson,card]));
    const current=cards.get(id);if(!current)return;
    const parent=cards.get(organization.parent(id)?.id)||current;
    const below=organization.children(id).map(p=>cards.get(p.id)).filter(Boolean);
    const root=canvas.querySelector('.org-root');
    const top=card=>{let result=0;for(let node=card;node&&node!==root;node=node.offsetParent)result+=node.offsetTop;return result;};
    const scale=root.getBoundingClientRect().width/root.offsetWidth||1;
    const bottom=below.length?Math.min(...below.map(card=>top(card)+card.offsetHeight)):top(current)+current.offsetHeight;
    const height=(bottom-top(parent))*scale,available=canvas.getBoundingClientRect().height-56;
    if(height>available&&available>0){
      organizationZoom=Math.max(.35,Math.floor(organizationZoom*available/height*100)/100);
      renderOrganigramme();
    }
  });
}

let positionsView=null;
async function buildPositions(){
  if(!canOpenTab('positions'))return;
  const notice=document.querySelector('#positions-notice');
  document.querySelector('#positions-count').textContent='Chargement des positions…';
  let registry=null;
  try{
    const response=await fetch('/api/positions',{cache:'no-store'});
    if(response.status===401){location.replace('index.html');return;}
    if(!response.ok)throw new Error('Service indisponible');
    const data=await response.json();
    if(data.schemaVersion!==2)throw new Error('PositionsUpgradeRequired');
    if(!Array.isArray(data.positions)||(!data.positions.length&&DATA.organigramme?.length)||!data.positions.every(position=>typeof position.id==='string'&&Array.isArray(position.occupantIds)))throw new Error('Référentiel invalide');
    registry=data.positions;
  }catch(error){
    notice.querySelector('p').textContent=error.message==='PositionsUpgradeRequired'?'Le serveur doit être redémarré pour appliquer le nouveau regroupement des postes. Les positions restent consultables.':'Les positions sont affichées en consultation à partir des collaborateurs. Le service d’enregistrement est indisponible ; les capacités et affectations enregistrées ne peuvent pas être chargées.';
    notice.querySelector('button').onclick=()=>location.reload();
  }
  notice.hidden=registry!==null;
  positionsView?.destroy?.();
  positionsView=renderPositionsTree({serviceSelect:document.querySelector('#positions-service'),canvas:document.querySelector('#positions-tree'),input:document.querySelector('#positions-search'),status:document.querySelector('#positions-count'),people:DATA.organigramme||[],details:DATA.collaborateurs,services:DATA.services,connectedUserId:DATA.connectedUserId,onPerson:openOrganizationProfile,registry,canEdit:registry!==null&&canManageRh(),focusPositionId:new URLSearchParams(location.search).get('position')});
  // Plein écran, comme l'organigramme.
  const positionsExpand=document.querySelector('#positions-expand');
  const setPositionsExpanded=expanded=>{document.documentElement.classList.toggle('positions-maximized',expanded);positionsExpand.setAttribute('aria-expanded',String(expanded));const text=expanded?'Réduire les positions':'Agrandir les positions';positionsExpand.title=text;positionsExpand.setAttribute('aria-label',text);positionsExpand.querySelector('svg').innerHTML=expanded?'<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>':'<path d="M14 4h6v6m0-6-7 7M10 20H4v-6m0 6 7-7"/>';positionsView?.refresh();};
  positionsExpand.onclick=()=>setPositionsExpanded(!document.documentElement.classList.contains('positions-maximized'));
  if(!positionsExpand.dataset.bound){positionsExpand.dataset.bound='true';document.addEventListener('keydown',event=>{if(event.key==='Escape'&&document.documentElement.classList.contains('positions-maximized')){setPositionsExpanded(false);positionsExpand.focus();}});document.addEventListener('click',event=>{const tab=event.target.closest('[data-tab]');if(tab&&tab.dataset.tab!=='positions')setPositionsExpanded(false);});}
  // Export Excel : une ligne par occupant, une ligne par poste à pourvoir (périmètre accessible au profil).
  document.querySelector('#positions-export').onclick=()=>{
    const model=positionsView?.model;if(!model)return;
    const columns=[{label:'Position'},{label:'Intitulé de la position'},{label:'Service'},{label:'Type'},{label:'Position supérieure'},{label:'Intitulé de la position supérieure'},{label:'Capacité cible (ETP)',type:'number'},{label:'ETP occupés',type:'number'},{label:'Matricule'},{label:'Nom'},{label:'Prénom'},{label:'Intitulé de l’occupant'},{label:'Type de contrat'},{label:'Quotité (ETP)',type:'number'},{label:'Début d’affectation',type:'date'},{label:'Fin d’affectation',type:'date'}];
    const rows=[];
    for(const position of [...model.positions].sort((a,b)=>a.id.localeCompare(b.id))){
      const parent=model.byId.get(position.parentId);
      const base=[position.id,position.title,position.service,position.kind==='collective'?'Collective':'Individuelle',parent?.id||'',parent?.title||'',position.capacityFte??null,Math.round(position.fte*100)/100];
      if(!position.occupants.length)rows.push([...base,'','','','Poste à pourvoir','',null,'','']);
      for(const person of position.occupants){const detail=model.authorized.get(person.id),assignment=position.assignments?.[person.id]||{};rows.push([...base,person.id,person.nom,person.prenom,person.intitule_poste||'',detail?.type_contrat||'',typeof detail?.taux_temps_travail==='number'?detail.taux_temps_travail:null,assignment.startDate||'',assignment.endDate||'']);}
    }
    const blob=buildXlsx([{name:'Positions',columns,rows},{name:'Informations',filter:false,columns:[{label:'Paramètre'},{label:'Valeur'}],rows:[['Exporté le',fmt(TODAY)],['Positions',String(model.positions.length)],['Postes à pourvoir',String(model.positions.filter(p=>!p.occupants.length).length)],['Périmètre','Positions accessibles au profil connecté']]}]);
    const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`Synapse360-positions-${TODAY}.xlsx`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  };
}
function buildOrganigramme(){
  organization=createOrganization(DATA.organigramme || []);
  const sel=document.querySelector('#orga-filter-service');
  const services=[...new Set((DATA.organigramme || []).map(e=>e.code_service))];
  sel.innerHTML='<option value="">Tous les services</option>'+services.map(s=>`<option value="${escape(s)}">${escape(DATA.services[s]||s)}</option>`).join('');
  document.querySelector('#orga-my-team').onclick=resetOrganization;
  sel.onchange=()=>{
    organizationSearchTarget=null;
    document.querySelector('#orga-person').value='';
    document.querySelector('#orga-search-status').textContent='';
    if(!sel.value){resetOrganization();return;}
    const selected=organization.serviceView(sel.value);
    organizationExpanded=new Set(selected.visible);
    renderOrganigramme();
  };
  const people=DATA.organigramme||[];
  const label=e=>`${e.prenom} ${e.nom} (${e.id})`;
  const input=document.querySelector('#orga-person'),suggestions=document.querySelector('#orga-people');
  let matches=[],active=-1;
  const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('fr');
  const close=()=>{suggestions.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');active=-1;};
  const choose=target=>{
    if(!target)return;
    input.value=label(target);close();document.querySelector('#orga-search-status').textContent='';
    const initial=organization.initial(target.id),expanded=new Set(initial.root===target.id?[]:[initial.root]);
    const unchanged=organizationSearchTarget===target.id&&organizationRoot===initial.root&&organizationExpanded.size===expanded.size&&[...expanded].every(id=>organizationExpanded.has(id))&&!document.querySelector('#orga-filter-service').value;
    document.querySelector('#orga-filter-service').value='';
    if(!unchanged){organizationSearchTarget=target.id;organizationRoot=initial.root;organizationExpanded=expanded;renderOrganigramme();}
    input.focus({preventScroll:true});
  };
  input.oninput=()=>{
    const tokens=normalize(input.value.trim()).split(/\s+/).filter(Boolean);active=-1;input.removeAttribute('aria-activedescendant');
    const haystack=e=>normalize(`${e.prenom} ${e.nom} ${e.id} ${e.intitule_poste||''} ${DATA.services[e.code_service]||e.code_service||''}`);
    const byName=e=>tokens.every(token=>normalize(`${e.prenom} ${e.nom} ${e.id}`).includes(token));
    matches=tokens.length?people.filter(e=>tokens.every(token=>haystack(e).includes(token))).sort((a,b)=>Number(byName(b))-Number(byName(a))||`${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`,'fr')):[];
    const serviceHits=tokens.length?services.filter(code=>tokens.every(token=>normalize(DATA.services[code]||code).includes(token))):[];
    suggestions.replaceChildren();
    document.querySelector('#orga-search-status').textContent=tokens.length&&!matches.length&&!serviceHits.length?'Aucun résultat.':'';
    for(const code of serviceHits){
      const button=document.createElement('button');button.type='button';button.tabIndex=-1;button.setAttribute('role','option');button.setAttribute('aria-selected','false');button.id='org-suggestion-service-'+code;
      const name=document.createElement('span'),info=document.createElement('small');name.textContent=`Afficher le service ${DATA.services[code]||code}`;info.textContent=`${people.filter(e=>e.code_service===code).length} personnes`;button.append(name,info);
      button.onclick=()=>{input.value='';close();sel.value=code;sel.onchange();};suggestions.append(button);
    }
    for(const [index,person] of matches.slice(0,12).entries()){
      const button=document.createElement('button');button.type='button';button.id='org-suggestion-'+index;button.tabIndex=-1;button.setAttribute('role','option');button.setAttribute('aria-selected','false');
      const name=document.createElement('span'),job=document.createElement('small');name.textContent=`${person.prenom} ${person.nom}`;name.className='person';job.textContent=[person.intitule_poste,DATA.services[person.code_service]||person.code_service].filter(Boolean).join(' · ');job.setAttribute('data-i18n-ignore','');button.append(name,job);button.onclick=()=>choose(person);suggestions.append(button);
    }
    suggestions.hidden=!tokens.length||!suggestions.children.length;input.setAttribute('aria-expanded',String(!suggestions.hidden));
  };
  input.onkeydown=event=>{
    if(event.key==='Escape'){close();return;}
    if(!['ArrowDown','ArrowUp'].includes(event.key)||suggestions.hidden)return;
    event.preventDefault();const buttons=[...suggestions.children];active=(active+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;
    buttons.forEach((button,index)=>button.setAttribute('aria-selected',String(index===active)));
    input.setAttribute('aria-activedescendant',buttons[active].id);buttons[active].scrollIntoView({block:'nearest'});
  };
  document.querySelector('#orga-search-form').onsubmit=event=>{event.preventDefault();const buttons=[...suggestions.children];if(active>=0&&buttons[active]){buttons[active].click();return;}if(buttons.length===1)buttons[0].click();};
  if(!input.dataset.outsideBound){input.dataset.outsideBound='true';document.addEventListener('click',event=>{if(!event.target.closest('#orga-search-form'))close();});}
  const zoom=delta=>setOrganizationZoom(organizationZoomTarget+delta);
  document.querySelector('#orga-zoom-out').onclick=()=>zoom(-0.1);
  document.querySelector('#orga-zoom-in').onclick=()=>zoom(0.1);
  const canvas=document.querySelector('#orga-tree');
  if(!canvas.dataset.wheelZoom){
    canvas.dataset.wheelZoom='true';
    canvas.addEventListener('wheel',event=>{
      if(!event.deltaY)return;
      event.preventDefault();
      const unit=event.deltaMode===1?16:event.deltaMode===2?canvas.clientHeight:1;
      const delta=Math.max(-200,Math.min(200,event.deltaY*unit));
      setOrganizationZoom(organizationZoomTarget*Math.exp(-delta/600),{x:event.clientX,y:event.clientY});
    },{passive:false});
  }
  let drag=null,dragFrame=0;
  const applyDrag=()=>{dragFrame=0;if(drag){canvas.scrollLeft=drag.left;canvas.scrollTop=drag.top;}};
  canvas.onpointerdown=e=>{
    if(e.button!==0 || e.target.closest('button,a,input,select,[data-org-person]'))return;
    cancelAnimationFrame(organizationZoomFrame);organizationZoomFrame=0;organizationZoomAnimation=null;organizationZoomTarget=organizationZoom;updateOrganizationZoomControls();
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,startLeft:canvas.scrollLeft,startTop:canvas.scrollTop,left:canvas.scrollLeft,top:canvas.scrollTop,scale:canvas.getBoundingClientRect().width/canvas.offsetWidth||1};
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('is-dragging');
    canvas.focus({preventScroll:true});
  };
  canvas.onpointermove=e=>{
    if(!drag || drag.id!==e.pointerId)return;
    drag.left=drag.startLeft-(e.clientX-drag.x)/drag.scale;
    drag.top=drag.startTop-(e.clientY-drag.y)/drag.scale;
    if(!dragFrame)dragFrame=requestAnimationFrame(applyDrag);
  };
  const stopDrag=()=>{cancelAnimationFrame(dragFrame);applyDrag();drag=null;canvas.classList.remove('is-dragging');};
  canvas.onpointerup=stopDrag;canvas.onpointercancel=stopDrag;canvas.onlostpointercapture=stopDrag;
  canvas.onkeydown=e=>{
    if(e.target!==canvas)return;
    const directions={ArrowLeft:[-100,0],ArrowRight:[100,0],ArrowUp:[0,-100],ArrowDown:[0,100]};
    if(!directions[e.key])return;
    e.preventDefault();const [left,top]=directions[e.key];canvas.scrollBy({left,top,behavior:organizationMotionAllowed()?'smooth':'auto'});
  };
  resetOrganization();
}
function organizationAnchor(id){
  const card=Array.from(document.querySelectorAll('#orga-tree [data-org-person]')).find(person=>person.dataset.orgPerson===id);
  if(!card)return null;
  const rect=card.getBoundingClientRect();
  return {id,left:rect.left,top:rect.top};
}
function renderOrganigramme(anchor=null){
  cancelAnimationFrame(organizationZoomFrame);organizationZoomFrame=0;organizationZoomAnimation=null;organizationZoomTarget=organizationZoom;
  cancelAnimationFrame(organizationMotionFrame);organizationMotionFrame=0;
  const previous=new Map([...document.querySelectorAll('#orga-tree [data-org-person]')].filter(card=>card.getBoundingClientRect().width).map(card=>[card.dataset.orgPerson,card.getBoundingClientRect()]));
  document.querySelectorAll('#orga-tree [data-org-person]').forEach(card=>card.getAnimations().forEach(animation=>animation.cancel()));
  const openProfile=document.querySelector('#organization-profile-popover');if(openProfile?.matches(':popover-open'))openProfile.hidePopover();
  const svc=document.querySelector('#orga-filter-service').value;
  const serviceView=svc?organization.serviceView(svc):null;
  const visited=new Set();
  function node(id){
    const e=organization.byId.get(id);
    if(!e||visited.has(id))return '';
    visited.add(id);
    const allChildren=organization.children(id).filter(person=>!serviceView||serviceView.visible.has(person.id));
    const children=organizationSearchTarget && id===organizationRoot && id!==organizationSearchTarget
      ? allChildren.filter(person=>person.id===organizationSearchTarget) : allChildren;
    const expanded=organizationExpanded.has(id);
    const hiddenBranches=children.length<allChildren.length;
    const side=expanded?children.filter(person=>organization.isSideReport(person)):[];
    const below=children.filter(person=>!side.includes(person));
    const own=id===DATA.connectedUserId;
    const manager=organization.parent(id);
    return `<li class="org-branch"><div class="org-manager-row"><article data-org-person="${escape(id)}" class="org-person ${own?'is-me':''} ${id===organizationSearchTarget?'is-centered':''} ${svc&&svc!==e.code_service?'is-muted':''}">
      ${manager?`<button type="button" class="org-arrow org-arrow-up" data-org-up="${escape(id)}" aria-label="Afficher ou masquer le responsable de ${escape(e.prenom)} ${escape(e.nom)}" title="Afficher ou masquer le responsable"><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4.5 9.5 3.5-3.5 3.5 3.5"/></svg></button>`:''}
      <span class="org-avatar has-art" aria-hidden="true">${avatarOf(id,44)}</span>
      ${own?'<span class="org-you">Vous</span>':''}
      <div class="org-person-heading"><button type="button" class="org-person-name" data-org-focus="${escape(id)}" aria-label="Centrer l’organigramme sur ${escape(e.prenom)} ${escape(e.nom)}">${escape(e.prenom)} ${escape(e.nom)}</button><button type="button" class="org-record-button" data-org-profile="${escape(id)}" aria-haspopup="dialog" aria-label="Consulter la fiche de ${escape(e.prenom)} ${escape(e.nom)}" title="Consulter la fiche de ${escape(e.prenom)} ${escape(e.nom)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="2"/><path d="M5.5 16c.5-3 5.5-3 6 0M14 9h4M14 13h4M14 16h3"/></svg></button></div>
      <span class="org-job">${escape(e.intitule_poste||'Poste non renseigné')}</span>
      <span class="org-service">${escape(DATA.services[e.code_service]||e.code_service||'')}</span>
      ${children.length?`<button type="button" class="org-arrow org-arrow-down" data-org-toggle="${escape(id)}" data-org-reveal="${hiddenBranches}" aria-expanded="${expanded}" aria-controls="org-children-${escape(id)}" aria-label="${expanded&&!hiddenBranches?'Replier':'Déplier'} l’équipe de ${escape(e.prenom)} ${escape(e.nom)}" title="${expanded&&!hiddenBranches?'Replier l’équipe':'Déplier l’équipe'}"><svg viewBox="0 0 16 16" fill="none" aria-hidden="true" class="${expanded&&!hiddenBranches?'is-expanded':''}"><path d="m4.5 6.5 3.5 3.5 3.5-3.5"/></svg></button>`:''}
    ${organization.descendants(id).size?`<span class="org-branch-count" data-org-count="${escape(id)}"></span>`:''}
    </article>${side.length?`<ul class="org-side-reports" ${!below.length?`id="org-children-${escape(id)}"`:""}>${side.map(c=>node(c.id)).join('')}</ul>`:''}</div>${below.length?`<ul id="org-children-${escape(id)}" ${expanded?'':'hidden'}>${expanded?organization.childColumns(below).map(column=>column.stack?`<li class="org-leaf-stack"><ul class="org-leaf-list">${column.people.map(c=>node(c.id)).join('')}</ul></li>`:column.people.map(c=>node(c.id)).join('')).join(''):''}</ul>`:''}</li>`;

  }
  const root=organization.byId.get(organizationRoot);
  const tree=document.querySelector('#orga-tree');
  const roots=serviceView?serviceView.roots:(root?[root.id]:[]);
  tree.innerHTML=roots.length?`<ul class="org-root">${roots.map(node).join('')}</ul>`:'<p class="muted">Aucun collaborateur.</p>';
  tree.querySelectorAll('[data-org-count]').forEach(counter=>{
    const id=counter.dataset.orgCount;
    const descendants=organization.descendants(id);
    const branch=counter.closest('.org-branch');
    const shown=Array.from(branch.querySelectorAll('[data-org-person]')).filter(card=>descendants.has(card.dataset.orgPerson)).length;
    const label=`${shown} personne${shown===1?'':'s'} dépliée${shown===1?'':'s'} sur ${descendants.size} dans l’équipe complète (hors responsable)`;
    counter.textContent=`${shown}/${descendants.size}`;counter.title=label;counter.setAttribute('aria-label',label);
  });
  const rootElement=tree.querySelector('.org-root');
  if(rootElement)rootElement.style.zoom=organizationZoom;
  updateOrganizationZoomControls();
  organizationLayoutObserver?.disconnect();
  if(rootElement){
    organizationLayoutObserver=new ResizeObserver(()=>drawOrganizationConnections(rootElement));
    organizationLayoutObserver.observe(rootElement);organizationLayoutObserver.observe(tree);
  }
  cancelAnimationFrame(organizationRenderFrame);
  organizationRenderFrame=requestAnimationFrame(()=>{
    if(rootElement)drawOrganizationConnections(rootElement);
    const cards=Array.from(tree.querySelectorAll('[data-org-person]'));
    const scale=tree.getBoundingClientRect().width/tree.offsetWidth || 1;
    if(anchor){
      const card=cards.find(person=>person.dataset.orgPerson===anchor.id);
      if(card){
        const rect=card.getBoundingClientRect();
        tree.scrollLeft+=(rect.left-anchor.left)/scale;
        tree.scrollTop+=(rect.top-anchor.top)/scale;
        // Quand un ancêtre disparaît, garder aussi la carte en place aux bords du canevas.
        for(let pass=0;pass<2;pass++){
          const remaining=card.getBoundingClientRect();
          const dx=(remaining.left-anchor.left)/scale,dy=(remaining.top-anchor.top)/scale;
          if(Math.abs(dx)<0.5&&Math.abs(dy)<0.5)break;
          if(rootElement){
            if(dx<-.5)rootElement.style.marginLeft=(parseFloat(rootElement.style.marginLeft)||0)-dx/organizationZoom+'px';
            if(dx>.5)rootElement.style.marginRight=(parseFloat(rootElement.style.marginRight)||0)+dx/organizationZoom+'px';
            if(dy<-.5)rootElement.style.marginTop=(parseFloat(rootElement.style.marginTop)||0)-dy/organizationZoom+'px';
            if(dy>.5)rootElement.style.marginBottom=(parseFloat(rootElement.style.marginBottom)||0)+dy/organizationZoom+'px';
          }
          const adjusted=card.getBoundingClientRect();
          tree.scrollLeft+=(adjusted.left-anchor.left)/scale;
          tree.scrollTop+=(adjusted.top-anchor.top)/scale;
        }
      }
      animateOrganizationChange(previous,tree);return;
    }
    const target=(organizationSearchTarget?cards.find(card=>card.dataset.orgPerson===organizationSearchTarget):tree.querySelector('.is-me')) || tree.querySelector('.org-person');
    if(target) tree.scrollLeft+=(target.getBoundingClientRect().left-tree.getBoundingClientRect().left-(tree.getBoundingClientRect().width-target.getBoundingClientRect().width)/2)/scale;
    const firstCard=tree.querySelector('.org-person');
    if(firstCard)tree.scrollTop+=(firstCard.getBoundingClientRect().top-tree.getBoundingClientRect().top-28)/scale;
    animateOrganizationChange(previous,tree);
  });
  tree.querySelectorAll('[data-org-profile]').forEach(button=>button.onclick=()=>openOrganizationProfile(button.dataset.orgProfile,button));
  tree.querySelectorAll('[data-org-focus]').forEach(button=>button.onclick=()=>focusOrganizationPerson(button.dataset.orgFocus));
  tree.querySelectorAll('[data-org-person]').forEach(card=>card.onclick=event=>{
    if(event.target.closest('button,a,input,select'))return;
    focusOrganizationPerson(card.dataset.orgPerson);
  });
  tree.querySelectorAll('[data-org-toggle]').forEach(button=>button.onclick=()=>{
    const id=button.dataset.orgToggle;
    const anchor=organizationAnchor(id);
    if(button.dataset.orgReveal==='true'){organizationSearchTarget=null;organizationExpanded.add(id);}
    else organizationExpanded.has(id)?organizationExpanded.delete(id):organizationExpanded.add(id);
    renderOrganigramme(anchor);
    tree.querySelectorAll('[data-org-toggle]').forEach(b=>{if(b.dataset.orgToggle===id)b.focus({preventScroll:true});});
  });
  tree.querySelectorAll('[data-org-up]').forEach(button=>{
    const id=button.dataset.orgUp;
    const manager=organization.parent(id);
    const shown=visited.has(manager.id);
    button.setAttribute('aria-expanded',String(shown));
    button.onclick=()=>{
      const anchor=organizationAnchor(id);
      document.querySelector('#orga-filter-service').value='';
      organizationSearchTarget=null;
      organizationRoot=shown?id:manager.id;
      organizationExpanded.add(organizationRoot);
      renderOrganigramme(anchor);
    };
  });
}

// Tracer uniquement des relations dont les deux cartes sont présentes, en coordonnées locales.
function drawOrganizationConnections(root){
  if(!root.isConnected)return;
  let layer=root.querySelector(':scope > .org-connectors-layer');
  const cards=[...root.querySelectorAll('[data-org-person]')];
  const bounds=root.getBoundingClientRect(),scale=bounds.width/root.offsetWidth||1;
  const rect=card=>{const r=card.getBoundingClientRect();return {left:(r.left-bounds.left)/scale,top:(r.top-bounds.top)/scale,width:r.width/scale,height:r.height/scale};};
  if(!layer){layer=document.createElement('li');layer.className='org-connectors-layer';layer.setAttribute('aria-hidden','true');layer.append(document.createElementNS('http://www.w3.org/2000/svg','svg'));root.prepend(layer);}
  const svg=layer.firstElementChild,viewBox=`0 0 ${root.offsetWidth} ${root.offsetHeight}`;
  if(svg.getAttribute('viewBox')!==viewBox)svg.setAttribute('viewBox',viewBox);
  svg.setAttribute('preserveAspectRatio','none');
  const nodes=cards.map(card=>({
    id:card.dataset.orgPerson,parentId:organization.parent(card.dataset.orgPerson)?.id,
    stackId:card.closest('.org-leaf-list'),sideReport:card.closest('.org-branch').parentElement.classList.contains('org-side-reports'),...rect(card)
  }));
  const paths=new Map([...svg.children].map(path=>[path.dataset.parent,path])),seen=new Set();
  for(const connection of organizationConnections(nodes)){
    const id=connection.parentId;seen.add(id);
    let path=paths.get(id);
    if(!path){path=document.createElementNS('http://www.w3.org/2000/svg','path');path.dataset.parent=id;svg.append(path);}
    path.dataset.children=connection.edges.map(edge=>edge.childId).join(' ');
    if(path.getAttribute('d')!==connection.path)path.setAttribute('d',connection.path);
  }
  for(const [id,path] of paths)if(!seen.has(id))path.remove();
}

// Numéro professionnel cliquable (appel direct depuis un téléphone).
function formatPhone(number){const digits=String(number||'').replace(/\D/g,'');return /^0\d{9}$/.test(digits)?digits.replace(/(\d{2})(?=\d)/g,'$1 '):String(number||'');}
function phoneLink(number){return number?`<a href="tel:${escape(String(number).replace(/[^+\d]/g,''))}">${escape(formatPhone(number))}</a>`:'';}
async function openOrganizationProfile(id,trigger){
  const existing=document.querySelector('#organization-profile-popover');
  if(existing?.dataset.person===id){existing.hidePopover();return;}
  cleanupOrganizationProfile();existing?.remove();
  const panel=document.createElement('div');panel.id='organization-profile-popover';panel.className='organization-profile-popover';panel.dataset.person=id;panel.setAttribute('popover','auto');panel.setAttribute('role','dialog');panel.setAttribute('aria-labelledby','organization-profile-title');panel.setAttribute('aria-label','Fiche annuaire');
  panel.innerHTML='<button type="button" class="profile-bubble-close" aria-label="Fermer la fiche">×</button><div class="profile-bubble-body"><p class="muted" role="status">Chargement…</p></div>';
  document.body.append(panel);trigger.setAttribute('aria-expanded','true');
  function position(){
    if(!trigger.isConnected){panel.hidePopover();return;}
    const anchor=(trigger.closest('[data-org-person]')||trigger).getBoundingClientRect(),rect=panel.getBoundingClientRect();
    const scale=panel.offsetWidth?rect.width/panel.offsetWidth:1;
    const fitsRight=anchor.right+12+rect.width<=window.innerWidth-12;
    const fitsLeft=anchor.left-12-rect.width>=12;
    const left=Math.max(12,Math.min(fitsRight?anchor.right+12:fitsLeft?anchor.left-rect.width-12:anchor.left,window.innerWidth-rect.width-12));
    const preferredTop=fitsRight||fitsLeft?anchor.top:anchor.bottom+8;
    const top=Math.max(12,Math.min(preferredTop,window.innerHeight-rect.height-12));
    panel.style.left=left/scale+'px';panel.style.top=top/scale+'px';
  }
  panel.querySelector('button').onclick=()=>panel.hidePopover();
  const reposition=()=>position();
  let cleaned=false;
  const cleanup=()=>{
    if(cleaned)return;cleaned=true;
    trigger.setAttribute('aria-expanded','false');window.removeEventListener('resize',reposition);document.removeEventListener('scroll',reposition,true);panel.remove();
    if(cleanupOrganizationProfile===cleanup)cleanupOrganizationProfile=()=>{};
  };
  cleanupOrganizationProfile=cleanup;
  panel.addEventListener('toggle',event=>{if(event.newState==='closed')cleanup();});
  panel.showPopover();position();window.addEventListener('resize',reposition);document.addEventListener('scroll',reposition,true);
  try{
    // L’annuaire peut être filtré sur les anciens alors que l’arbre montre les présents.
    // Dans ce cas, récupérer uniquement les coordonnées publiques, jamais le dossier détaillé.
    let professional=DATA.annuaire.find(person=>person.id===id);
    if(!professional){
      const response=await fetch('/api/core/person?'+new URLSearchParams({id,summary:'1'}));
      if(!response.ok)throw new Error('Collaborateur indisponible.');
      professional=(await response.json()).profile;
    }
    if(!panel.isConnected||!trigger.isConnected)return;
    if(!professional)throw new Error('Collaborateur indisponible.');
    const detailed=DATA.role==='COLLABORATEUR'?null:DATA.collaborateurs.find(person=>person.id===id);
    const person=professional,service=DATA.services[person.code_service]||person.code_service||'Non renseigné';
    const manager=organization.parent(id),managerName=manager?[manager.prenom,manager.nom].filter(Boolean).join(' '):'—';
    panel.querySelector('.profile-bubble-body').innerHTML=`<div class="profile-bubble-identity"><span class="reporting-avatar" aria-hidden="true">${escape((person.prenom||'')[0]||'')}${escape((person.nom||'')[0]||'')}</span><div><h3 id="organization-profile-title">${escape(person.prenom)} ${escape(person.nom)}</h3><p>${escape(person.intitule_poste||'Poste non renseigné')}</p></div></div><dl><div><dt>E-mail</dt><dd>${person.email?`<a href="mailto:${escape(person.email)}">${escape(person.email)}</a>`:'Non renseigné'}</dd></div><div><dt>Téléphone</dt><dd>${phoneLink(person.telephone_professionnel)||'Non renseigné'}</dd></div><div><dt>Équipe / service</dt><dd>${escape(service)}</dd></div><div><dt>Manager</dt><dd>${escape(managerName)}</dd></div></dl>`;
    // Lien vers la position : uniquement pour les profils ayant accès à l'onglet Positions (RH, managers sur leur périmètre).
    const positionId=canOpenTab('positions')&&trigger.closest('#orga-tree')?positionsView?.model?.byPerson.get(id):null;
    if(positionId){
      const link=document.createElement('button');link.type='button';link.className='profile-position-link';
      link.textContent=`Voir sa position (${positionId})`;
      link.onclick=()=>{panel.hidePopover();document.querySelector('.core-tabs [data-tab="positions"]').click();requestAnimationFrame(()=>positionsView.focus(positionId));};
      panel.querySelector('.profile-bubble-body').append(link);
    }
    if(DATA.role==='RH_ADMIN'||detailed||person.id===DATA.connectedUserId){
      const query=new URLSearchParams({view:'collaborateurs',person:id,expanded:'1',population:'courants'});
      if(DATA.role==='COLLABORATEUR')query.set('mine','1');
      const link=document.createElement('a');link.className='profile-bubble-full-link';link.href='core-rh.html?'+query+'#dossiers';link.textContent='Voir la fiche complète →';
      if(currentView==='collaborateurs'&&detailed&&DIRECTORY_SCOPE.some(person=>person.id===id))link.onclick=event=>{event.preventDefault();panel.hidePopover();openDossier(id,true);};
      panel.querySelector('.profile-bubble-body').append(link);
    }
    position();
  }catch(error){if(panel.isConnected){panel.querySelector('.profile-bubble-body').textContent=error.message||'Fiche indisponible.';position();}}
}

// ---- 8.5 Tableau de bord effectifs & analytics ----
async function buildAnalytics(){
  if(currentView!=='dashboard'||DATA.role!=='RH_ADMIN')return;
  const button=document.querySelector('#analytics-export'),population=document.querySelector('#bi-population');
  const direction=document.querySelector('#bi-direction'),service=document.querySelector('#bi-service'),contrat=document.querySelector('#bi-contrat'),classification=document.querySelector('#bi-classification'),site=document.querySelector('#bi-site'),sexe=document.querySelector('#bi-sexe');
  const date=document.querySelector('#bi-date'),period=document.querySelector('#bi-period-start'),providers=document.querySelector('#bi-providers'),unitSelect=document.querySelector('#bi-unit'),information=document.querySelector('#bi-selection-info');
  const today=civilToday(),canExport=canManageRh();let complete=true,allPeople=DATA.collaborateurs;
  date.value=today;date.max=today;period.value=today.slice(0,4)+'-01-01';period.max=today;
  document.querySelector('#analytics-export-notice').hidden=canExport;population.disabled=!canExport;
  if(canExport){try{allPeople=(await (ALL_PEOPLE_REQUEST||fetch('/api/core/context?population=tous').then(r=>r.ok?r.json():Promise.reject(Error()))) ).collaborateurs;}catch{complete=false;}}
  const setOptions=(element,values)=>{const label=element.options[0].textContent;element.replaceChildren(new Option(label,''));[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr')).forEach(v=>element.add(new Option(v,v)));};
  setOptions(direction,allPeople.map(p=>p.code_direction));setOptions(service,allPeople.map(p=>p.code_service));setOptions(contrat,allPeople.map(p=>p.type_contrat));setOptions(classification,allPeople.map(p=>p.classification));setOptions(site,allPeople.map(p=>p.code_etablissement));
  population.value='courants';
  for(const option of service.options)if(option.value)option.textContent=DATA.services[option.value]||option.value;
  for(const option of direction.options)if(option.value)option.textContent=directionName(option.value);
  direction.closest('.bi-filter-field').hidden=direction.options.length<2;
  const multi=[mountMultiFilter(population,{required:true,allValue:'tous'}),...[direction,service,contrat,classification,site,sexe].map(select=>mountMultiFilter(select))];
  const values=select=>[...select.selectedOptions].map(option=>option.value).filter(Boolean);
  const number=value=>value==null?'—':new Intl.NumberFormat(globalThis.SynapseI18n?.locale||'fr-FR',{maximumFractionDigits:1}).format(value);
  // Type d’absence : filtre propre à l’onglet Absentéisme (codes à rapprocher du futur module Temps).
  const absenceType=document.querySelector('#abs-type');
  absenceType.replaceChildren(new Option('Tous les types d’absence',''),...Object.entries(ABSENCE_REASONS).map(([code,label])=>new Option(label,code)));
  const absenceFilter=mountMultiFilter(absenceType);let absenceScope=null;
  const byDirection=p=>p.code_direction?directionName(p.code_direction):'Non renseignée';
  const renderAbsences=()=>{absenceFilter.refresh();if(absenceScope)renderAbsenteeism(document.querySelector('#absenteeism-report'),...absenceScope,byDirection,[...absenceType.selectedOptions].map(o=>o.value).filter(Boolean),scopeText(),absenceCompare);};
  absenceType.onchange=renderAbsences;
  // Motif de départ : filtre propre à l’onglet Turnover.
  const exitType=document.querySelector('#to-reason');
  exitType.replaceChildren(new Option('Tous les motifs',''),...[...new Set([...EXIT_REASONS,...allPeople.map(exitReason)])].map(reason=>new Option(reason,reason)));
  const exitFilter=mountMultiFilter(exitType);let turnoverScope=null;
  const renderExits=()=>{exitFilter.refresh();if(turnoverScope)renderTurnover(document.querySelector('#turnover-report'),...turnoverScope,byDirection,[...exitType.selectedOptions].map(o=>o.value).filter(Boolean),scopeText(),turnoverCompare);};
  exitType.onchange=renderExits;
  // Référentiel des positions pour les contrôles « Positions » (indépendant des filtres).
  let positionList=[],positionIssues=null;
  fetch('/api/positions').then(res=>res.ok?res.json():null).then(data=>{if(!data?.positions)return;positionList=data.positions;positionIssues=positionQuality(positionList,allPeople);updateView();}).catch(()=>{});
  // ---- Comparaison de périodes (mêmes filtres, autre période) ----
  const compare=document.querySelector('#bi-compare'),compareOptions=document.querySelector('#bi-compare-options'),compareStart=document.querySelector('#bi-compare-start'),compareEnd=document.querySelector('#bi-compare-end');
  let compareMode='year',turnoverCompare=null,absenceCompare=null,pilotCompare=null;
  const shiftDay=(value,days)=>new Date(Date.parse(value+'T12:00:00Z')+days*86400000).toISOString().slice(0,10);
  const shiftYear=(value,years)=>{const [y,m,d]=value.split('-').map(Number),last=new Date(Date.UTC(y+years,m,0)).getUTCDate();return `${y+years}-${String(m).padStart(2,'0')}-${String(Math.min(d,last)).padStart(2,'0')}`;};
  function compareRange(){
    if(!compare.checked||!period.value||!date.value)return null;
    if(compareMode==='year')return [shiftYear(period.value,-1),shiftYear(date.value,-1)];
    if(compareMode==='previous'){
      // Mois entiers : mêmes nombre de mois juste avant (ex. mars → février) ; sinon même nombre de jours.
      const months=(Number(date.value.slice(0,4))*12+Number(date.value.slice(5,7)))-(Number(period.value.slice(0,4))*12+Number(period.value.slice(5,7)))+1;
      if(period.value.endsWith('-01')&&shiftDay(date.value,1).endsWith('-01'))return [addCalendarMonths(period.value,-months),shiftDay(period.value,-1)];
      const days=Math.round((Date.parse(date.value)-Date.parse(period.value))/86400000);
      return [shiftDay(period.value,-days-1),shiftDay(period.value,-1)];
    }
    return compareStart.value&&compareEnd.value&&compareStart.value<=compareEnd.value&&compareEnd.value<=today?[compareStart.value,compareEnd.value]:null;
  }
  function syncCompare(){
    compareOptions.hidden=!compare.checked||activeTab==='egalite';
    compareOptions.querySelectorAll('[data-compare]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.compare===compareMode)));
    const range=compareRange();
    if(compareMode!=='custom'&&range)[compareStart.value,compareEnd.value]=range;
    compareStart.max=today;compareEnd.max=today;
    document.querySelector('#bi-compare-note').textContent=!compare.checked?'':range?'Les filtres de population et d’organisation s’appliquent aux deux périodes.':'Choisissez une période de comparaison valide (début avant la fin, au plus tard aujourd’hui).';
  }
  compare.onchange=()=>{syncCompare();updateSummary();requestUpdate();};
  compareOptions.querySelectorAll('[data-compare]').forEach(button=>button.onclick=()=>{compareMode=button.dataset.compare;syncCompare();updateSummary();requestUpdate();});
  for(const input of [compareStart,compareEnd])input.onchange=()=>{compareMode='custom';syncCompare();updateSummary();requestUpdate();};
  function setDelta(id,current,previous,format,options){
    const strong=document.getElementById(id),old=strong.parentElement.querySelector(':scope > .kpi-delta'),html=deltaBadge(current,previous,format,options);
    if(old)old.remove();
    if(html)strong.insertAdjacentHTML('afterend',html);
  }
  // ---- Panneau latéral des filtres ----
  const drawer=document.querySelector('#bi-filters'),veil=document.querySelector('#bi-drawer-veil'),openFilters=document.querySelector('#bi-filter-open');
  function setDrawer(open){
    drawer.hidden=!open;veil.hidden=!open;openFilters.setAttribute('aria-expanded',String(open));document.body.classList.toggle('bi-drawer-open',open);
    if(open)(drawer.querySelector('.bi-pills button[aria-pressed="true"]')||drawer.querySelector('button'))?.focus();else openFilters.focus();
  }
  openFilters.onclick=()=>setDrawer(true);veil.onclick=()=>setDrawer(false);
  document.querySelector('#bi-drawer-close').onclick=()=>setDrawer(false);document.querySelector('#bi-drawer-apply').onclick=()=>setDrawer(false);
  drawer.addEventListener('keydown',event=>{
    if(event.key==='Escape'){let menuOpen=false;try{menuOpen=Boolean(document.querySelector('.multi-filter-options:popover-open'));}catch{}if(!menuOpen){event.preventDefault();setDrawer(false);}}
    // Garder le focus dans le panneau (fenêtre modale).
    if(event.key==='Tab'){const items=[...drawer.querySelectorAll('button,input,select,[tabindex]:not([tabindex="-1"])')].filter(el=>!el.disabled&&el.offsetParent);if(!items.length)return;const first=items[0],last=items[items.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}
  });
  // Sections calculées à la demande (onglet affiché) et recalcul différé : les boutons réagissent tout de suite.
  const lazySections={},lazyDone=new Set();
  function runLazySection(){const id=activeTabId();if(lazySections[id]&&!lazyDone.has(id)){lazyDone.add(id);lazySections[id]();}}
  const activeTabId=()=>document.querySelector('.core-tabs [role="tab"][aria-selected="true"]')?.dataset.tab;
  let updateTimer=null;
  function requestUpdate(){
    const apply=document.querySelector('#bi-drawer-apply');apply.classList.add('is-busy');apply.textContent='Mise à jour…';
    document.querySelector('#dashboard-common').setAttribute('aria-busy','true');
    clearTimeout(updateTimer);
    updateTimer=setTimeout(()=>requestAnimationFrame(()=>{updateView();apply.classList.remove('is-busy');document.querySelector('#dashboard-common').removeAttribute('aria-busy');}),120);
  }
  // Absences saisies dans Temps & activités : le tableau de bord se met à jour sans recharger la page.
  watchAbsences(()=>updateView());
  function updateView(){
    lazyDone.clear();
    multi.forEach(filter=>filter.refresh());
    button.disabled=true;
    if(!date.value||date.value>today||!period.value||period.value>date.value){information.hidden=false;information.textContent='Vérifiez le début et la fin de période.';document.querySelectorAll('#bi-pay-kpis,#bi-pay-bands,#bi-pay-services,#bi-pay-classifications,#bi-movement-months,#bi-quality,.bar-chart').forEach(el=>el.replaceChildren());for(const id of ['kpi-effectif','kpi-precaire','kpi-anciennete','kpi-age','bi-fte','kpi-payroll','kpi-turnover','kpi-absenteisme','kpi-egalite','bi-pay-coverage','bi-provider-fees','bi-quality-summary'])document.getElementById(id).textContent='—';return;}
    period.max=date.value;
    const filters={population:values(population),direction:values(direction),service:values(service),contrat:values(contrat),classification:values(classification),etablissement:values(site),sexe:values(sexe),includeProviders:providers.checked,periodStart:period.value};
    const report=analyzeWorkforce(allPeople,filters,DATA.services,date.value),summary=report.summary,selected=report.people;
    document.querySelector('#kpi-effectif').textContent=summary.total;
    document.querySelector('#kpi-precaire').textContent=formatIndicator(summary.precariousRate,'%');
    document.querySelector('#kpi-precaire-detail').textContent=`${summary.precarious} sur ${summary.total} personnes · CDD + Stage + Alternance`;
    document.querySelector('#kpi-anciennete').textContent=formatMeanTenure(summary.meanTenure);
    document.querySelector('#kpi-anciennete-detail').textContent=`${summary.tenureCount} dates d’entrée exploitables sur ${summary.total}`;
    document.querySelector('#kpi-age').textContent=formatIndicator(summary.meanAge,'ans');
    document.querySelector('#kpi-age-detail').textContent=`${summary.ageCount} dates de naissance exploitables sur ${summary.total}`;
    document.querySelector('#bi-empty').hidden=summary.total>0;
    // Effectifs : en personnes ou en ETP (prestataires à 0 ETP).
    const etp=document.querySelector('#bi-unit').value==='etp';
    const weight=p=>!etp?1:isAnalyticsProvider(p)?0:typeof p.taux_temps_travail==='number'&&p.taux_temps_travail>0&&p.taux_temps_travail<=1?p.taux_temps_travail:0;
    const round=value=>Math.round(value*10)/10;
    const tallyOf=(list,key)=>{const map=new Map();for(const p of list){const k=key(p);map.set(k,(map.get(k)||0)+weight(p));}return [...map].filter(([,v])=>v>0).map(([k,v])=>[k,round(v)]).sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(String(b[0]),'fr'));};
    const tally=key=>tallyOf(selected,key);
    const totalWeight=round(selected.reduce((sum,p)=>sum+weight(p),0));
    // Comparaison sur les graphiques : mêmes filtres sur la période de comparaison.
    const chartRange=compareRange(),compareReport=chartRange?analyzeWorkforce(allPeople,{...filters,periodStart:chartRange[0]},DATA.services,chartRange[1]):null,previousPeople=compareReport?.people||[];
    const shortPeriod=(start,end)=>{const month=value=>new Intl.DateTimeFormat(globalThis.SynapseI18n?.locale||'fr-FR',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));return start.slice(0,7)===end.slice(0,7)?month(start):start.slice(5)==='01-01'&&start.slice(0,4)===end.slice(0,4)?start.slice(0,4)+(end.slice(5)==='12-31'?'':` (au ${fmt(end).slice(0,5)})`):`${month(start)} – ${month(end)}`;};
    const compareStack=key=>compareReport?{entries:tallyOf(previousPeople,key),total:round(previousPeople.reduce((sum,p)=>sum+weight(p),0)),label:shortPeriod(...chartRange),current:shortPeriod(period.value,date.value)}:null;
    const compareMap=key=>compareReport?new Map(tallyOf(previousPeople,key)):null;
    const dirOf=p=>p.code_direction?directionName(p.code_direction):'Non renseignée';
    // CDC §8.5 : répartition et ancienneté « par service » ; la direction regroupe les 29 services en 7 (choix mémorisé).
    const svcOf=p=>{if(!p.code_service)return 'Non renseigné';const v=DATA.services?.[p.code_service];return (typeof v==='string'?v:v?.label)||p.code_service;};
    const orgOf=p=>biOrgLevel==='service'?svcOf(p):dirOf(p);
    document.querySelectorAll('[data-bi-org]').forEach(button=>{button.setAttribute('aria-pressed',String(button.dataset.biOrg===biOrgLevel));button.onclick=()=>{if(biOrgLevel===button.dataset.biOrg)return;biOrgLevel=button.dataset.biOrg;try{localStorage.setItem('synapse-bi-org',biOrgLevel);}catch{}updateView();};});
    document.querySelectorAll('[data-bi-org-title]').forEach(title=>{title.textContent=`${title.dataset.biOrgTitle} ${biOrgLevel==='service'?'service':'direction'}`;});
    // Ancienneté moyenne par direction (même calcul que par service : présents à la fin de période).
    const tenureByDirection=list=>{const m=new Map();for(const p of list){if(!/^\d{4}-\d{2}-\d{2}$/.test(p.date_embauche||'')||p.date_embauche>date.value)continue;const d=(Date.parse(date.value)-Date.parse(p.date_embauche))/86400000,k=orgOf(p),e=m.get(k)||{d:0,n:0};e.d+=d;e.n++;m.set(k,e);}return [...m].sort((a,b)=>a[0].localeCompare(b[0],'fr')).map(([k,e])=>[k,e.d/e.n/365.25,e.n]);};
    const worktime=p=>isAnalyticsProvider(p)?'Prestataires':typeof p.taux_temps_travail!=='number'?'Non renseigné':p.taux_temps_travail<1?'Temps partiel':'Temps plein';
    document.querySelector('#analytics-unit-note').hidden=!etp;
    document.querySelector('#chart-contrats').innerHTML=stackChart(tally(p=>p.type_contrat||'Non renseigné'),totalWeight,'contract',compareStack(p=>p.type_contrat||'Non renseigné'));
    document.querySelector('#chart-worktime').innerHTML=stackChart(tally(worktime),totalWeight,'worktime',compareStack(worktime));
    document.querySelector('#chart-services').innerHTML=barChart(tally(orgOf),'',totalWeight,biOrgLevel,compareMap(orgOf));
    const ageWeights=new Map(summary.ageSexBands.map(([label])=>[label,{femme:0,homme:0}]));
    for(const p of selected){const years=analyticsAge(p.date_naissance,date.value),sex=analyticsSex(p);if(years==null||sex==='inconnu')continue;const band=ageWeights.get(`${Math.floor(years/5)*5}–${Math.floor(years/5)*5+4} ans`);if(band)band[sex]+=weight(p);}
    let previousAges=null;
    if(compareReport){const weights=new Map([...ageWeights.keys()].map(label=>[label,{femme:0,homme:0}]));for(const p of previousPeople){const years=analyticsAge(p.date_naissance,chartRange[1]),sex=analyticsSex(p);if(years==null||sex==='inconnu')continue;const band=weights.get(`${Math.floor(years/5)*5}–${Math.floor(years/5)*5+4} ans`);if(band)band[sex]+=weight(p);}previousAges=[...weights].map(([label,v])=>[label,round(v.femme),round(v.homme)]);}
    document.querySelector('#chart-ages').innerHTML=ageHistogram([...ageWeights].map(([label,v])=>[label,round(v.femme),round(v.homme)]),previousAges)+(previousAges?`<p class="muted small age-ghost-note"><i></i>Contour pointillé : ${escape(shortPeriod(...chartRange))}</p>`:'');
    document.querySelector('#chart-ages-missing').textContent=`${summary.unknownAge} dates de naissance manquantes ou invalides · ${summary.unknownSexAge} personnes avec un âge connu et un sexe non renseigné.`;
    document.querySelector('#chart-anciennete').innerHTML=barChart(tenureByDirection(selected),'ans',0,biOrgLevel,compareReport?new Map(tenureByDirection(previousPeople).map(([label,value])=>[label,value])):null);
    document.querySelector('#chart-classification').innerHTML=barChart(summary.tenureByClassification,'ans',0,'classification',compareReport?new Map(compareReport.summary.tenureByClassification.map(([label,value])=>[label,value])):null);
    document.querySelector('#chart-classification-count').innerHTML=stackChart(tally(p=>p.classification||(isAnalyticsProvider(p)?'Non applicable':'Non renseignée')),totalWeight,'classification',compareStack(p=>p.classification||(isAnalyticsProvider(p)?'Non applicable':'Non renseignée')));
    const serviceRows=[...new Set(selected.map(dirOf))].map(label=>{const list=selected.filter(p=>dirOf(p)===label);const sum=filter=>round(list.filter(filter).reduce((n,p)=>n+weight(p),0));return {label,total:sum(()=>true),femme:sum(p=>analyticsSex(p)==='femme'),homme:sum(p=>analyticsSex(p)==='homme'),inconnu:sum(p=>analyticsSex(p)==='inconnu')};}).filter(row=>row.total).sort((a,b)=>b.total-a.total||a.label.localeCompare(b.label,'fr'));
    // Femmes / hommes par direction : barre coupée en deux (segments cliquables), longueur selon l’effectif.
    const serviceMax=Math.max(...serviceRows.map(row=>row.total),1);
    document.querySelector('#chart-service-detail').innerHTML=serviceRows.length?`<p class="fh-legend"><span><i class="fh-key-f"></i>Femmes</span><span><i class="fh-key-h"></i>Hommes</span></p>${serviceRows.map(row=>`<div class="fh-row"><button type="button" class="bi-category" data-bi-kind="direction" data-bi-key="${escape(row.label)}">${escape(row.label)}</button><div class="fh-bar" style="width:${100*row.total/serviceMax}%">${row.femme?`<span class="f" style="flex:${row.femme}" data-bi-kind="direction" data-bi-key="${escape(row.label)}" data-bi-sex="femme" title="${escape(row.label)} : ${escape(number(row.femme))} femme(s)">${escape(number(row.femme))}</span>`:''}${row.homme?`<span class="h" style="flex:${row.homme}" data-bi-kind="direction" data-bi-key="${escape(row.label)}" data-bi-sex="homme" title="${escape(row.label)} : ${escape(number(row.homme))} homme(s)">${escape(number(row.homme))}</span>`:''}</div><b>${escape(number(row.total))}</b></div>`).join('')}${serviceRows.some(row=>row.inconnu)?'<p class="muted small">Les personnes au sexe non renseigné sont comptées dans le total uniquement.</p>':''}`:'<p class="muted">Aucune donnée disponible.</p>';
    // Sections lourdes (évolution mensuelle, retraites) : calculées seulement quand l’onglet Effectifs est affiché.
    lazySections.analytics=()=>{
    // Évolution mensuelle (36 derniers mois au plus) : effectif fin de mois, entrées et sorties du mois.
    const flowScope=selectAnalyticsPeople(allPeople,{...filters,population:'tous'},date.value);
    const exitDay=p=>p.date_sortie||(['Ancien collaborateur','SORTI'].includes(p.statut_collaborateur)?p.date_fin_contrat:null);
    const monthRows=[];
    for(let month=period.value.slice(0,7);month<=date.value.slice(0,7);){
      const [y,m]=month.split('-').map(Number),last=new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);
      const start=`${month}-01`<period.value?period.value:`${month}-01`,end=last>date.value?date.value:last;
      monthRows.push({start,end,label:new Intl.DateTimeFormat(globalThis.SynapseI18n?.locale||'fr-FR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(month+'-15T12:00:00Z')),short:new Intl.DateTimeFormat(globalThis.SynapseI18n?.locale||'fr-FR',{month:'short',timeZone:'UTC'}).format(new Date(month+'-15T12:00:00Z'))+(month.endsWith('-01')||!monthRows.length?' '+month.slice(2,4):'')});
      month=m===12?`${y+1}-01`:`${y}-${String(m+1).padStart(2,'0')}`;
    }
    const shownMonths=monthRows.slice(-36).map(row=>({...row,total:analyzeWorkforce(allPeople,{...filters,periodStart:row.start},DATA.services,row.end).summary.total,entries:flowScope.filter(p=>p.date_embauche>=row.start&&p.date_embauche<=row.end),exits:flowScope.filter(p=>{const day=exitDay(p);return day&&day>=row.start&&day<=row.end;})}));
    document.querySelector('#chart-headcount-months').innerHTML=headcountChart(shownMonths);
    document.querySelectorAll('[data-hc-month]').forEach(control=>control.onclick=()=>{const row=shownMonths[control.dataset.hcMonth],exits=control.dataset.hcKind==='exits';openAnalyticsPeople(`${exits?'Sorties':'Entrées'} – ${row.label}`,exits?row.exits:row.entries);});
    // Départs à la retraite à 64 ans : par direction, déjà atteints d’ici la fin de l’année puis années suivantes.
    const endYear=Number(date.value.slice(0,4)),retireYears=[1,2,3,4,5].map(n=>endYear+n);
    const retireRows=[...new Set(selected.filter(p=>!isAnalyticsProvider(p)).map(dirOf))].map(label=>{
      const staff=selected.filter(p=>!isAnalyticsProvider(p)&&dirOf(p)===label);
      const birthdayYear=p=>/^\d{4}-/.test(p.date_naissance||'')?Number(p.date_naissance.slice(0,4))+64:null;
      const cells=[staff.filter(p=>birthdayYear(p)!=null&&birthdayYear(p)<=endYear),...retireYears.map(year=>staff.filter(p=>birthdayYear(p)===year))];
      return {label,headcount:staff.length,cells,total:cells.reduce((sum,list)=>sum+list.length,0)};
    }).filter(row=>row.headcount).sort((a,b)=>b.total-a.total||a.label.localeCompare(b.label,'fr'));
    document.querySelector('#chart-retirement').innerHTML=retirementTable(retireRows,retireYears).replace('<th>64 ans ou plus</th>',`<th>64 ans ou plus d’ici fin ${endYear}</th>`);
    document.querySelectorAll('[data-retire-service]').forEach(control=>control.onclick=()=>{const row=retireRows.find(item=>item.label===control.dataset.retireService),index=control.dataset.retireColumn==='64 ans ou plus'?0:retireYears.indexOf(Number(control.dataset.retireColumn))+1;openAnalyticsPeople(`Retraite ${index?control.dataset.retireColumn:`d’ici fin ${endYear}`} – ${row.label}`,row.cells[index]);});
    };
    information.textContent=complete?'':'Chargement incomplet : export désactivé. Rechargez la page.';
    information.hidden=complete;
    document.querySelector('#bi-fte').textContent=number(summary.fte)+' ETP';
    document.querySelector('#bi-fte-detail').textContent=`${summary.fteKnown} taux renseignés · ${summary.fteMissing} taux manquants · Prestataires exclus du calcul ETP.`;
    document.querySelector('#bi-quality-summary').textContent=`${summary.total-summary.quality.issuePeople} dossiers sans signalement sur ${summary.total} · ${summary.quality.errorPeople} avec au moins une erreur · ${summary.quality.issuePeople-summary.quality.errorPeople} uniquement à vérifier.`;
    renderDashboardDetails(report,selected,number,{providers:providers.checked});
    const rateScope=selectPeriodPopulation(selectAnalyticsPeople(allPeople,{...filters,population:'tous'},date.value),filters.population,period.value,date.value);
    // Comparaison : mêmes filtres sur l'autre période ; écarts affichés sous les chiffres.
    syncCompare();
    const range=compareRange(),banner=document.querySelector('#bi-compare-banner');
    document.querySelectorAll('#tab-dashboard-summary .kpi-delta').forEach(element=>element.remove());
    turnoverCompare=absenceCompare=pilotCompare=null;
    if(range){
      const before=analyzeWorkforce(allPeople,{...filters,periodStart:range[0]},DATA.services,range[1]).summary;
      const beforeScope=selectPeriodPopulation(selectAnalyticsPeople(allPeople,{...filters,population:'tous'},range[1]),filters.population,range[0],range[1]);
      setDelta('kpi-effectif',summary.total,before.total,value=>number(value),{digits:0});
      setDelta('bi-fte',summary.fte,before.fte,value=>number(value)+' ETP',{unit:'ETP'});
      setDelta('kpi-precaire',summary.precariousRate,before.precariousRate,value=>formatIndicator(value,'%'),{unit:'pt'});
      setDelta('kpi-anciennete',summary.meanTenure,before.meanTenure,formatMeanTenure,{unit:'an'});
      setDelta('kpi-age',summary.meanAge,before.meanAge,value=>formatIndicator(value,'ans'),{unit:'an'});
      turnoverCompare=absenceCompare={people:beforeScope,start:range[0],end:range[1]};pilotCompare={scope:beforeScope,start:range[0],end:range[1]};
    }
    banner.hidden=!range;
    banner.textContent=range?`Comparaison avec la période du ${fmt(range[0])} au ${fmt(range[1])}, avec les mêmes filtres. La masse salariale n’est pas comparée : l’historique des salaires n’est pas disponible.`:'';
    document.querySelector('#bi-drawer-apply').textContent='Fermer';
    const resultCount=document.querySelector('#bi-result-count');if(resultCount)resultCount.textContent=`${summary.total} personne${summary.total>1?'s':''}`;
    turnoverScope=[rateScope,period.value,date.value];lazySections.turnover=renderExits;
    exportScope={selected,rateScope};
    indicatorValues.precarite=summary.precariousRate;alertData.errors=summary.quality.errorPeople;
    updatePilotTiles(rateScope,period.value,date.value,summary.quality.issuePeople,pilotCompare);
    absenceScope=[rateScope,period.value,date.value];lazySections.absenteisme=renderAbsences;
    updateSummary();
    const groups=[...new Set(QUALITY_CHECKS.map(c=>c.category))];
    document.querySelector('#bi-quality-warnings').innerHTML=summary.classificationWarnings.map(text=>`<p class="positions-notice quality-warning"><strong>Référentiel :</strong> ${escape(text)}</p>`).join('');
    // Personnes ou positions trouvées, affichées sous chaque contrôle (5 premières, puis « et N autres »).
    const foundList=items=>items.length?`<small class="quality-found">${items.slice(0,5).map(item=>escape(item)).join(' · ')}${items.length>5?` · et ${items.length-5} autre${items.length-5>1?'s':''}`:''}</small>`:'';
    const everyoneById=new Map(allPeople.map(p=>[p.id,p])),serviceName=code=>DATA.services[code]||code||'—';
    const activeTeam=id=>allPeople.filter(p=>p.id_manager===id&&!['Ancien collaborateur','SORTI'].includes(p.statut_collaborateur));
    function describeFound(key,id){
      const p=everyoneById.get(id);if(!p)return null;
      const name=`${p.prenom} ${p.nom}`,job=p.intitule_poste||'poste non renseigné',manager=everyoneById.get(p.id_manager);
      if(key==='teamTooLarge')return `${name} (${job}, ${activeTeam(id).length} collaborateurs directs)`;
      if(key==='singleReport')return `${name} (${job})`;
      if(key==='managerOtherService'){const services=[...new Set(activeTeam(id).map(m=>serviceName(m.code_service)))];return `${name} (${job} : service ${serviceName(p.code_service)}, équipe ${services.join(', ')})`;}
      if(key==='unusualReportingLine')return `${name} (${job}, rattaché·e à ${manager?manager.intitule_poste||manager.prenom+' '+manager.nom:'—'})`;
      if(key==='aboveManagerSalary')return `${name} (${job}, manager : ${manager?manager.intitule_poste:'—'})`;
      if(key==='formerWithAccess')return `${name} (sorti·e, profil ${p.role==='RH_ADMIN'?'RH':'Manager'})`;
      if(key==='contractEndedStillPresent')return `${name} (${p.type_contrat||'contrat'} terminé le ${fmt(p.date_fin_contrat)})`;
      if(key==='worktimeRegimeMismatch'||key==='executiveOnForfait')return `${name} (${job}, ${[p.regime_temps_travail,p.eligible_rtt?'RTT '+p.eligible_rtt:'',p.heures_hebdomadaires_contractuelles?p.heures_hebdomadaires_contractuelles+' h':'',p.forfait_jours_annuel?p.forfait_jours_annuel+' j':''].filter(Boolean).join(' · ')})`;
      if(key==='salaryFarFromGrid')return `${name} (${job}, niveau ${p.niveau_grille_interne})`;
      return `${name} (${job})`;
    }
    const positionGroup=positionIssues?`<details class="quality-group"${POSITION_CHECKS.some(c=>positionIssues[c.key].length)?' open':''}><summary><span>Positions</span><span class="muted small">${POSITION_CHECKS.reduce((n,c)=>n+positionIssues[c.key].length,0)} position(s) signalée(s) · toutes positions</span></summary><ul>${POSITION_CHECKS.map(c=>`<li class="${positionIssues[c.key].length?'':'is-empty'}"><button type="button" class="bi-category" data-position-quality="${c.key}"${positionIssues[c.key].length?'':' disabled'}><span class="quality-level is-${c.level}">${c.level==='erreur'?'Erreur':'À vérifier'}</span><span class="quality-text"><span class="quality-label">${escape(c.label)}</span>${foundList(positionIssues[c.key].map(id=>positionList.find(pos=>pos.id===id)).filter(Boolean).map(pos=>`${pos.title} (${pos.id})`))}</span><strong>${positionIssues[c.key].length}</strong></button></li>`).join('')}</ul></details>`:'';
    document.querySelector('#bi-quality').innerHTML=positionGroup+groups.map(group=>{const checks=QUALITY_CHECKS.filter(c=>c.category===group),found=checks.reduce((n,c)=>n+summary.quality[c.key],0);
    lazySections['data-quality']=()=>{
    // Score de qualité (dossiers sans signalement) et évolution sur 6 fins de mois, même périmètre.
    const scoreOf=report=>report.summary.total?100*(report.summary.total-report.summary.quality.issuePeople)/report.summary.total:null;
    const scoreMonths=[5,4,3,2,1,0].map(back=>{const end=back?new Date(Date.UTC(+date.value.slice(0,4),+date.value.slice(5,7)-back,0)).toISOString().slice(0,10):date.value;return {end,score:scoreOf(analyzeWorkforce(allPeople,{...filters,periodStart:end.slice(0,8)+'01'},DATA.services,end))};});
    const scoreNow=scoreOf(report),scoreValues=scoreMonths.map(m=>m.score??0),scoreLow=Math.min(...scoreValues)-5,scoreHigh=Math.max(...scoreValues)+5;
    document.querySelector('#bi-quality-score').innerHTML=`<div class="quality-score"><div><span>Score de qualité</span><b>${scoreNow==null?'—':escape(formatIndicator(scoreNow,'%'))}</b><small>des dossiers sans aucun signalement</small></div><div class="quality-trend"><svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><polyline points="${scoreMonths.map((m,i)=>`${i*20},${40-40*((m.score??0)-scoreLow)/(scoreHigh-scoreLow||1)}`).join(' ')}" vector-effect="non-scaling-stroke"/></svg><span class="quality-trend-labels">${scoreMonths.map(m=>`<i>${escape(new Intl.DateTimeFormat(globalThis.SynapseI18n?.locale||'fr-FR',{month:'short',timeZone:'UTC'}).format(new Date(m.end+'T12:00:00Z')))}<br>${m.score==null?'—':escape(formatIndicator(m.score,'%'))}</i>`).join('')}</span></div></div>`;
    };
    // Export Excel des anomalies : une ligne par contrôle et par personne.
    const qualityById=new Map(allPeople.map(p=>[p.id,p]));
    setChartData(document.querySelector('#bi-quality'),{title:'Anomalies de données',columns:[{label:'Catégorie'},{label:'Niveau'},{label:'Contrôle'},{label:'Matricule'},{label:'Nom'},{label:'Prénom'},{label:'Poste'},{label:'Service'},{label:'Rubrique à corriger'},{label:'Gestionnaire'}],
      rows:QUALITY_CHECKS.flatMap(check=>(summary.qualityPeople[check.key]||[]).map(id=>{const p=qualityById.get(id)||{};return [check.category,check.level==='erreur'?'Erreur':'À vérifier',check.label,id,p.nom||'',p.prenom||'',p.intitule_poste||'',DATA.services[p.code_service]||p.code_service||'',qualitySection(check)==='identity'?'Identité':'Contrat et rattachement',''];})),
      note:'Colonne « Gestionnaire » laissée vide pour répartir le traitement des anomalies.'});
      return `<details class="quality-group"${found?' open':''}><summary><span>${escape(group)}</span><span class="muted small">${found?found+' signalement(s)':'Aucun signalement'}</span></summary><ul>${checks.map(c=>`<li class="${summary.quality[c.key]?'':'is-empty'}"><button type="button" class="bi-category" data-quality="${c.key}"${summary.quality[c.key]?'':' disabled'}><span class="quality-level is-${c.level}">${c.level==='erreur'?'Erreur':'À vérifier'}</span><span class="quality-text"><span class="quality-label">${escape(c.label)}</span>${foundList((summary.qualityPeople[c.key]||[]).map(id=>describeFound(c.key,id)).filter(Boolean))}</span><strong>${summary.quality[c.key]}</strong></button></li>`).join('')}</ul></details>`;}).join('');
    document.querySelectorAll('[data-position-quality]').forEach(control=>control.onclick=()=>openPositionsList(control.querySelector('.quality-label').textContent,positionList.filter(pos=>positionIssues[control.dataset.positionQuality].includes(pos.id)),allPeople));
    document.querySelectorAll('[data-quality]').forEach(control=>control.onclick=()=>{
      const ids=summary.qualityPeople[control.dataset.quality]||[];
      const check=QUALITY_CHECKS.find(c=>c.key===control.dataset.quality);
      openAnalyticsPeople(control.querySelector('.quality-label').textContent,selected.filter(p=>ids.includes(p.id)),{fixSection:qualitySection(check)});
    });
    const qs=new URLSearchParams({date:date.value,debut:period.value,prestataires:providers.checked?'1':'0'});
    for(const key of ['population','direction','service','contrat','classification','etablissement','sexe'])for(const value of filters[key])qs.append(key,value);
    button.disabled=!canExport||!complete;button.onclick=()=>downloadReport(button,'/api/adp/analytics.pdf?'+qs,'Synapse360-analyse-RH.pdf');
    presentationQuery=qs;
    document.querySelectorAll('[data-bi-kind]').forEach(control=>control.onclick=()=>{
      const key=control.dataset.biKey,kind=control.dataset.biKind;
      const people=selected.filter(p=>kind==='direction'?dirOf(p)===key:kind==='service'?svcOf(p)===key:kind==='worktime'?(isAnalyticsProvider(p)?'Prestataires':typeof p.taux_temps_travail!=='number'?'Non renseigné':p.taux_temps_travail<1?'Temps partiel':'Temps plein')===key:kind==='contract'?(p.type_contrat||'Non renseigné')===key:kind==='classification'?(p.classification||(p.type_contrat==='Freelance'?'Non applicable':'Non renseignée'))===key:kind==='age'?(()=>{const age=analyticsAge(p.date_naissance,date.value);return age!=null&&`${Math.floor(age/5)*5}–${Math.floor(age/5)*5+4} ans`===key&&(!control.dataset.biSex||analyticsSex(p)===control.dataset.biSex);})():(DATA.services[p.code_service]||p.code_service||'Non renseigné')===key);
      const sex=control.dataset.biSex;
      openAnalyticsPeople(sex&&kind!=='age'?`${key} – ${sex==='femme'?'femmes':'hommes'}`:key,sex&&kind!=='age'?people.filter(p=>analyticsSex(p)===sex):people);
    });
    runLazySection();
  }
  // Périodes prédéfinies ; une saisie manuelle des dates passe en « Personnalisée ».
  const preset=document.querySelector('#bi-preset');
  const nextDay=value=>new Date(Date.parse(value+'T12:00:00Z')+86400000).toISOString().slice(0,10);
  function applyPreset(){
    const year=Number(today.slice(0,4)),month=Number(today.slice(5,7));
    const ranges={annee:[`${year}-01-01`,today],'12mois':[nextDay(addCalendarMonths(today,-12)),today],trimestre:[`${year}-${String(Math.floor((month-1)/3)*3+1).padStart(2,'0')}-01`,today],'annee-precedente':[`${year-1}-01-01`,`${year-1}-12-31`]};
    if(ranges[preset.value])[period.value,date.value]=ranges[preset.value];
  }
  preset.onchange=()=>{applyPreset();syncCompare();updateSummary();requestUpdate();};
  // Périodes prédéfinies en boutons (la liste déroulante reste la source de vérité).
  const presetPills=document.querySelector('#bi-preset-pills');
  presetPills.replaceChildren(...[...preset.options].map(option=>{const button=document.createElement('button');button.type='button';button.dataset.preset=option.value;button.textContent=option.textContent;return button;}));
  presetPills.onclick=event=>{const button=event.target.closest('[data-preset]');if(!button)return;preset.value=button.dataset.preset;preset.dispatchEvent(new Event('change'));};
  for(const element of [population,direction,service,contrat,classification,site,sexe,providers,unitSelect])element.onchange=()=>{multi.forEach(filter=>filter.refresh());requestUpdate();};
  for(const element of [date,period])element.onchange=()=>{preset.value='perso';syncCompare();updateSummary();requestUpdate();};
  buildEqualityFilters(allPeople,today);

  // Synthèse : tuiles de pilotage (turnover, absentéisme, index égalité) et compteur d'anomalies.
  let pilotToken=0;
  const percent=value=>value==null?'—':new Intl.NumberFormat(globalThis.SynapseI18n?.locale||'fr-FR',{maximumFractionDigits:2}).format(value)+' %';
  // Index légal : dernière année civile complète à la fin de période.
  const legalYear=end=>String(Math.min(Number(end.slice(0,4)),Number(today.slice(0,4))-1));
  // ---- Objectifs (enregistrés sur ce navigateur) ----
  const OBJECTIVES_KEY='synapse360.dashboard.objectives',OBJECTIVE_DEFAULTS={precarite:20,turnover:8,absenteisme:3.5,egalite:85};
  const OBJECTIVE_RULES={precarite:{tile:'kpi-precaire',max:true,label:'Contrats précaires',tab:'analytics'},turnover:{tile:'kpi-turnover',max:true,label:'Taux de turnover',tab:'turnover'},absenteisme:{tile:'kpi-absenteisme',max:true,label:'Taux d’absentéisme',tab:'absenteisme'},egalite:{tile:'kpi-egalite',max:false,label:'Index égalité F/H',tab:'egalite'}};
  const loadObjectives=()=>{try{const saved=JSON.parse(localStorage.getItem(OBJECTIVES_KEY));if(saved&&typeof saved==='object')return {...OBJECTIVE_DEFAULTS,...saved};}catch{}return {...OBJECTIVE_DEFAULTS};};
  let objectives=loadObjectives();
  const indicatorValues={};
  const formatObjective=(key,value)=>key==='egalite'?`${value} / 100`:percent(value);
  function renderObjectives(){
    for(const [key,rule] of Object.entries(OBJECTIVE_RULES)){
      const strong=document.getElementById(rule.tile),card=strong.parentElement;card.querySelector(':scope > .kpi-objective')?.remove();
      const target=objectives[key],value=indicatorValues[key];
      if(target==null||target===''||value==null)continue;
      const reached=rule.max?value<=target:value>=target;
      card.querySelector(':scope > p')?.insertAdjacentHTML('beforebegin',`<span class="kpi-objective ${reached?'is-reached':'is-missed'}">${reached?'Objectif atteint':'À surveiller'} · objectif ${rule.max?'≤':'≥'} ${escape(formatObjective(key,target))}</span>`);
    }
    renderAlerts();
  }
  const objectivesDialog=document.querySelector('#bi-objectives'),objectiveInputs=[...objectivesDialog.querySelectorAll('input[name]')];
  const fillObjectives=values=>objectiveInputs.forEach(input=>{input.value=values[input.name]??'';});
  document.querySelector('#bi-objectives-open').onclick=()=>{fillObjectives(objectives);objectivesDialog.showModal();};
  objectivesDialog.querySelectorAll('[data-close]').forEach(close=>close.onclick=()=>objectivesDialog.close());
  objectivesDialog.querySelector('[data-defaults]').onclick=()=>fillObjectives(OBJECTIVE_DEFAULTS);
  objectivesDialog.querySelector('form').onsubmit=event=>{
    event.preventDefault();
    objectives=Object.fromEntries(objectiveInputs.map(input=>[input.name,input.value===''?null:Number(input.value)]));
    try{localStorage.setItem(OBJECTIVES_KEY,JSON.stringify(objectives));}catch{}
    objectivesDialog.close();renderObjectives();
  };
  // ---- Alertes « À surveiller » : objectifs manqués, pics d’absentéisme et de turnover, départs précoces, données ----
  const alertData={};
  function renderAlerts(){
    const items=[],monthName=month=>new Intl.DateTimeFormat(globalThis.SynapseI18n?.locale||'fr-FR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(month+'-15T12:00:00Z'));
    const ratio=value=>new Intl.NumberFormat(globalThis.SynapseI18n?.locale||'fr-FR',{maximumFractionDigits:1}).format(value);
    for(const [key,rule] of Object.entries(OBJECTIVE_RULES)){
      const target=objectives[key],value=indicatorValues[key];
      if(target==null||target===''||value==null||(rule.max?value<=target:value>=target))continue;
      items.push({level:'high',tab:rule.tab,text:`${rule.label} : ${formatObjective(key,value)}, ${rule.max?'au-dessus':'en dessous'} de l’objectif (${rule.max?'≤':'≥'} ${formatObjective(key,target)}).`});
    }
    // Pics d’absentéisme : mois d’un service au moins 2 fois au-dessus de l’entreprise (≥ 5 jours, ≥ 3 %).
    const absence=alertData.absence;
    if(absence)absence.byService.flatMap(service=>service.months.map((month,i)=>({service:service.label,month:month.month,rate:month.rate,absent:month.absent,overall:absence.months[i]?.rate}))).filter(cell=>cell.rate!=null&&cell.overall&&cell.absent>=5&&cell.rate>=3&&cell.rate>=2*cell.overall)
      .sort((a,b)=>b.rate/b.overall-a.rate/a.overall).filter((cell,i,list)=>list.findIndex(other=>other.service===cell.service)===i).slice(0,2)
      .forEach(cell=>items.push({level:'medium',tab:'absenteisme',text:`Absentéisme ${cell.service} : ${percent(cell.rate)} en ${monthName(cell.month)}, ${ratio(cell.rate/cell.overall)} fois le taux de l’entreprise.`}));
    // Turnover d’un service au moins 2 fois au-dessus de l’entreprise (au moins 2 sorties).
    const turnover=alertData.turnover;
    if(turnover?.turnover)turnover.byService.filter(row=>row.leavers>=2&&row.turnover>=2*turnover.turnover).sort((a,b)=>b.turnover-a.turnover).slice(0,2)
      .forEach(row=>items.push({level:'medium',tab:'turnover',text:`Turnover ${row.label} : ${percent(row.turnover)}, ${ratio(row.turnover/turnover.turnover)} fois celui de l’entreprise (${row.leavers} sorties).`}));
    if(turnover?.earlyLeavers)items.push({level:'medium',tab:'turnover',text:`${turnover.earlyLeavers} départ${turnover.earlyLeavers>1?'s':''} de salariés présents depuis moins d’un an sur la période.`});
    if(alertData.errors)items.push({level:'low',tab:'data-quality',text:`${alertData.errors} dossier${alertData.errors>1?'s':''} avec au moins une erreur de données.`});
    const box=document.querySelector('#bi-alerts');
    box.classList.remove('is-loading');box.removeAttribute('aria-busy');
    box.hidden=!items.length;
    document.querySelector('#bi-alerts-list').innerHTML=items.slice(0,6).map(item=>{const cut=item.text.indexOf(' : '),text=cut>0?`<b>${escape(item.text.slice(0,cut))}</b>${escape(item.text.slice(cut))}`:escape(item.text);return `<li class="is-${item.level}"><span class="alert-severity" aria-hidden="true">${icon(item.level==='low'?'info':'alert')}</span><span>${text}</span><button type="button" class="text-button" data-alert-tab="${item.tab}">Voir le détail</button></li>`;}).join('');
    box.querySelectorAll('[data-alert-tab]').forEach(link=>link.onclick=()=>document.querySelector(`.core-tabs [data-tab="${link.dataset.alertTab}"]`)?.click());
  }
  async function updatePilotTiles(scope,start,end,issues,compareWith=null){
    const token=++pilotToken,set=(id,value,detail)=>{document.getElementById(id).textContent=value;document.getElementById(id+'-detail').textContent=detail;};
    const badge=document.querySelector('#bi-quality-badge');badge.hidden=!issues;badge.textContent=issues?String(issues):'';badge.title=issues?`${issues} dossier${issues>1?'s':''} avec au moins une anomalie`:'';
    const turnover=computeTurnover(scope.filter(p=>p.type_contrat==='CDI'),start,end,DATA.services);
    alertData.turnover=turnover;indicatorValues.turnover=turnover.turnover;
    set('kpi-turnover',percent(turnover.turnover),`CDI · ${turnover.entrants} entrée(s) · ${turnover.leavers} sortie(s) · ${percent(turnover.annualized)} sur 12 mois`);
    const [absence,equality]=await Promise.all([absenteeismSummary(scope,start,end,DATA.services),equalitySummary(allPeople,{year:legalYear(end),today})]);
    if(token!==pilotToken)return;
    alertData.absence=absence;indicatorValues.absenteisme=absence?.rate??null;indicatorValues.egalite=equality?.calculable?equality.score:null;
    set('kpi-absenteisme',absence?percent(absence.rate):'—',absence?`${absence.stops} arrêt(s) · ${new Intl.NumberFormat(globalThis.SynapseI18n?.locale||'fr-FR',{maximumFractionDigits:0}).format(absence.absent)} jour(s)`:'Absences indisponibles');
    set('kpi-egalite',equality?.calculable?`${equality.score} / 100`:'Non calculable',`Année ${legalYear(end)} · toute l’entreprise`);
    for(const id of ['kpi-turnover','kpi-absenteisme','kpi-egalite'])document.getElementById(id).parentElement.querySelector(':scope > .kpi-delta')?.remove();
    renderObjectives();
    if(!compareWith)return;
    const rate=value=>percent(value),beforeTurnover=computeTurnover(compareWith.scope.filter(p=>p.type_contrat==='CDI'),compareWith.start,compareWith.end,DATA.services);
    // Index égalité : année légale décalée d’autant que la période de comparaison.
    const yearGap=Number(end.slice(0,4))-Number(compareWith.end.slice(0,4)),beforeYear=String(Number(legalYear(end))-yearGap);
    const [beforeAbsence,beforeEquality]=await Promise.all([absenteeismSummary(compareWith.scope,compareWith.start,compareWith.end),yearGap?equalitySummary(allPeople,{year:beforeYear,today}):null]);
    if(token!==pilotToken)return;
    setDelta('kpi-turnover',turnover.turnover,beforeTurnover.turnover,rate,{unit:'pt',digits:2});
    if(absence&&beforeAbsence)setDelta('kpi-absenteisme',absence.rate,beforeAbsence.rate,rate,{unit:'pt',digits:2});
    if(equality?.calculable&&beforeEquality?.calculable)setDelta('kpi-egalite',equality.score,beforeEquality.score,value=>`${value} / 100 en ${beforeYear}`,{unit:'pt',digits:0});
  }
  document.querySelectorAll('[data-goto-tab]').forEach(tile=>tile.onclick=()=>document.querySelector(`.core-tabs [data-tab="${tile.dataset.gotoTab}"]`)?.click());

  // Export Excel des personnes du périmètre (toutes les fiches filtrées sur Turnover et Absentéisme).
  let exportScope=null;
  const peopleExport=document.querySelector('#people-export');
  peopleExport.disabled=!canExport||!complete;
  const openListExport=format=>{
    if(!exportScope)return;
    const rateTab=['turnover','absenteisme'].includes(activeTab);
    const filters=[['Période',`${fmt(period.value)} → ${fmt(date.value)}`],['Population',rateTab?'Toutes les fiches (onglet '+(activeTab==='turnover'?'Turnover':'Absentéisme')+')':label(population).join(', ')],
      ...[[direction,'Direction'],[service,'Service'],[contrat,'Contrat'],[classification,'Classification'],[sexe,'Sexe'],[site,'Établissement']].map(([select,name])=>[name,label(select).join(', ')||'Tous']),
      ['Prestataires',providers.checked?'Inclus':'Exclus']];
    // Export tracé au journal des modifications (origine, population, colonnes ; jamais les données).
    const exportPopulation=rateTab?['tous']:[...population.selectedOptions].map(option=>option.value);
    openPeopleExport({people:rateTab?exportScope.rateScope:exportScope.selected,everyone:allPeople,services:DATA.services,date:date.value,filters,filename:`Synapse360-collaborateurs-${date.value}.xlsx`,format,
      onExport:({keys,count})=>logPeopleExport({source:'tableau-de-bord',population:exportPopulation,format,keys,count,demo:DATA.demo===true})});
  };
  peopleExport.onclick=()=>openListExport('xlsx');
  // Bouton « Exporter » unique : choix du format (CSV, Excel, PDF) dans un menu.
  const exportMenuButton=document.querySelector('#export-menu-button'),exportMenu=document.querySelector('#export-menu');
  const setExportMenu=open=>{
    exportMenu.hidden=!open;exportMenuButton.setAttribute('aria-expanded',String(open));
    if(!open)return;
    exportMenu.querySelectorAll('[data-export-tab]').forEach(item=>{item.hidden=item.dataset.exportTab!==activeTab;});
    exportMenu.querySelectorAll('[data-export-format]').forEach(item=>{item.disabled=['pdf','pptx'].includes(item.dataset.exportFormat)?button.disabled:item.dataset.exportFormat==='absence-matrix'?!document.querySelector('.absence-matrix-card')?.chartData?.rows.length:item.dataset.exportFormat==='quality'?!document.querySelector('#bi-quality')?.closest('.chart-card')?.chartData?.rows.length:item.dataset.exportFormat==='print'?false:peopleExport.disabled;});
    exportMenu.querySelector('[data-export-format]:not(:disabled)')?.focus();
  };
  exportMenuButton.onclick=()=>setExportMenu(exportMenu.hidden);
  exportMenu.onclick=event=>{
    const item=event.target.closest('[data-export-format]');if(!item||item.disabled)return;
    setExportMenu(false);exportMenuButton.focus();
    if(item.dataset.exportFormat==='print')printActiveTab();else if(item.dataset.exportFormat==='pptx')openPresentationDialog();else if(item.dataset.exportFormat==='pdf')button.click();else if(item.dataset.exportFormat==='absence-matrix')downloadChartData(document.querySelector('.absence-matrix-card'));else if(item.dataset.exportFormat==='quality')downloadChartData(document.querySelector('#bi-quality').closest('.chart-card'));else openListExport(item.dataset.exportFormat);
  };
  exportMenu.addEventListener('keydown',event=>{
    const items=[...exportMenu.querySelectorAll('[data-export-format]:not(:disabled)')],index=items.indexOf(document.activeElement);
    if(event.key==='Escape'){event.preventDefault();setExportMenu(false);exportMenuButton.focus();}
    else if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();items[(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus();}
  });
  document.addEventListener('click',event=>{if(!exportMenu.hidden&&!event.target.closest('.export-menu'))setExportMenu(false);});

  // Onglet actif : filtres communs ou spécifiques, Population neutralisée pour le turnover et l'absentéisme.
  const filterGrid=document.querySelector('#bi-common-filters .bi-filter-grid'),exportRow=document.querySelector('.dashboard-export-row');
  let activeTab=document.querySelector('.core-tabs [role="tab"].active')?.dataset.tab||view.defaultTab;
  const label=select=>[...select.selectedOptions].filter(o=>o.value).map(o=>o.textContent.trim());
  function scopeText(){
    const parts=[[direction,'Direction'],[service,'Service'],[contrat,'Contrat'],[classification,'Classification'],[sexe,'Sexe'],[site,'Établissement']].map(([select,name])=>label(select).length?`${name} : ${label(select).join(', ')}`:null).filter(Boolean);
    return parts.length?parts.join(' · '):'aucun filtre de périmètre';
  }
  function updateSummary(){
    const summary=document.querySelector('#bi-filter-summary');
    if(activeTab==='egalite'){const contracts=label(document.querySelector('#eq-contract'));summary.dataset.text=`Année ${document.querySelector('#eq-year').value} · ${contracts.length?contracts.join(', '):'tous contrats'}`;summary.innerHTML=`<span class="filter-pill">${icon('calendar')}<b>Année ${escape(document.querySelector('#eq-year').value)}</b></span><span class="filter-pill">${escape(contracts.length?contracts.join(', '):'Tous contrats')}</span>`;document.querySelector('#bi-filter-count').hidden=true;return;}
    let count=[direction,service,contrat,classification,sexe,site].filter(select=>label(select).length).length+(providers.checked?1:0)+(activeTab==='analytics'&&unitSelect.value==='etp'?1:0);
    if(activeTab==='turnover'&&label(document.querySelector('#to-reason')).length)count++;
    if(activeTab==='absenteisme'&&label(document.querySelector('#abs-type')).length)count++;
    const presetLabel=preset.value==='perso'?'':preset.selectedOptions[0].textContent+' · ';
    const range=compareRange(),active=[...[direction,service,contrat,classification,sexe,site].flatMap(select=>label(select)),...(providers.checked?['prestataires inclus']:[])];
    summary.dataset.text=`${presetLabel}${fmt(period.value)} → ${fmt(date.value)}${range?` · comparé au ${fmt(range[0])} → ${fmt(range[1])}`:''} · ${label(population).join(', ')}${active.length?' · '+active.join(', '):''}`;
    const pill=(cls,iconName,strong,text)=>`<span class="filter-pill ${cls}">${iconName?icon(iconName):''}${strong?`<b>${escape(strong)}</b>`:''}${escape(text)}</span>`;
    summary.innerHTML=pill('',  'calendar',presetLabel.replace(/ · $/,''),`${fmt(period.value)} → ${fmt(date.value)}`)+(range?pill('is-compare','swap','Comparé au',`${fmt(range[0])} → ${fmt(range[1])}`):'')+pill('','',' ',label(population).join(', '))+active.map(text=>pill('','','',text)).join('');
    const badge=document.querySelector('#bi-filter-count');badge.hidden=!count;badge.textContent=String(count);const drawerActive=document.querySelector('#bi-drawer-active');if(drawerActive){drawerActive.hidden=!count;drawerActive.textContent=count>1?`${count} filtres actifs`:'1 filtre actif';}
    presetPills.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.preset===preset.value)));
  }
  let contractGroup='default',contractMemory={default:[],turnover:['CDI'],remunerations:['CDI','CDD']};
  function applyTab(id){
    activeTab=id;
    // Filtres d'onglet affichés dans la même grille ; l'Index égalité n'utilise que les siens.
    for(const field of filterGrid.children)field.hidden=field.dataset.tabFilter?field.dataset.tabFilter!==id:id==='egalite';
    filterGrid.querySelector('[data-tab-filter-heading]').hidden=!['analytics','turnover','absenteisme','egalite'].includes(id);
    queueMicrotask(runLazySection);
    syncCompare();
    exportRow.hidden=id==='egalite';
    // Contrat : CDI par défaut sur Mouvements & turnover, CDI + CDD sur Rémunérations ; sélection propre à chaque onglet et modifiable.
    const group=['turnover','remunerations'].includes(id)?id:'default';
    if(group!==contractGroup){
      contractMemory[contractGroup]=values(contrat);
      const next=contractMemory[group];
      for(const option of contrat.options)option.selected=next.length?next.includes(option.value):option.value==='';
      if(!contrat.selectedOptions.length)contrat.options[0].selected=true;
      contractGroup=group;multi[2].refresh();updateView();
    }
    updateSummary();
  }
  document.addEventListener('dashboard-tab',event=>applyTab(event.detail));
  document.querySelector('#bi-filters').addEventListener('change',()=>queueMicrotask(updateSummary));

  document.querySelector('#bi-reset').onclick=()=>{
    population.value='courants';for(const el of [direction,service,contrat,classification,site,sexe])el.value='';providers.checked=false;compare.checked=false;compareMode='year';unitSelect.value='personnes';preset.value='annee';applyPreset();
    contractMemory={default:[],turnover:['CDI'],remunerations:['CDI','CDD']};if(contractMemory[contractGroup].length)for(const option of contrat.options)option.selected=contractMemory[contractGroup].includes(option.value);
    for(const id of ['#to-reason','#abs-type','#eq-contract']){const select=document.querySelector(id);for(const option of select.options)option.selected=option.value==='';select.dispatchEvent(new Event('change'));}
    const year=document.querySelector('#eq-year');year.value=String(Number(today.slice(0,4))-1);year.dispatchEvent(new Event('change'));
    updateView();
  };
  // ---- Filtres mémorisés (ce navigateur) et vues enregistrées ----
  const STATE_KEY='synapse360.dashboard.filters',VIEWS_KEY='synapse360.dashboard.views';
  const stateSelects={population,direction,service,contrat,classification,site,sexe};
  const readStore=key=>{try{return JSON.parse(localStorage.getItem(key));}catch{return null;}},writeStore=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));}catch{}};
  const captureState=()=>({preset:preset.value,start:period.value,end:date.value,selects:Object.fromEntries(Object.entries(stateSelects).map(([key,select])=>[key,values(select)])),providers:providers.checked,unit:unitSelect.value,compare:compare.checked,compareMode,compareStart:compareStart.value,compareEnd:compareEnd.value});
  function applyState(state){
    if(!state||typeof state!=='object')return;
    if([...preset.options].some(option=>option.value===state.preset))preset.value=state.preset;
    if(preset.value==='perso'&&state.start&&state.end&&state.start<=state.end&&state.end<=today){period.value=state.start;date.value=state.end;}else applyPreset();
    for(const [key,select] of Object.entries(stateSelects)){const wanted=Array.isArray(state.selects?.[key])?state.selects[key]:[];const known=wanted.filter(value=>[...select.options].some(option=>option.value===value));for(const option of select.options)option.selected=known.length?known.includes(option.value):option.value===(key==='population'?'courants':'');}
    providers.checked=Boolean(state.providers);if(['personnes','etp'].includes(state.unit))unitSelect.value=state.unit;
    compare.checked=Boolean(state.compare);compareMode=['year','previous','custom'].includes(state.compareMode)?state.compareMode:'year';
    if(compareMode==='custom'){compareStart.value=state.compareStart||'';compareEnd.value=state.compareEnd||'';}
    syncCompare();
  }
  function renderViews(){
    const views=readStore(VIEWS_KEY)||[],box=document.querySelector('#bi-views');
    box.innerHTML=views.length?views.map((view,i)=>`<span class="bi-view"><button type="button" data-view="${i}">${escape(view.name)}</button><button type="button" class="bi-view-delete" data-view-delete="${i}" aria-label="Supprimer la vue ${escape(view.name)}">×</button></span>`).join(''):'<p class="muted small">Aucune vue enregistrée. Réglez les filtres puis donnez un nom à la vue.</p>';
    box.querySelectorAll('[data-view]').forEach(item=>item.onclick=()=>{applyState(views[item.dataset.view].state);multi.forEach(filter=>filter.refresh());updateSummary();requestUpdate();});
    box.querySelectorAll('[data-view-delete]').forEach(item=>item.onclick=()=>{views.splice(Number(item.dataset.viewDelete),1);writeStore(VIEWS_KEY,views);renderViews();});
  }
  document.querySelector('#bi-view-form').onsubmit=event=>{
    event.preventDefault();const input=document.querySelector('#bi-view-name'),name=input.value.trim();if(!name)return input.focus();
    const views=(readStore(VIEWS_KEY)||[]).filter(view=>view.name!==name);views.push({name,state:captureState()});writeStore(VIEWS_KEY,views.slice(-12));input.value='';renderViews();
  };
  document.querySelector('#bi-filters').addEventListener('change',()=>queueMicrotask(()=>writeStore(STATE_KEY,captureState())));
  for(const control of [compare,...compareOptions.querySelectorAll('[data-compare]'),...presetPills.querySelectorAll('button'),document.querySelector('#bi-reset')])control.addEventListener('click',()=>queueMicrotask(()=>writeStore(STATE_KEY,captureState())));
  // ---- PDF de l’onglet affiché : impression de l’onglet avec ses graphiques ----
  window.printActiveTab=()=>{
    const tab=document.querySelector('.core-tabs [role="tab"][aria-selected="true"]');
    document.querySelector('#print-heading').innerHTML=`<h1>Tableau de bord – ${escape(tab?.textContent.trim()||'')}</h1><p>${escape(document.querySelector('#bi-filter-summary').dataset.text||document.querySelector('#bi-filter-summary').textContent)}</p><p>Édité le ${escape(fmt(today))}</p>`;
    document.body.classList.add('print-dashboard');window.print();setTimeout(()=>document.body.classList.remove('print-dashboard'),500);
  };
  renderViews();
  applyState(readStore(STATE_KEY));
  updateView();applyTab(activeTab);
}
function buildEqualityFilters(people,today){
  const year=document.querySelector('#eq-year'),contract=document.querySelector('#eq-contract'),current=Number(today.slice(0,4));
  year.replaceChildren(...Array.from({length:6},(_,i)=>new Option(i?String(current-i):`${current} (provisoire)`,String(current-i))));year.value=String(current-1);
  const contracts=[...new Set(people.filter(p=>!isAnalyticsProvider(p)&&!['Stage','Alternance'].includes(p.type_contrat)).map(p=>p.type_contrat).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'));
  contract.replaceChildren(new Option('Tous les contrats',''),...contracts.map(value=>new Option(value,value)));
  const filter=mountMultiFilter(contract);
  const render=()=>{
    filter.refresh();const contracts=[...contract.selectedOptions].map(o=>o.value).filter(Boolean);
    renderEqualityIndex(document.querySelector('#equality-index'),people,{year:year.value,contracts,today});
    // Historique : les 5 dernières années complètes, quelle que soit l’année affichée.
    renderEqualityHistory(document.querySelector('#equality-history'),people,{years:[5,4,3,2,1].map(n=>current-n),contracts,today,selected:year.value});
  };
  year.onchange=render;contract.onchange=render;render();
}
function renderDashboardDetails(report,selected,number,{providers=false}={}){
  const pay=report.remuneration,period=report.period;
  const money=value=>value==null?'—':new Intl.NumberFormat(globalThis.SynapseI18n?.locale||'fr-FR',{style:'currency',currency:'EUR',maximumFractionDigits:0}).format(value);
  const tile=(label,value)=>`<section class="card stat-block"><h3>${escape(label)}</h3><strong>${escape(value)}</strong></section>`;
  document.querySelector('#kpi-payroll').textContent=money(report.remuneration.total);
  document.querySelector('#bi-pay-kpis').innerHTML=tile('Masse salariale brute mensuelle',money(pay.total))+tile('Salaire moyen mensuel (ETP)',money(pay.fteMean))+tile('Salaire médian mensuel (ETP)',money(pay.fteMedian))+tile('Projection annuelle brute',money(pay.annual));
  document.querySelector('#bi-pay-coverage').textContent=`${pay.count} salaires exploitables sur ${pay.employees} salariés · ${pay.missingIds.length} montants manquants ou invalides · Prestataires exclus.`;
  document.querySelector('#bi-provider-fees').textContent=pay.fees.count+pay.fees.missing?`${money(pay.fees.total)} par mois · ${pay.fees.count} montants renseignés · ${pay.fees.missing} montants manquants ou invalides.`:(providers?'Aucun prestataire dans ce périmètre.':'Prestataires exclus par les filtres (case « Inclure les prestataires »).');
  document.querySelector('#bi-pay-bands').innerHTML=barChart(pay.fteBands,'',pay.fteCount);
  // Rémunérations en graphiques (chiffres détaillés via le bouton « Données » de chaque graphique).
  const payItems=payPeople(selected,isAnalyticsProvider),serviceName=p=>DATA.services[p.code_service]||p.code_service||'Non renseigné',classificationName=p=>p.classification||'Non renseignée';
  const $=selector=>document.querySelector(selector);
  boxPlot($('#bi-pay-box-classification'),payItems,classificationName,{title:'Dispersion par classification',open:openAnalyticsPeople});
  // Dispersion par direction ; le menu permet de détailler une direction par service.
  const payDirection=p=>p.code_direction?directionName(p.code_direction):'Non renseignée',payScope=$('#bi-pay-box-scope');
  const payDirections=[...new Set(payItems.map(i=>payDirection(i.person)))].sort((a,b)=>a.localeCompare(b,'fr')),keptScope=payDirections.includes(payScope.value)?payScope.value:'';
  payScope.replaceChildren(new Option('Toutes les directions',''),...payDirections.map(label=>new Option(`${label} : par service`,label)));payScope.value=keptScope;
  const drawPayBox=()=>{const scope=payScope.value,items=scope?payItems.filter(i=>payDirection(i.person)===scope):payItems;
    boxPlot($('#bi-pay-box-service'),items,scope?serviceName:payDirection,{title:scope?`Dispersion par service – ${scope}`:'Dispersion par direction',open:openAnalyticsPeople});};
  payScope.onchange=drawPayBox;drawPayBox();
  genderGap($('#bi-pay-gap-service'),payItems,payDirection,{title:'Écart F-H par direction',open:openAnalyticsPeople});

  genderGap($('#bi-pay-sex'),payItems,classificationName,{title:'Écart F-H par classification',open:openAnalyticsPeople});
  gridPosition($('#bi-pay-grid'),payItems,{open:openAnalyticsPeople});
  raiseSimulation($('#bi-pay-simulation'),payItems,DATA.services);
  meanChart($('#bi-pay-services'),pay.byDirection||pay.byService,'Salaire moyen par direction');
  meanChart($('#bi-pay-classifications'),pay.byClassification,'Salaire moyen par classification');
  // Entrées et sorties par mois : colonnes groupées ; le détail chiffré reste téléchargeable (bouton « Données »).
  const flowMonths=period.months.map(([month,ins,outs])=>({month,entrants:ins,leavers:outs,label:new Intl.DateTimeFormat(globalThis.SynapseI18n?.locale||'fr-FR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(month+'-15T12:00:00Z')),short:new Intl.DateTimeFormat(globalThis.SynapseI18n?.locale||'fr-FR',{month:'short',timeZone:'UTC'}).format(new Date(month+'-15T12:00:00Z'))}));
  const movement=document.querySelector('#bi-movement-months');movement.innerHTML=flowColumns(flowMonths);
  setChartData(movement,{title:'Entrées et sorties par mois',columns:[{label:'Mois'},{label:'Entrées',type:'number'},{label:'Sorties',type:'number'},{label:'Évolution nette',type:'number'}],rows:period.months.map(([month,ins,outs,net])=>[flowMonths.find(m=>m.month===month).label,ins,outs,net])});
}
function openPositionsList(label,positions,people){
  const byId=new Map(people.map(p=>[p.id,p]));
  document.querySelector('#bi-people-dialog')?.remove();const dialog=document.createElement('dialog');dialog.id='bi-people-dialog';dialog.className='bi-people-dialog';dialog.setAttribute('aria-labelledby','bi-people-title');
  dialog.innerHTML=`<div class="bi-dialog-heading"><h2 id="bi-people-title">${escape(label)} · ${positions.length}</h2><button type="button" aria-label="Fermer">×</button></div>${positions.length?`<div class="table-scroll"><table><thead><tr><th>Position</th><th>Intitulé</th><th>Service</th><th>Occupants</th><th>Action</th></tr></thead><tbody>${positions.map(pos=>`<tr><td>${escape(pos.id)}</td><td data-i18n-ignore>${escape(pos.title)}</td><td>${escape(DATA.services[pos.code_service]||pos.code_service||'—')}</td><td>${pos.occupantIds.map(id=>byId.get(id)).filter(Boolean).map(p=>`<span class="person">${escape(p.prenom)} ${escape(p.nom)}</span> <small class="muted" data-i18n-ignore>(${escape(p.intitule_poste||'—')})</small>`).join('<br>')||'Poste à pourvoir'}</td><td><a href="core-rh.html?view=organigramme&position=${encodeURIComponent(pos.id)}#positions">Ouvrir la position</a></td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">Aucune position.</p>'}`;
  dialog.querySelector('button').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();
}
// Rubrique de la fiche où corriger une anomalie de données.
// Libellé d'une direction : référentiel, sinon libellé porté par un collaborateur, sinon le code.
function directionName(code){return DATA.directions?.[code]||(DATA.collaborateurs||[]).find(p=>p.code_direction===code&&p.libelle_direction)?.libelle_direction||code;}
function qualitySection(check){return check&&(check.category==='Identité'||['missingBirth','hiredTooYoung'].includes(check.key))?'identity':'contract';}
function openAnalyticsPeople(label,people,{fixSection=null}={}){
  document.querySelector('#bi-people-dialog')?.remove();const dialog=document.createElement('dialog');dialog.id='bi-people-dialog';dialog.className='bi-people-dialog';dialog.setAttribute('aria-labelledby','bi-people-title');
  dialog.innerHTML=`<div class="bi-dialog-heading"><h2 id="bi-people-title">${escape(label)} · ${people.length}</h2><button type="button" aria-label="Fermer">×</button></div>${people.length?`<div class="table-scroll"><table><thead><tr><th>Collaborateur</th><th>Poste</th><th>Service</th><th>Action</th></tr></thead><tbody>${people.map(p=>`<tr><td><span class="person">${escape(p.prenom)} ${escape(p.nom)}</span></td><td data-i18n-ignore>${escape(p.intitule_poste||'—')}</td><td>${escape(DATA.services[p.code_service]||p.code_service||'—')}</td><td>${fixSection?`<a class="quality-fix-link" href="core-rh.html?view=adp&population=tous&employee=${encodeURIComponent(p.id)}&section=${fixSection}#dossiers">Corriger</a>`:`<a href="core-rh.html?view=adp&population=tous&employee=${encodeURIComponent(p.id)}&section=identity#dossiers">Ouvrir le dossier</a>`}</td></tr>`).join('')}</tbody></table></div>`:'<p>Aucun résultat ne correspond aux filtres sélectionnés.</p>'}`;
  dialog.querySelector('button').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();
}
const fmtCount=value=>Number.isInteger(value)?String(value):new Intl.NumberFormat(globalThis.SynapseI18n?.locale||'fr-FR',{maximumFractionDigits:1}).format(value);
// Barre 100 % empilée + légende cliquable (contrats, temps de travail, classification).
// compare : { entries, total, label, current } → seconde barre « avant » et écart dans la légende.
function stackChart(entries,total,kind='contract',compare=null){
  if(!total)return '<p class="muted">Aucun effectif pour ce périmètre.</p>';
  const colors=['var(--color-data-1)','var(--color-data-2)','var(--color-data-3)','var(--color-data-4)','var(--color-data-seq-3)','var(--color-data-seq-2)'],ink=i=>i===5?'var(--color-text-primary)':'var(--color-bg-card)';
  const labels=[...entries.map(([label])=>label),...(compare?.entries||[]).map(([label])=>label).filter(label=>!entries.some(([l])=>l===label))];
  const colorOf=label=>{const i=labels.indexOf(label)%colors.length;return {color:colors[i],ink:ink(i)};};
  const bar=(list,sum,period)=>`<div class="stack-row">${compare?`<span class="stack-period">${escape(period)}</span>`:''}<div class="stack-bar">${list.map(([label,count])=>{const percentage=100*count/sum,{color,ink:text}=colorOf(label);return `<span style="flex:${percentage} 1 0;background:${color};color:${text}" title="${escape(label)} : ${escape(formatIndicator(percentage,'%'))}" data-bi-kind="${kind}" data-bi-key="${escape(label)}">${percentage>=12?escape(formatIndicator(percentage,'%')):''}</span>`;}).join('')}</div></div>`;
  const before=new Map((compare?.entries||[]).map(([label,count])=>[label,count]));
  const legend=labels.map(label=>{const count=entries.find(([l])=>l===label)?.[1]||0,percentage=100*count/total,{color}=colorOf(label);
    const delta=compare?(()=>{const diff=Math.round((count-(before.get(label)||0))*10)/10;return `<em class="stack-delta ${diff>0?'is-up':diff<0?'is-down':''}">${diff>0?'+':diff<0?'−':'='}${diff?fmtCount(Math.abs(diff)):''}</em>`;})():'';
    return `<li><i style="background:${color}" aria-hidden="true"></i><button type="button" data-bi-kind="${kind}" data-bi-key="${escape(label)}">${escape(label)}</button><b>${fmtCount(count)}</b><small>${escape(formatIndicator(percentage,'%'))}</small>${delta}</li>`;}).join('');
  return `${bar(entries,total,compare?.current||'')}${compare&&compare.total?bar(compare.entries,compare.total,compare.label):''}<ul class="stack-legend${compare?' has-delta':''}">${legend}</ul>`;
}
function ageHistogram(entries,previous=null){
  const before=new Map((previous||[]).map(([label,f,h])=>[label,[f,h]]));
  const max=Math.max(...entries.flatMap(([,f,h])=>[f,h]),...[...before.values()].flat(),1);
  const ghost=(label,index)=>before.has(label)?`<i class="age-ghost" style="width:${100*before.get(label)[index]/max}%" title="Période de comparaison : ${fmtCount(before.get(label)[index])}"></i>`:'';
  return `<div class="age-pyramid"><div class="age-pyramid-heading"><span>Femmes</span><span>Âge</span><span>Hommes</span></div>${[...entries].reverse().map(([label,f,h])=>`<div class="age-pyramid-row"><button type="button" class="age-pyramid-side women" data-bi-kind="age" data-bi-sex="femme" data-bi-key="${escape(label)}" aria-label="${escape(label)} · ${fmtCount(f)} femmes"><span style="width:${100*f/max}%"></span>${ghost(label,0)}<b>${fmtCount(f)}</b></button><span class="age-pyramid-label">${escape(label)}</span><button type="button" class="age-pyramid-side men" data-bi-kind="age" data-bi-sex="homme" data-bi-key="${escape(label)}" aria-label="${escape(label)} · ${fmtCount(h)} hommes"><span style="width:${100*h/max}%"></span>${ghost(label,1)}<b>${fmtCount(h)}</b></button></div>`).join('')}</div>`;
}

function barChart(entries,unit='',total=0,kind='',previous=null){
  const max=Math.max(...entries.map(([,value])=>value||0),...(previous?[...previous.values()]:[]),1);
  const ghost=label=>previous?.has(label)?`<i class="bar-ghost" style="left:${100*(previous.get(label)||0)/max}%" title="Période de comparaison : ${escape(unit?formatIndicator(previous.get(label),unit):fmtCount(previous.get(label)))}"></i>`:'';
  return entries.map(([label,value,count])=>`<div class="bar-row">${kind?`<button type="button" class="bar-label bi-category" data-bi-kind="${kind}" data-bi-key="${escape(label)}">${escape(label)}</button>`:`<span class="bar-label">${escape(label)}</span>`}<div class="bar-track"${kind?` data-bi-kind="${kind}" data-bi-key="${escape(label)}"`:''}><div class="bar-fill" style="width:${100*(value||0)/max}%"></div>${ghost(label)}</div><span class="bar-val">${escape(unit?formatIndicator(value,unit):fmtCount(value))}${unit?` <small>n=${count||0}</small>`:total?` <small>(${escape(formatIndicator(100*value/total,'%'))})</small>`:''}</span></div>`).join('')||'<p class="muted">Aucune donnée disponible.</p>';
}

// Effectif en fin de mois (ligne) et entrées / sorties du mois (colonnes empilées, cliquables).
function headcountChart(months){
  if(!months.length)return '<p class="muted">Aucune donnée disponible.</p>';
  const values=months.map(m=>m.total),low=Math.min(...values),high=Math.max(...values),span=high-low||1;
  const y=value=>12+76*(value-low)/span,x=index=>months.length===1?50:100*(index+.5)/months.length;
  const flowMax=Math.max(...months.map(m=>m.entries.length+m.exits.length),1);
  return `<div class="hc-chart" style="--months:${months.length}"><div class="hc-line"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${months.map((m,i)=>`${x(i)},${100-y(m.total)}`).join(' ')}" vector-effect="non-scaling-stroke"/></svg>${months.map((m,i)=>`<span class="hc-point" style="left:${x(i)}%;bottom:${y(m.total)}%"><b>${fmtCount(m.total)}</b></span>`).join('')}</div>
    <div class="hc-cols">${months.map((m,i)=>`<div class="hc-col"><div class="hc-stack" style="height:${100*(m.entries.length+m.exits.length)/flowMax}%">${m.exits.length?`<button type="button" class="hc-out" style="flex:${m.exits.length}" data-hc-month="${i}" data-hc-kind="exits" aria-label="${escape(m.label)} : ${m.exits.length} sortie(s)">${m.exits.length}</button>`:''}${m.entries.length?`<button type="button" class="hc-in" style="flex:${m.entries.length}" data-hc-month="${i}" data-hc-kind="entries" aria-label="${escape(m.label)} : ${m.entries.length} entrée(s)">${m.entries.length}</button>`:''}</div><span class="hc-label">${escape(m.short)}</span></div>`).join('')}</div>
    <p class="hc-legend"><span><i class="hc-key-line"></i>Effectif en fin de mois</span><span><i class="hc-key-in"></i>Entrées</span><span><i class="hc-key-out"></i>Sorties</span></p></div>`;
}
// Départs à la retraite : âge légal de 64 ans (personnes nées à partir de 1968), par service et par année.
function retirementTable(rows,years){
  if(!rows.length)return '<p class="muted">Aucun départ à la retraite prévu dans les 5 ans pour ce périmètre.</p>';
  const max=Math.max(...rows.flatMap(row=>row.cells.map(cell=>cell.length)),1);
  const cell=(list,service,label)=>list.length?`<td ${heatAttrs(Math.round(100*list.length/max))}><button type="button" data-retire-service="${escape(service)}" data-retire-column="${escape(label)}">${list.length}</button></td>`:'<td class="is-zero">·</td>';
  return `<div class="table-scroll"><table class="bi-summary-table retirement-table"><thead><tr><th>Direction</th><th>Effectif</th><th>64 ans ou plus</th>${years.map(year=>`<th>${year}</th>`).join('')}<th>Total 5 ans</th><th>Part de l’effectif</th></tr></thead><tbody>${rows.map(row=>`<tr><td>${escape(row.label)}</td><td>${row.headcount}</td>${row.cells.map((list,i)=>cell(list,row.label,i?String(years[i-1]):'64 ans ou plus')).join('')}<td class="is-total">${row.total}</td><td class="is-total">${escape(formatIndicator(100*row.total/row.headcount,'%'))}</td></tr>`).join('')}</tbody></table></div>`+heatLegend();
}

// Présentation PowerPoint (Codir / Comex) : mêmes filtres que l'écran, personnalisable avant génération.
let presentationQuery=null;
const PRESENTATION_SECTIONS=[['synthese','Synthèse et points d’attention'],['effectifs','Effectifs'],['turnover','Mouvements et turnover'],['absenteisme','Absentéisme'],['remunerations','Rémunérations'],['egalite','Égalité professionnelle'],['qualite','Qualité des données']];
function presentationPeriods(){
  const today=civilToday(),[y,m]=today.split('-').map(Number),pad=n=>String(n).padStart(2,'0');
  const last=(year,month)=>`${year}-${pad(month)}-${pad(new Date(Date.UTC(year,month,0)).getUTCDate())}`;
  const cap=date=>date>today?today:date,q=Math.floor((m-1)/3),pm=m===1?[y-1,12]:[y,m-1],pq=q===0?[y-1,3]:[y,q-1];
  const screen=new URLSearchParams(presentationQuery||'');
  const monthName=(year,month)=>new Date(Date.UTC(year,month-1,15)).toLocaleDateString('fr-FR',{month:'long',year:'numeric'});
  return [
    {key:'ecran',label:`Période de l’écran (${fmt(screen.get('debut'))} → ${fmt(screen.get('date'))})`,start:screen.get('debut'),end:screen.get('date')},
    {key:'mois',label:`Mois en cours (${monthName(y,m)})`,start:`${y}-${pad(m)}-01`,end:today},
    {key:'mois-precedent',label:`Mois précédent (${monthName(pm[0],pm[1])})`,start:`${pm[0]}-${pad(pm[1])}-01`,end:last(pm[0],pm[1])},
    {key:'trimestre',label:`Trimestre en cours (T${q+1} ${y})`,start:`${y}-${pad(q*3+1)}-01`,end:today},
    {key:'trimestre-precedent',label:`Trimestre précédent (T${pq[1]+1} ${pq[0]})`,start:`${pq[0]}-${pad(pq[1]*3+1)}-01`,end:cap(last(pq[0],pq[1]*3+3))},
    {key:'annee',label:`Année en cours (${y}, à date)`,start:`${y}-01-01`,end:today},
    {key:'annee-precedente',label:`Année précédente (${y-1})`,start:`${y-1}-01-01`,end:`${y-1}-12-31`},
    {key:'perso',label:'Dates personnalisées',start:'',end:''}
  ];
}
function openPresentationDialog(){
  if(!presentationQuery)return;
  let saved={};try{saved=JSON.parse(localStorage.getItem('synapse-presentation')||'{}');}catch{}
  const chosen=new Set(saved.rubriques||PRESENTATION_SECTIONS.map(([key])=>key));
  const dialog=document.createElement('dialog');
  dialog.className='fiche-edit-dialog presentation-dialog';
  dialog.setAttribute('aria-labelledby','presentation-title');
  dialog.innerHTML=`<form method="dialog" class="fiche-edit-form">
    <h2 id="presentation-title">Présentation PowerPoint</h2>
    <p class="muted small">Générée avec les filtres affichés (période, population, directions…). Chaque graphique est un graphique PowerPoint modifiable ; les sources sont dans les commentaires des diapositives.</p>
    <fieldset><legend>Public</legend><div class="presentation-audience">
      <label><input type="radio" name="public" value="codir" ${saved.public!=='comex'?'checked':''}> <span><b>Codir</b> · version complète, une rubrique par chapitre</span></label>
      <label><input type="radio" name="public" value="comex" ${saved.public==='comex'?'checked':''}> <span><b>Comex</b> · version resserrée, l’essentiel en une diapositive par rubrique</span></label>
    </div></fieldset>
    <fieldset><legend>Période</legend><div class="fiche-edit-grid presentation-period">
      <label>Période concernée<select name="periode">${presentationPeriods().map(p=>`<option value="${p.key}" ${p.key===(saved.periode||'ecran')?'selected':''}>${escape(p.label)}</option>`).join('')}</select></label>
      <label>Du<input type="date" name="debut" max="${civilToday()}" required></label>
      <label>Au<input type="date" name="fin" max="${civilToday()}" required></label>
    </div><p class="muted small presentation-period-note"></p></fieldset>
    <fieldset><legend>Rubriques</legend><div class="presentation-sections">${PRESENTATION_SECTIONS.map(([key,label])=>`<label><input type="checkbox" name="rubrique" value="${key}" ${chosen.has(key)?'checked':''}> ${escape(label)}</label>`).join('')}</div></fieldset>
    <fieldset><legend>Textes</legend><div class="fiche-edit-grid">
      <label>Titre<input name="titre" maxlength="90" placeholder="Tableau de bord RH" value="${escape(saved.titre||'')}"></label>
      <label>Sous-titre<input name="sous_titre" maxlength="140" placeholder="Codir · mois en cours" value="${escape(saved.sous_titre||'')}"></label>
      <label>Mention de confidentialité<input name="mention" maxlength="60" placeholder="Confidentiel Codir et Comex" value="${escape(saved.mention||'')}"></label>
    </div></fieldset>
    <p class="muted small">Couleurs, police, objectifs et textes par défaut : fichier <code>modeles/presentation.json</code>.</p>
    <p class="form-error" role="alert" hidden></p>
    <div class="fiche-edit-actions"><button type="button" class="secondary" data-presentation-cancel>Annuler</button><button type="submit" class="primary">Générer le PowerPoint</button></div>
  </form>`;
  const form=dialog.querySelector('form'),error=form.querySelector('.form-error');
  // Période : celle de l'écran par défaut, une période toute prête ou des dates libres.
  const periodSelect=form.elements.periode,from=form.elements.debut,to=form.elements.fin,note=form.querySelector('.presentation-period-note');
  const applyPeriod=()=>{
    const period=presentationPeriods().find(p=>p.key===periodSelect.value);
    if(period&&period.key!=='perso'){from.value=period.start;to.value=period.end;}
    else if(period?.key==='perso'&&saved.debut&&saved.fin&&!from.dataset.touched){from.value=saved.debut;to.value=saved.fin;}
    from.readOnly=to.readOnly=periodSelect.value!=='perso';
    note.textContent=periodSelect.value==='ecran'?'Mêmes dates que les filtres du Tableau de bord. Les autres filtres (population, directions…) restent ceux de l’écran.':'Les effectifs sont photographiés à la date de fin ; turnover, absentéisme et mouvements sont calculés sur la période. Les autres filtres restent ceux de l’écran.';
  };
  periodSelect.onchange=applyPeriod;from.oninput=to.oninput=()=>{from.dataset.touched='1';};applyPeriod();
  dialog.querySelector('[data-presentation-cancel]').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>dialog.remove());
  form.addEventListener('submit',async event=>{
    event.preventDefault();error.hidden=true;
    const data=new FormData(form),rubriques=data.getAll('rubrique');
    if(!rubriques.length){error.textContent='Choisissez au moins une rubrique.';error.hidden=false;return;}
    if(!from.value||!to.value||from.value>to.value||to.value>civilToday()){error.textContent='Vérifiez la période : le début doit précéder la fin, qui ne peut pas dépasser aujourd’hui.';error.hidden=false;return;}
    const choice={public:data.get('public'),periode:periodSelect.value,debut:from.value,fin:to.value,rubriques,titre:String(data.get('titre')||'').trim(),sous_titre:String(data.get('sous_titre')||'').trim(),mention:String(data.get('mention')||'').trim()};
    try{localStorage.setItem('synapse-presentation',JSON.stringify(choice));}catch{}
    const query=new URLSearchParams(presentationQuery);query.set('public',choice.public);query.set('debut',from.value);query.set('date',to.value);
    for(const key of rubriques)query.append('rubrique',key);
    for(const key of ['titre','sous_titre','mention'])if(choice[key])query.set(key,choice[key]);
    const submit=form.querySelector('[type="submit"]');submit.disabled=true;submit.textContent='Génération…';
    try{
      const res=await fetch('/api/adp/presentation.pptx?'+query);
      if(!res.ok){const body=await res.json().catch(()=>({}));throw new Error(res.status===404?'Le serveur tourne encore avec l’ancienne version : arrêtez-le (Ctrl+C), lancez « npm install » puis « npm run dev », et rechargez la page.':body.error||`Génération impossible (réponse du serveur : ${res.status}).`);}
      const url=URL.createObjectURL(await res.blob()),link=Object.assign(document.createElement('a'),{href:url,download:`Synapse360-tableau-de-bord-${choice.public}-${(query.get('date')||'').slice(0,10)}.pptx`});
      document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
      dialog.close();message('Présentation générée.');
    }catch(err){error.textContent=err instanceof TypeError?'Serveur injoignable : vérifiez qu’il est bien lancé.':err.message;error.hidden=false;submit.disabled=false;submit.textContent='Générer le PowerPoint';}
  });
  document.body.append(dialog);dialog.showModal();
}

// Nom de fichier téléchargé sans accents : Chrome ignore un nom accentué et enregistre « download », sans extension.
const safeFileName=name=>String(name||'document').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’'«»]/g,'-').replace(/[^\x20-\x7E]/g,'-');
async function downloadReport(button, url, filename) {
  button.disabled = true;
  try {
    const response = await fetch(url);
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error || 'Le fichier est indisponible.');
    }
    const blobUrl = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = safeFileName(filename);
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  } catch (error) {
    message(error.message || 'Le téléchargement a échoué.');
  } finally {
    button.disabled = false;
  }
}

// ---- 8.6 Suivi des visites médicales ----
function buildMedicales() {
  if (currentView !== 'adp' || !canOpenTab('medicales')) return;
  const dialog = document.querySelector('#med-dialog');
  const form = document.querySelector('#med-form');
  const type = document.querySelector('#med-type');
  const date = document.querySelector('#med-date');
  const next = document.querySelector('#med-next');
  const error = document.querySelector('#med-error');
  const status = document.querySelector('#med-status');
  const filter = document.querySelector('#med-filter');
  const search = document.querySelector('#med-search');
  const exportButton = document.querySelector('#med-export');
  const tbody = document.querySelector('#med-rows');
  const labels = { upcoming: 'À planifier', overdue: 'En retard', missing: 'À renseigner', ok: 'À jour' };
  const statusLabel = row => row.status === 'missing' && !row.date ? 'Aucune visite' : labels[row.status];
  let rows = [];
  date.max = TODAY;

  function displayRows() {
    const shown = filterVisits(rows, filter.value, search.value);
    status.innerHTML = `<strong>${shown.length}</strong> dossier${shown.length > 1 ? 's' : ''} dans la liste.`;
    exportButton.disabled = !shown.length;
    tbody.innerHTML = shown.map(row => `<tr>
      <td><strong class="med-name">${escape(row.prenom)} ${escape(row.nom)}</strong><small class="med-id">Matricule ${escape(row.empId)}</small></td>
      <td>${escape(row.poste || '—')}</td><td>${fmt(row.date)}</td><td>${escape(VISIT_LABELS[row.type] || row.type || '—')}</td>
      <td><strong class="med-next">${fmt(row.nextDate)}</strong>${row.days == null ? '' : `<small class="med-delay${row.days < 0 ? ' is-late' : ''}">${row.days < 0 ? `${Math.abs(row.days)} j de retard` : row.days === 0 ? 'aujourd’hui' : row.days === 1 ? 'demain' : `dans ${row.days} j`}</small>`}</td>
      <td><span class="med-status ${row.status === 'upcoming' ? (row.days < 15 ? 'overdue' : row.days < 30 ? 'soon' : 'ok') : row.status === 'missing' ? 'info' : row.status}">${statusLabel(row)}${row.status === 'upcoming' ? (row.days < 15 ? ' · urgent' : row.days < 30 ? ' · bientôt' : '') : ''}</span></td>
      <td><div class="med-row-actions"><button type="button" class="button-secondary med-edit" data-med="${escape(row.empId)}">${icon(row.date ? 'plus' : 'edit')}<span class="button-label">${row.date ? 'Nouvelle visite' : 'Saisir'}</span></button><button type="button" class="button-tertiary" data-med-dossier="${escape(row.empId)}" title="Historique des visites dans le dossier">${icon('history')}<span class="button-label">Dossier${row.count > 1 ? ` (${row.count})` : ''}</span></button></div></td>
    </tr>`).join('') || '<tr><td colspan="7">Aucune visite pour cette sélection.</td></tr>';
  }

  async function refresh() {
    status.textContent = 'Chargement des visites…';
    exportButton.disabled = true;
    try {
      const response = await fetch('/api/adp/visites');
      if (!response.ok) throw new Error('Impossible de charger le suivi des visites.');
      rows = (await response.json()).rows;
      displayRows();
    } catch (cause) {
      rows = [];
      tbody.replaceChildren();
      status.textContent = cause.message;
    }
  }

  function toggleNext() {
    const periodic = type.value === 'périodique';
    next.disabled = periodic;
    document.querySelector('#med-next-group').hidden = periodic;
    document.querySelector('#med-date-hint').hidden = !periodic;
  }

  filter.onchange = displayRows;
  search.oninput = displayRows;
  type.onchange = toggleNext;
  document.querySelector('#med-cancel').onclick = () => dialog.close();
  exportButton.onclick = () => downloadReport(exportButton,
    `/api/adp/visites.xlsx?filter=${encodeURIComponent(filter.value)}&q=${encodeURIComponent(search.value)}`,
    `Synapse360-visites-medicales-${TODAY}.xlsx`);
  tbody.onclick = event => {
    const dossier = event.target.closest('[data-med-dossier]');
    if (dossier) { suiviFocus = 'medical'; openDossier(dossier.dataset.medDossier, 'suivi'); return; }
    const button = event.target.closest('[data-med]');
    if (!button) return;
    const row = rows.find(item => item.empId === button.dataset.med);
    if (!row) return;
    document.querySelector('#med-employee').value = row.empId;
    document.querySelector('#med-dialog-title').textContent = 'Nouvelle visite de ' + row.prenom + ' ' + row.nom;
    // Chaque saisie ajoute une visite à l'historique : formulaire vierge, la précédente reste conservée.
    date.value = '';
    type.value = '';
    next.value = '';
    error.hidden = true;
    toggleNext();
    dialog.showModal();
  };
  form.onsubmit = async event => {
    event.preventDefault();
    const save = form.querySelector('[type=submit]');
    error.hidden = true;
    save.disabled = true;
    try {
      const payload = { empId: document.querySelector('#med-employee').value, date: date.value, type: type.value, nextDate: next.disabled ? null : next.value };
      const response = await fetch('/api/adp/visites', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || 'Enregistrement impossible.');
      dialog.close();
      message('Visite enregistrée.');
      await refresh();
    } catch (cause) {
      error.textContent = cause.message;
      error.hidden = false;
    } finally {
      save.disabled = false;
    }
  };
  refresh();
}

// Le menu des modules est dessiné une fois le profil connu (init) : plus de menu provisoire « Modules ».
configureView();
init();

// ============================
// IMPORT DES COLLABORATEURS
// ============================
const IMPORT_ICONS = {
  upload:'<path d="M12 21V9m0 0 4 4m-4-4-4 4M5 3h14"/>',
  download:'<path d="M12 3v12m0 0 4-4m-4 4-4-4M5 21h14"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  warning:'<path d="M12 3 2 20h20L12 3zM12 9v5m0 4h.01"/>',
  info:'<circle cx="12" cy="12" r="10"/><path d="M12 11v6m0-10h.01"/>',
  clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  document:'<path d="M14 2H5v20h14V7zM14 2v5h5M8 11h8m-8 4h8m-8 4h4"/>',
  refresh:'<path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5"/>',
  x:'<path d="M6 6l12 12M18 6 6 18"/>',
  file:'<path d="M14 2H5v20h14V7zM14 2v5h5"/>'
};
function impIcon(name){return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IMPORT_ICONS[name]||IMPORT_ICONS.info}</svg>`;}

let importState = {
  type: 'dossier',
  csvContent: null,
  filename: null,
  mode: 'create_modify',
  analysis: null,
  editedRows: {}, // line -> { col: newVal }
  filterState: 'all',
  isExecuting: false,
  lastImportStatus: null,
  currentStep: 1
};

function initImport(){
  const connected = DATA ? DATA.collaborateurs.find(e => e.id === DATA.connectedUserId) : null;
  const isRHAdmin = connected && connected.role === 'RH_ADMIN' && (!DATA.demo || sandboxWritable());

  if (!isRHAdmin) {
    // Masquer la barre d'import pour les non-RH_ADMIN
    const toolbar = document.querySelector('#import-toolbar');
    if (toolbar) toolbar.style.display = 'none';
    return;
  }

  document.querySelector('#btn-import-csv').addEventListener('click', openImportWizard);
  document.querySelector('#btn-import-alerts').addEventListener('click', openImportAlerts);
  document.querySelector('#btn-import-history').addEventListener('click', openHistory);
  document.querySelector('#import-close').addEventListener('click', closeImportWizard);
  document.querySelector('#history-close').addEventListener('click', () => document.querySelector('#history-modal').hidden = true);
  document.querySelector('#import-alerts-close').addEventListener('click', () => document.querySelector('#import-alerts-modal').hidden = true);
  document.querySelector('#import-report-close').addEventListener('click', closeImportReport);
  document.querySelector('#import-report-modal').addEventListener('keydown', event => { if (event.key === 'Escape') closeImportReport(); });

  // Charger l'historique pour mettre à jour le bouton d'alertes
  refreshImportAlertButton();
}

// ---- Bouton « Alertes d'import » ----
async function refreshImportAlertButton(){
  const btn = document.querySelector('#btn-import-alerts');
  const label = btn.querySelector('.import-alert-label');
  try {
    const res = await fetch('/api/import/history');
    if (!res.ok) return;
    const { history } = await res.json();
    if (!history || history.length === 0) {
      btn.className = 'import-alert-btn neutral';
      label.textContent = 'Aucun import';
    } else {
      const last = history[0];
      if (last.status === 'success') {
        btn.className = 'import-alert-btn green';
        label.textContent = `Dernier import : réussi (${last.summary.created} créés, ${last.summary.modified} modifiés)`;
      } else if (last.status === 'partial') {
        btn.className = 'import-alert-btn orange';
        label.textContent = `Dernier import : partiel (${last.summary.rejected} rejetées, ${last.summary.warnings} vigilances)`;
      } else {
        btn.className = 'import-alert-btn red';
        label.textContent = `Dernier import : rejeté`;
      }
    }
  } catch (e) { /* silencieux en démo */ }
}

// ---- Assistant d'import ----
function openImportWizard(){
  importState = { type: 'dossier', csvContent: null, filename: null, mode: 'create_modify', analysis: null, editedRows: {}, filterState: 'all', isExecuting: false, lastImportStatus: null, currentStep: 1 };
  document.querySelector('#import-modal').hidden = false;
  renderImportStep();
}

function closeImportWizard(){
  document.querySelector('#import-modal').hidden = true;
}

function renderImportStep(){
  const body = document.querySelector('#import-modal-body');
  const foot = document.querySelector('#import-modal-foot');
  const title = document.querySelector('#import-modal-title');
  const stepPill = document.querySelector('#import-modal-step');
  const setTitle = (step) => { title.textContent = 'Import des collaborateurs'; if (stepPill) stepPill.textContent = step; };
  document.querySelector('#import-modal .import-wizard')?.classList.toggle('is-wide', importState.currentStep === 2 && importState.type !== 'gta');

  if (importState.currentStep === 1) {
    setTitle('Étape 1 : fichier et mode');
    body.innerHTML = `
      <div class="import-step">
        <label for="import-file-type" id="import-file-type-label">Type de fichier</label>
        <select id="import-file-type">
          <option value="dossier" ${importState.type === 'dossier' ? 'selected' : ''}>Dossier collaborateur — hors GTA</option>
          <option value="gta" ${importState.type === 'gta' ? 'selected' : ''}>Données GTA — gestion des temps et des activités</option>
        </select>
        <div class="import-file-zone">
          <span class="import-file-label" id="import-file-label">Fichier CSV</span>
          <div class="file-chooser">
            <span class="file-chooser-icon">${impIcon('file')}</span>
            <span class="file-chooser-text"><strong>Choisir un fichier</strong><small id="import-file-name">${importState.filename ? escape(importState.filename) : 'Aucun fichier n’a été sélectionné'}</small></span>
            <label class="button-secondary file-chooser-button" for="import-file-input">Parcourir</label>
            <input type="file" id="import-file-input" class="visually-hidden" accept=".csv,text/csv" aria-labelledby="import-file-label">
          </div>
          <p class="muted small">${importState.type === 'gta'
            ? 'CSV UTF-8. Une ligne par demande de congé, d’absence ou de télétravail. Dates AAAA-MM-JJ et demi-journées matin ou apres-midi.'
            : 'CSV UTF-8. Une ligne par collaborateur, identifié par id_collaborateur. Dates AAAA-MM-JJ ou JJ/MM/AAAA.'}</p>
          <a class="text-button" href="/api/import/template?type=${importState.type}">${impIcon('download')} Télécharger la matrice vierge</a>
          ${importState.type === 'gta' ? `<a class="text-button" href="/api/import/export?type=gta">${impIcon('download')} Exporter les données</a>` : ''}
        </div>
        <div class="import-mode-group" ${importState.type === 'gta' ? 'hidden' : ''}>
          <h3>Mode d’import</h3>
          <label class="import-mode-opt"><input type="radio" name="import-mode" value="create_modify" checked><div><strong>Ajouter les nouveaux et actualiser les existants</strong><p class="muted small">Matricule inconnu : ajout. Matricule existant : seules les données différentes sont mises à jour. Les personnes absentes du fichier sont conservées.</p></div></label>
          <label class="import-mode-opt"><input type="radio" name="import-mode" value="create"><div><strong>Création uniquement</strong><p class="muted small">Créer uniquement les identifiants inexistants ; signaler ceux déjà présents.</p></div></label>
          <label class="import-mode-opt"><input type="radio" name="import-mode" value="modify"><div><strong>Modification uniquement</strong><p class="muted small">Modifier uniquement les identifiants existants ; signaler les inconnus.</p></div></label>
        </div>
        <div id="import-file-info" class="import-file-info" hidden></div>
      </div>`;
    foot.innerHTML = `<button type="button" class="button-tertiary" id="import-step1-cancel">Annuler</button><button type="button" class="button-primary" id="import-step1-next" disabled>Analyser le fichier →</button>`;

    enhanceSelect(document.querySelector('#import-file-type'), { labelledBy: 'import-file-type-label' });
    document.querySelector('#import-file-type').addEventListener('change', event => {
      Object.assign(importState, { type: event.target.value, csvContent: null, filename: null, analysis: null, editedRows: {}, filterState: 'all' });
      renderImportStep();
    });
    const fileInput = document.querySelector('#import-file-input');
    fileInput.addEventListener('change', handleFileSelect);
    document.querySelector('#import-step1-next').addEventListener('click', analyzeFile);
    document.querySelector('#import-step1-cancel').addEventListener('click', closeImportWizard);
  }

  else if (importState.currentStep === 2) {
    setTitle('Étape 2 : aperçu et contrôles');
    if (importState.type === 'gta') renderGtaImport(body, foot);
    else renderPreview(body, foot);
  }

  else if (importState.currentStep === 3) {
    setTitle('Étape 3 : confirmation');
    renderConfirm(body, foot);
  }

  else if (importState.currentStep === 4) {
    setTitle('Résultat');
    renderResult(body, foot);
  }
}

// ---- Étape 1 : sélection du fichier ----
function handleFileSelect(e){
  const input = e.target;
  const file = input.files[0];
  Object.assign(importState, { csvContent: null, analysis: null, editedRows: {}, filterState: 'all' });
  document.querySelector('#import-step1-next').disabled = true;
  document.querySelector('#import-file-info').hidden = true;
  if (!file) return;
  importState.filename = file.name;
  const chosen = document.querySelector('#import-file-name');
  if (chosen) chosen.textContent = file.name;
  const reader = new FileReader();
  reader.onload = () => {
    if (!input.isConnected || input.files[0] !== file || document.querySelector('#import-modal').hidden) return;
    importState.csvContent = reader.result;
    const info = document.querySelector('#import-file-info');
    info.hidden = false;
    const lineCount = reader.result.split('\n').filter(l => l.trim()).length;
    info.innerHTML = `<div class="import-file-card">${impIcon('file')}<div><strong>${escape(file.name)}</strong><p class="muted small">${lineCount} lignes · ${(file.size/1024).toFixed(1)} Ko</p></div></div>`;
    document.querySelector('#import-step1-next').disabled = false;
  };
  reader.onerror = () => {
    if (input.isConnected && input.files[0] === file && !document.querySelector('#import-modal').hidden) {
      message('Impossible de lire le fichier CSV.');
    }
  };
  reader.readAsText(file, 'UTF-8');
}

// ---- Étape 1 → analyse ----
async function analyzeFile(){
  const mode = document.querySelector('input[name="import-mode"]:checked').value;
  importState.mode = mode;
  const next = document.querySelector('#import-step1-next');
  const state = importState;
  document.querySelector('#import-file-type').disabled = true;
  document.querySelector('#import-file-input').disabled = true;
  next.disabled = true;
  next.textContent = 'Analyse en cours…';
  try {
    const res = await fetch('/api/import/analyze?type=' + state.type, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csvContent: importState.csvContent, filename: importState.filename, mode, userId: DATA.connectedUserId })
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || 'Analyse indisponible.');
    if (state !== importState || document.querySelector('#import-modal').hidden) return;
    state.analysis = result;
    state.currentStep = 2;
    renderImportStep();
  } catch (err) {
    if (!next.isConnected || document.querySelector('#import-modal').hidden) return;
    document.querySelector('#import-file-type').disabled = false;
    document.querySelector('#import-file-input').disabled = false;
    message('Erreur lors de l\'analyse : ' + err.message);
    next.disabled = false;
    next.textContent = 'Analyser le fichier →';
  }
}

// Accord singulier / pluriel des comptes de l'assistant d'import (« 1 ligne », « 2 lignes » ; 0 et 1 au singulier).
const countOf = (n, one, many) => `${n} ${n > 1 ? many : one}`;

function renderGtaImport(body, foot) {
  const state = importState;
  const result = state.analysis;
  const summary = result.summary;
  const issues = [
    ...(result.fileErrors || []),
    ...result.rows.flatMap(row => [...row.errors, ...row.warnings].map(issue => ({ ...issue, line: row.line })))
  ];
  body.innerHTML = `
    <div class="import-preview">
      ${summary ? `<p>${countOf(summary.read, 'demande lue', 'demandes lues')} · ${result.status === 'success' ? countOf(summary.created, 'créée', 'créées') : `${summary.created} à créer`} · ${summary.unchanged} sans modification · ${countOf(summary.rejected, 'rejetée', 'rejetées')}</p>` : ''}
      ${result.fileError ? `<p>${escape(result.fileError)}</p>` : ''}
      ${issues.length ? `<ul class="import-error-list">${issues.map(issue =>
        `<li><strong>Ligne ${issue.line} · ${escape(issue.column)}</strong> — ${escape(issue.problem)}</li>`).join('')}</ul>` : ''}
    </div>`;
  foot.innerHTML = `
    <button class="text-button" id="import-gta-back">Changer de fichier</button>
    <button class="text-button" id="import-gta-close">Fermer</button>
    ${result.status === 'ready' && summary.created ? '<button class="primary" id="import-gta-confirm">Confirmer l’import</button>' : ''}`;
  document.querySelector('#import-gta-back').addEventListener('click', () => {
    state.currentStep = 1;
    renderImportStep();
  });
  document.querySelector('#import-gta-close').addEventListener('click', closeImportWizard);
  const confirm = document.querySelector('#import-gta-confirm');
  confirm?.addEventListener('click', async () => {
    confirm.disabled = true;
    document.querySelector('#import-gta-back').disabled = true;
    try {
      const response = await fetch('/api/import/execute?type=gta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvContent: state.csvContent })
      });
      const output = await response.json();
      if (!response.ok) throw new Error(output.error || 'Import indisponible.');
      if (state !== importState || document.querySelector('#import-modal').hidden) return;
      state.analysis = output;
      renderImportStep();
    } catch (error) {
      if (!confirm.isConnected || document.querySelector('#import-modal').hidden) return;
      message('Erreur lors de l’import GTA : ' + error.message);
      confirm.disabled = false;
      document.querySelector('#import-gta-back').disabled = false;
    }
  });
}

// ---- Étape 2 : aperçu ----
// Boutons ◀ ▶ : défilement d'une largeur visible, désactivés aux extrémités.
function bindImportScroll(){
  const wrap = document.querySelector('#import-table-wrap');
  const buttons = [...document.querySelectorAll('[data-import-scroll]')];
  if (!wrap || !buttons.length) return;
  const sticky = () => [...wrap.querySelectorAll('thead th')].slice(0, 2).reduce((width, th) => width + th.offsetWidth, 0);
  const update = () => {
    const max = wrap.scrollWidth - wrap.clientWidth;
    buttons[0].disabled = wrap.scrollLeft <= 1;
    buttons[1].disabled = wrap.scrollLeft >= max - 1;
    buttons[0].closest('.import-scroll-nav').hidden = max <= 1;
  };
  buttons.forEach(button => button.addEventListener('click', () => {
    wrap.scrollBy({ left: Number(button.dataset.importScroll) * Math.max(120, wrap.clientWidth - sticky() - 40), behavior: 'smooth' });
  }));
  wrap.addEventListener('scroll', update, { passive: true });
  new ResizeObserver(update).observe(wrap);
  update();
}

// Lignes qui seront écrites : créations ou modifications sans erreur (vigilances comprises, à accepter au bilan).
function importableRowsOf(analysis){
  return (analysis.rows || []).filter(r => r.state !== 'error' && (r.action === 'create' || r.action === 'modify'));
}
// Explication des identifiants en double, qui ne sont pas traités de la même façon selon le type d'import.
function duplicateNote(analysis, type){
  const lines = (analysis.rows || []).filter(r => r.errors?.some(e => /Identifiant dupliqué/.test(e.problem)));
  if (!lines.length) return '';
  const ids = [...new Set(lines.map(r => r.id))].join(', ');
  return type === 'dossier'
    ? `Identifiant en double (${ids}) : dans l’import de la matrice dossier, toutes les lignes portant cet identifiant sont rejetées, pour ne pas écraser un collaborateur par erreur.`
    : `Identifiant en double (${ids}) : seule la seconde ligne est rejetée, la première est importée.`;
}

function renderPreview(body, foot){
  const a = importState.analysis;

  // Fichier entièrement rejeté
  if (a.status === 'rejected' && (!a.rows || a.rows.length === 0)) {
    body.innerHTML = `<div class="import-rejected"><div class="import-status-badge red">${impIcon('warning')} Fichier rejeté</div><p>${escape(a.fileError || 'Le fichier ne peut pas être importé.')}</p>${a.fileErrors ? `<ul class="import-error-list">${a.fileErrors.map(e => `<li><strong>Ligne ${e.line}</strong> — ${escape(e.column)} : ${escape(e.problem)} ${escape(e.fix)}</li>`).join('')}</ul>` : ''}</div>`;
    foot.innerHTML = `<button class="text-button" id="import-back-step1">← Changer de fichier</button><button class="text-button" id="import-cancel">Annuler</button>`;
    document.querySelector('#import-back-step1').addEventListener('click', () => { importState.currentStep = 1; renderImportStep(); });
    document.querySelector('#import-cancel').addEventListener('click', closeImportWizard);
    return;
  }

  const s = a.summary;
  const validRows = a.rows.filter(r => r.state === 'valid');
  const warningRows = a.rows.filter(r => r.state === 'warning');
  const errorRows = a.rows.filter(r => r.state === 'error');

  body.innerHTML = `
    <div class="import-preview">
      <div class="import-summary-row">
        <span class="imp-stat"><strong>${s.read}</strong> ${s.read > 1 ? 'lues' : 'lue'}</span>
        <span class="imp-stat green"><strong>${s.created}</strong> ${s.created > 1 ? 'créations' : 'création'}</span>
        <span class="imp-stat blue"><strong>${s.modified}</strong> ${s.modified > 1 ? 'modifications' : 'modification'}</span>
        <span class="imp-stat muted"><strong>${s.unchanged}</strong> sans modification</span>
        <span class="imp-stat red"><strong>${s.rejected}</strong> ${s.rejected > 1 ? 'rejetées' : 'rejetée'}</span>
        <span class="imp-stat orange"><strong>${s.warnings}</strong> ${s.warnings > 1 ? 'vigilances' : 'vigilance'}</span>
      </div>
      <div class="import-filter-bar">
        <label class="import-filter-opt"><input type="radio" name="imp-filter" value="all" ${importState.filterState==='all'?'checked':''}> Toutes (${a.rows.length})</label>
        <label class="import-filter-opt"><input type="radio" name="imp-filter" value="valid" ${importState.filterState==='valid'?'checked':''}> Valides (${validRows.length})</label>
        <label class="import-filter-opt"><input type="radio" name="imp-filter" value="warning" ${importState.filterState==='warning'?'checked':''}> Vigilances (${warningRows.length})</label>
        <label class="import-filter-opt"><input type="radio" name="imp-filter" value="error" ${importState.filterState==='error'?'checked':''}> Erreurs (${errorRows.length})</label>
        <button class="text-button" id="imp-download-rejected" ${errorRows.length===0?'disabled':''}>${impIcon('download')} Lignes rejetées</button>
        <button class="text-button" id="imp-download-corrected">${impIcon('download')} CSV corrigé</button>
      </div>
      <div class="import-scroll-nav" role="group" aria-label="Défilement horizontal du tableau">
        <span class="muted small">Défiler le tableau</span>
        <button type="button" class="icon-button" data-import-scroll="-1" aria-label="Faire défiler le tableau vers la gauche">◀</button>
        <button type="button" class="icon-button" data-import-scroll="1" aria-label="Faire défiler le tableau vers la droite">▶</button>
      </div>
      <div class="import-table-wrap" id="import-table-wrap" tabindex="0" aria-label="Lignes du fichier importé">
        <table class="import-preview-table">
          <thead><tr><th>Ligne</th><th>ID</th><th>Action</th><th>État</th><th>Nom</th><th>Prénom</th><th>Poste</th><th>Contrat</th><th>Service</th><th>Manager</th><th>Détails</th></tr></thead>
          <tbody id="imp-preview-tbody"></tbody>
        </table>
      </div>
    </div>`;

  renderPreviewRows();
  bindImportScroll();

  // Boutons du footer : l'import partiel est possible dès qu'au moins une ligne est importable.
  const importable = importableRowsOf(a);
  const hasValid = importable.length > 0;
  foot.innerHTML = `
    <button class="text-button" id="import-back-step1">← Changer de fichier</button>
    <button class="text-button" id="import-cancel">Annuler</button>
    <button class="secondary" id="import-preview-report">${impIcon('file')} Voir le rapport</button>
    ${hasValid
      ? `${errorRows.length ? `<span class="muted small import-partial-note">${errorRows.length > 1 ? `${errorRows.length} lignes en erreur seront ignorées` : '1 ligne en erreur sera ignorée'}. Vous pourrez ${errorRows.length > 1 ? 'les' : 'la'} corriger et ${errorRows.length > 1 ? 'les' : 'la'} réimporter plus tard.</span>` : ''}<button class="primary" id="import-go-confirm">Étape suivante : bilan →</button>`
      : `<span class="muted small">${errorRows.length ? 'Aucune ligne valide à importer : corrigez les erreurs.' : 'Aucune modification à importer.'}</span>`}`;
  document.querySelector('#import-preview-report').addEventListener('click', () => openImportReport({ preview: true }));

  document.querySelector('#import-back-step1').addEventListener('click', () => { importState.currentStep = 1; renderImportStep(); });
  document.querySelector('#import-cancel').addEventListener('click', closeImportWizard);
  if (hasValid) document.querySelector('#import-go-confirm').addEventListener('click', () => { importState.currentStep = 3; renderImportStep(); });

  // Filtres
  document.querySelectorAll('input[name="imp-filter"]').forEach(r => r.addEventListener('change', e => { importState.filterState = e.target.value; renderPreviewRows(); }));
  document.querySelector('#imp-download-rejected').addEventListener('click', downloadRejected);
  document.querySelector('#imp-download-corrected').addEventListener('click', downloadCorrected);
}

function renderPreviewRows(){
  const a = importState.analysis;
  const tbody = document.querySelector('#imp-preview-tbody');
  let rows = a.rows;
  if (importState.filterState === 'valid') rows = rows.filter(r => r.state === 'valid');
  else if (importState.filterState === 'warning') rows = rows.filter(r => r.state === 'warning');
  else if (importState.filterState === 'error') rows = rows.filter(r => r.state === 'error');

  tbody.innerHTML = rows.map(r => {
    // Ligne en erreur : jamais écrite, badge gris « Ignorée » (plus de badge Création / Modification).
    const actionLabel = r.state === 'error' ? 'Ignorée' : r.action === 'create' ? 'Création' : r.action === 'modify' ? 'Modification' : r.action === 'none' ? 'Sans modification' : r.action === 'exists' ? 'Déjà présent' : r.action === 'unknown' ? 'Inconnu' : '—';
    const actionClass = r.state === 'error' ? 'ignored' : r.action;
    const stateBadge = r.state === 'valid' ? `<span class="row-state valid">${impIcon('check')} Valide</span>` : r.state === 'warning' ? `<span class="row-state warning">${impIcon('warning')} Vigilance</span>` : `<span class="row-state error">${impIcon('x')} Erreur</span>`;
    const details = [];
    if (r.errors && r.errors.length) r.errors.forEach(e => details.push(`<div class="row-detail error"><strong>${escape(e.column || 'structure')}</strong> : ${escape(e.problem)}${e.value && !/Reçu :/.test(e.problem) ? ` <em>Reçu : « ${escape(e.value)} »</em>.` : ''} ${escape(e.fix)}</div>`));
    if (r.warnings && r.warnings.length) r.warnings.forEach(w => details.push(`<div class="row-detail warning"><strong>${escape(w.column)}</strong> : ${escape(w.problem)} ${escape(w.fix)}</div>`));
    if (r.changes && r.changes.length) r.changes.forEach(c => details.push(c.field === 'id_manager'
      ? `<div class="row-detail change"><strong>Manager</strong> : ${escape(c.oldLabel || c.oldValue || '—')} → ${escape(c.newLabel || c.newValue || '—')}</div>`
      : `<div class="row-detail change"><strong>${escape(c.column)}</strong> : « ${escape(c.oldValue ?? '—')} » → « ${escape(c.newValue)} »</div>`));
    const edited = importState.editedRows[r.line];
    const nomVal = edited?.nom ?? r.data.nom ?? '';
    const prenomVal = edited?.prenom ?? r.data.prenom ?? '';
    const posteVal = edited?.intitule_poste ?? r.data.intitule_poste ?? '';
    const contratVal = edited?.type_contrat ?? r.data.type_contrat ?? '';
    const serviceVal = edited?.code_service ?? r.data.code_service ?? '';
    const isEditable = r.state === 'error' || r.state === 'warning';
    const editAttrs = isEditable ? 'contenteditable="true" class="cell-edit"' : 'class="cell-readonly"';
    return `<tr class="row-${r.state}"><td>${r.line}</td><td>${escape(r.id)}</td><td><span class="action-tag ${actionClass}">${actionLabel}</span></td><td>${stateBadge}</td><td ${editAttrs} data-line="${r.line}" data-col="nom">${escape(nomVal)}</td><td ${editAttrs} data-line="${r.line}" data-col="prenom">${escape(prenomVal)}</td><td ${editAttrs} data-line="${r.line}" data-col="intitule_poste">${escape(posteVal)}</td><td ${editAttrs} data-line="${r.line}" data-col="type_contrat">${escape(contratVal)}</td><td ${editAttrs} data-line="${r.line}" data-col="code_service">${escape(serviceVal)}</td><td class="cell-readonly import-manager-cell">${escape(r.managerLabel || '—')}</td><td class="details-cell">${details.join('') || '<span class="muted small">—</span>'}</td></tr>`;
  }).join('');

  // Cellules éditables
  tbody.querySelectorAll('.cell-edit').forEach(cell => {
    cell.addEventListener('blur', () => {
      const line = cell.dataset.line;
      const col = cell.dataset.col;
      const newVal = cell.textContent.trim();
      if (!importState.editedRows[line]) importState.editedRows[line] = {};
      importState.editedRows[line][col] = newVal;
      message(`Cellule corrigée (ligne ${line}, colonne ${col}). Relancez l'analyse pour valider.`);
    });
  });
}

async function downloadRejected(){
  const res = await fetch('/api/import/rejected?type=dossier', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ csvContent: importState.csvContent, filename: importState.filename, mode: importState.mode })
  });
  const blob = await res.blob();
  triggerDownload(blob, 'lignes_rejetees.csv');
}

async function downloadCorrected(){
  // Construire les lignes corrigées depuis l'aperçu + éditions
  const a = importState.analysis;
  const headers = a.headers;
  const rows = a.rows.map(r => {
    const edited = importState.editedRows[r.line] || {};
    const data = {};
    headers.forEach(h => { data[h] = edited[h] ?? r.data[h] ?? ''; });
    return { line: r.line, data };
  });
  const res = await fetch('/api/import/corrected', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rows, headers })
  });
  const blob = await res.blob();
  triggerDownload(blob, 'csv_corrige.csv');
}

function triggerDownload(blob, filename){
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = safeFileName(filename);
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

// ---- Étape 3 : confirmation ----
function renderConfirm(body, foot){
  const a = importState.analysis;
  const s = a.summary;
  const importableRows = a.rows.filter(r => r.state === 'valid' && (r.action === 'create' || r.action === 'modify'));
  const warningRows = a.rows.filter(r => r.state === 'warning' && (r.action === 'create' || r.action === 'modify'));
  const rejectedCount = a.rows.filter(r => r.state === 'error').length;
  const unchangedCount = a.rows.filter(r => r.action === 'none' && r.state !== 'error').length;

  const isPartial = rejectedCount > 0 || warningRows.length > 0;
  const totalToImport = importableRows.length + (warningRows.length > 0 ? warningRows.length : 0);

  body.innerHTML = `
    <div class="import-confirm">
      <div class="import-confirm-bilan">
        <h3>Bilan prévisionnel</h3>
        <dl>
          <div><dt>Lignes lues</dt><dd>${s.read}</dd></div>
          <div><dt>Collaborateurs à créer</dt><dd class="green">${importableRows.filter(r => r.action === 'create').length}</dd></div>
          <div><dt>Collaborateurs à modifier</dt><dd class="blue">${importableRows.filter(r => r.action === 'modify').length + warningRows.filter(r => r.action === 'modify').length}</dd></div>
          <div><dt>Sans modification</dt><dd>${unchangedCount}</dd></div>
          <div><dt>Lignes ignorées/rejetées</dt><dd class="red">${rejectedCount}</dd></div>
          <div><dt>Lignes avec vigilance</dt><dd class="orange">${warningRows.length}</dd></div>
        </dl>
      </div>
      ${isPartial ? `
      <div class="import-confirm-partial">
        <h3>Import partiel</h3>
        <p>Cet import est <strong>partiel</strong> : ${rejectedCount > 1 ? `${rejectedCount} lignes seront ignorées` : `${rejectedCount} ligne sera ignorée`}${warningRows.length > 0 ? ` et ${warningRows.length > 1 ? `${warningRows.length} lignes contiennent des vigilances` : '1 ligne contient une vigilance'}` : ''}.</p>
        <p>Si vous continuez, <strong>${countOf(totalToImport, 'ligne', 'lignes')}</strong> ${totalToImport > 1 ? 'seront importées' : 'sera importée'} et <strong>${countOf(rejectedCount, 'ligne', 'lignes')}</strong> ${rejectedCount > 1 ? 'seront ignorées' : 'sera ignorée'}.</p>
        ${duplicateNote(a, importState.type) ? `<p class="muted small import-duplicate-note">${escape(duplicateNote(a, importState.type))}</p>` : ''}
        ${warningRows.length > 0 ? `
        <div class="import-warning-list">
          <h4>Vigilances à accepter explicitement :</h4>
          ${warningRows.map(r => `<label class="import-warn-opt"><input type="checkbox" class="warn-accept" data-line="${r.line}"><div>${r.warnings.map(w => `<span><strong>Ligne ${r.line}</strong> — ${escape(w.column)} : ${escape(w.problem)} ${escape(w.fix)}</span>`).join('')}</div></label>`).join('')}
        </div>` : ''}
        <label class="import-confirm-opt"><input type="checkbox" id="confirm-partial"> Je confirme l'import de ${countOf(totalToImport, 'ligne', 'lignes')} et l'abandon de ${countOf(rejectedCount, 'ligne', 'lignes')}</label>
      </div>` : `
      <div class="import-confirm-full">
        <p>Toutes les lignes sont valides. <strong>${countOf(totalToImport, 'ligne', 'lignes')}</strong> ${totalToImport > 1 ? 'seront importées' : 'sera importée'}.</p>
      </div>`}
      ${rejectedCount > 0 ? `<div class="import-actions-bar"><button class="text-button" id="import-back-preview">← Corriger les anomalies</button></div>` : ''}
    </div>`;

  foot.innerHTML = `
    <button class="text-button" id="import-cancel-final">Annuler</button>
    ${isPartial ? `<button class="primary" id="import-partial-final" disabled>Importer uniquement les lignes valides</button>` : `<button class="primary" id="import-full-final">Confirmer et importer</button>`}`;

  document.querySelector('#import-cancel-final').addEventListener('click', closeImportWizard);
  if (rejectedCount > 0) {
    document.querySelector('#import-back-preview').addEventListener('click', () => { importState.currentStep = 2; renderImportStep(); });
  }
  if (isPartial) {
    const confirmCb = document.querySelector('#confirm-partial');
    const partialBtn = document.querySelector('#import-partial-final');
    // Chaque vigilance doit être cochée par l'utilisateur (rien n'est pré-coché), en plus de la confirmation de l'import partiel.
    const warnBoxes = [...document.querySelectorAll('.warn-accept')];
    const sync = () => { partialBtn.disabled = !confirmCb.checked || warnBoxes.some(box => !box.checked); };
    [confirmCb, ...warnBoxes].forEach(box => box.addEventListener('change', sync));
    partialBtn.addEventListener('click', () => executeImportAction());
  } else {
    document.querySelector('#import-full-final').addEventListener('click', () => executeImportAction());
  }
}

// ---- Étape 4 : exécution et résultat ----
async function executeImportAction(){
  const a = importState.analysis;
  const importableRows = a.rows.filter(r => r.state === 'valid' && (r.action === 'create' || r.action === 'modify'));
  const warningRows = a.rows.filter(r => r.state === 'warning' && (r.action === 'create' || r.action === 'modify'));
  const acceptedRowLines = [...importableRows.map(r => r.line), ...warningRows.map(r => r.line)];
  const acceptedWarnings = warningRows.map(r => r.line).filter(line => {
    const cb = document.querySelector(`.warn-accept[data-line="${line}"]`);
    return cb && cb.checked;
  });

  // État « En cours »
  const body = document.querySelector('#import-modal-body');
  const foot = document.querySelector('#import-modal-foot');
  body.innerHTML = `<div class="import-progress"><div class="spinner"></div><p>Import en cours… Les écritures sont en cours. Ne fermez pas cette fenêtre.</p></div>`;
  foot.innerHTML = '';

  try {
    // Re-vérifier : recharger les données fraîches côté serveur
    const res = await fetch('/api/import/execute?type=dossier', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        csvContent: importState.csvContent,
        filename: importState.filename,
        mode: importState.mode,
        userId: DATA.connectedUserId,
        acceptedRowLines,
        acceptedWarnings
      })
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || 'Import indisponible.');
    importState.analysis = { ...result, headers: a.headers };
    importState.currentStep = 4;
    renderImportStep();
    refreshImportAlertButton();
  } catch (err) {
    body.innerHTML = `<div class="import-rejected"><div class="import-status-badge red">${impIcon('warning')} Échec technique</div><p>L'import a échoué : ${escape(err.message)}. Aucune écriture n'a été effectuée.</p></div>`;
    foot.innerHTML = `<button class="text-button" id="import-cancel">Fermer</button>`;
    document.querySelector('#import-cancel').addEventListener('click', closeImportWizard);
  }
}

function renderResult(body, foot){
  const r = importState.analysis;
  const s = r.summary;
  const statusClass = r.status === 'success' ? 'green' : r.status === 'partial' ? 'orange' : 'red';
  const statusLabel = r.status === 'success' ? 'Import réussi' : r.status === 'partial' ? 'Import partiel' : 'Fichier rejeté';
  const statusIcon = r.status === 'success' ? 'check' : r.status === 'partial' ? 'warning' : 'x';

  body.innerHTML = `
    <div class="import-result">
      <div class="import-status-badge ${statusClass}">${impIcon(statusIcon)} ${statusLabel}</div>
      <div class="import-result-bilan">
        <dl>
          <div><dt>Lignes lues</dt><dd>${s.read}</dd></div>
          <div><dt>Collaborateurs créés</dt><dd class="green">${s.created}</dd></div>
          <div><dt>Collaborateurs modifiés</dt><dd class="blue">${s.modified}</dd></div>
          <div><dt>Sans modification</dt><dd>${s.unchanged}</dd></div>
          <div><dt>Lignes ignorées/rejetées</dt><dd class="red">${s.rejected}</dd></div>
          <div><dt>Lignes avec vigilance</dt><dd class="orange">${s.warnings}</dd></div>
        </dl>
      </div>
      ${r.rows && r.rows.filter(row => row.state === 'error').length > 0 ? `
      <div class="import-result-errors">
        <h4>Lignes rejetées</h4>
        <ul class="import-error-list">
          ${r.rows.filter(row => row.state === 'error').slice(0, 20).map(row => `<li><strong>Ligne ${row.line}</strong> — ${row.errors.map(e => `${escape(e.column)} : ${escape(e.problem)}`).join(' | ')}</li>`).join('')}
        </ul>
        ${r.rows.filter(row => row.state === 'error').length > 20 ? '<p class="muted small">… et ' + (r.rows.filter(row => row.state === 'error').length - 20) + ' autres. Téléchargez le rapport complet.</p>' : ''}
      </div>` : ''}
      ${r.fileError ? `<div class="import-result-errors"><p>${escape(r.fileError)}</p></div>` : ''}
      <div class="import-result-actions">
        <button class="secondary" id="result-view-report">${impIcon('file')} Voir le rapport</button>
        <button class="secondary" id="result-download-rejected" ${r.rows && r.rows.filter(row => row.state === 'error').length > 0 ? '' : 'disabled'}>${impIcon('download')} Lignes rejetées</button>
      </div>
    </div>`;

  foot.innerHTML = `<button class="text-button" id="result-close">Fermer</button>${r.status !== 'rejected' ? '<button class="text-button" id="result-new-import">Nouvel import</button>' : ''}`;
  document.querySelector('#result-close').addEventListener('click', () => { closeImportWizard(); if (r.status !== 'rejected') { window.location.reload(); } });
  if (r.status !== 'rejected') {
    document.querySelector('#result-new-import').addEventListener('click', () => { openImportWizard(); });
  }
  document.querySelector('#result-view-report').addEventListener('click', () => openImportReport(r.importId ? { id: r.importId } : { preview: true }));
  if (r.rows && r.rows.filter(row => row.state === 'error').length > 0) {
    document.querySelector('#result-download-rejected').addEventListener('click', downloadRejected);
  }
}

// ---- Rapport d'import (panneau consultable + téléchargements Excel et CSV) ----
let importReportState = null;
function reportRequest(source, format){
  if (source.id) return fetch(`/api/import/report/${encodeURIComponent(source.id)}?type=dossier&format=${format}`);
  return fetch(`/api/import/report?type=${encodeURIComponent(importState.type)}&format=${format}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ csvContent: importState.csvContent, filename: importState.filename, mode: importState.mode })
  });
}
async function openImportReport(source){
  const modal = document.querySelector('#import-report-modal');
  const body = document.querySelector('#import-report-body');
  const foot = document.querySelector('#import-report-foot');
  importReportState = { source, filter: 'all', report: null, opener: document.activeElement };
  body.innerHTML = '<p class="muted">Chargement du rapport…</p>';
  foot.innerHTML = '';
  modal.hidden = false;
  document.querySelector('#import-report-close').focus();
  try {
    const res = await reportRequest(source, 'json');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Rapport indisponible.');
    if (importReportState?.source !== source) return;
    importReportState.report = data.report;
    renderImportReport();
  } catch (err) {
    body.innerHTML = `<p class="muted">Impossible d’afficher le rapport : ${escape(err.message)}</p>`;
  }
}
function closeImportReport(){
  document.querySelector('#import-report-modal').hidden = true;
  const opener = importReportState?.opener;
  importReportState = null;
  if (opener?.isConnected) opener.focus();
}
function renderImportReport(){
  const { report: r, filter } = importReportState;
  const s = r.summary || {};
  const preview = r.kind === 'previsionnel';
  document.querySelector('#import-report-title').textContent = preview ? 'Rapport d’import prévisionnel' : 'Rapport d’import';
  const statusClass = r.status === 'success' ? 'green' : r.status === 'partial' ? 'orange' : 'red';
  const show = key => filter === 'all' || filter === key;
  const issueList = (items, tone) => `<ul class="import-report-issues">${items.map(item => `<li class="${tone}"><strong>${escape(item.column || '—')}</strong> : ${escape(item.problem)}${item.value !== undefined && item.value !== '' && !/Reçu :/.test(item.problem) ? ` <em>Reçu : « ${escape(item.value)} »</em>` : ''}${item.fix ? ` <span class="muted">${escape(item.fix)}</span>` : ''}</li>`).join('')}</ul>`;
  const who = row => `${escape(row.prenom)} ${escape(row.nom)}`.trim() || '—';
  const empty = text => `<p class="muted small">${text}</p>`;
  const counts = { imported: r.imported.length, rejected: r.rejected.length, warnings: r.warnings.length };
  document.querySelector('#import-report-body').innerHTML = `
    <div class="import-report">
      <div class="import-report-head">
        <div class="import-status-badge ${statusClass}">${impIcon(statusClass === 'green' ? 'check' : statusClass === 'orange' ? 'warning' : 'x')} ${escape(r.statusLabel || '')}${preview ? ' · prévisionnel' : ''}</div>
        <dl class="import-report-meta">
          <div><dt>Fichier</dt><dd>${escape(r.filename || 'import.csv')}</dd></div>
          <div><dt>Date</dt><dd>${r.date ? new Date(r.date).toLocaleString(globalThis.SynapseI18n?.locale||'fr-FR') : '—'}</dd></div>
          <div><dt>Auteur</dt><dd>${escape(r.author || '—')}</dd></div>
          <div><dt>Type d’import</dt><dd>${escape(r.typeLabel || '')}</dd></div>
          <div><dt>Mode</dt><dd>${escape(r.modeLabel || '')}</dd></div>
        </dl>
      </div>
      <div class="import-summary-row">
        <span class="imp-stat"><strong>${s.read || 0}</strong> lues</span>
        <span class="imp-stat green"><strong>${s.created || 0}</strong> ${preview ? 'à créer' : 'créées'}</span>
        <span class="imp-stat blue"><strong>${s.modified || 0}</strong> ${preview ? 'à modifier' : 'modifiées'}</span>
        <span class="imp-stat muted"><strong>${s.unchanged || 0}</strong> inchangées</span>
        <span class="imp-stat red"><strong>${s.rejected || 0}</strong> rejetées</span>
        <span class="imp-stat orange"><strong>${s.warnings || 0}</strong> vigilances</span>
      </div>
      ${r.notes?.length ? `<div class="import-report-notes">${r.notes.map(note => `<p>${impIcon('info')} ${escape(note)}</p>`).join('')}</div>` : ''}
      <div class="import-filter-bar" role="radiogroup" aria-label="Filtrer le rapport">
        ${[['all', 'Tout', counts.imported + counts.rejected + counts.warnings], ['imported', preview ? 'À importer' : 'Importées', counts.imported], ['rejected', 'Rejetées', counts.rejected], ['warnings', 'Vigilances', counts.warnings]]
          .map(([key, label, count]) => `<label class="import-filter-opt"><input type="radio" name="imp-report-filter" value="${key}" ${filter === key ? 'checked' : ''}> ${label} (${count})</label>`).join('')}
      </div>
      ${show('imported') ? `<section class="import-report-section"><h3>${preview ? 'Lignes à importer' : 'Lignes importées'} · ${counts.imported}</h3>${counts.imported ? `<div class="table-scroll"><table class="import-report-table"><thead><tr><th>Ligne</th><th>ID</th><th>Collaborateur</th><th>Action</th><th>Colonnes modifiées</th></tr></thead><tbody>${r.imported.map(row => `<tr><td>${row.line}</td><td>${escape(row.id)}</td><td>${who(row)}</td><td><span class="action-tag ${escape(row.action)}">${escape(row.actionLabel || '')}</span></td><td>${row.columns.length ? escape(row.columns.join(', ')) : '<span class="muted">—</span>'}</td></tr>`).join('')}</tbody></table></div>` : empty(r.notes?.some(n => /antérieur/.test(n)) ? 'Détail non disponible pour cet import.' : 'Aucune ligne.')}</section>` : ''}
      ${show('rejected') ? `<section class="import-report-section"><h3>Lignes rejetées · ${counts.rejected}</h3>${counts.rejected ? `<div class="table-scroll"><table class="import-report-table"><thead><tr><th>Ligne</th><th>ID</th><th>Collaborateur</th><th>Erreurs</th></tr></thead><tbody>${r.rejected.map(row => `<tr class="row-error"><td>${row.line}</td><td>${escape(row.id)}</td><td>${who(row)}</td><td>${issueList(row.errors, 'error')}</td></tr>`).join('')}</tbody></table></div>` : empty('Aucune ligne rejetée.')}</section>` : ''}
      ${show('warnings') ? `<section class="import-report-section"><h3>Vigilances · ${counts.warnings}</h3>${counts.warnings ? `<div class="table-scroll"><table class="import-report-table"><thead><tr><th>Ligne</th><th>ID</th><th>Collaborateur</th><th>Vigilances</th></tr></thead><tbody>${r.warnings.map(row => `<tr class="row-warning"><td>${row.line}</td><td>${escape(row.id)}</td><td>${who(row)}${row.imported === false ? '<small class="muted"> · non importée</small>' : ''}</td><td>${issueList(row.warnings, 'warning')}</td></tr>`).join('')}</tbody></table></div>` : empty('Aucune vigilance.')}</section>` : ''}
    </div>`;
  document.querySelector('#import-report-foot').innerHTML = `
    <button type="button" class="text-button" id="import-report-done">Fermer</button>
    <button type="button" class="secondary" data-report-download="csv">${impIcon('download')} CSV</button>
    <button type="button" class="primary" data-report-download="xlsx">${impIcon('download')} Excel</button>`;
  document.querySelector('#import-report-done').addEventListener('click', closeImportReport);
  document.querySelectorAll('input[name="imp-report-filter"]').forEach(input => input.addEventListener('change', event => { importReportState.filter = event.target.value; renderImportReport(); document.querySelector(`input[name="imp-report-filter"][value="${event.target.value}"]`)?.focus(); }));
  document.querySelectorAll('[data-report-download]').forEach(button => button.addEventListener('click', () => downloadImportReport(button)));
}
async function downloadImportReport(button){
  const format = button.dataset.reportDownload;
  const { source, report } = importReportState;
  button.disabled = true;
  try {
    const res = await reportRequest(source, format);
    if (!res.ok) { const error = await res.json().catch(() => ({})); throw new Error(error.error || 'Téléchargement impossible.'); }
    const day = String(report.date || '').slice(0, 10);
    triggerDownload(await res.blob(), `rapport_import${report.kind === 'previsionnel' ? '_previsionnel' : ''}_${day}.${format}`);
  } catch (err) {
    message(err.message);
  } finally {
    button.disabled = false;
  }
}

// ---- Modal alertes d'import ----
async function openImportAlerts(){
  const modal = document.querySelector('#import-alerts-modal');
  const body = document.querySelector('#import-alerts-body');
  const title = document.querySelector('#import-alerts-title');
  body.innerHTML = '<p class="muted">Chargement…</p>';
  modal.hidden = false;
  try {
    const res = await fetch('/api/import/history');
    if (!res.ok) throw new Error('Historique indisponible');
    const { history } = await res.json();
    if (!history || history.length === 0) {
      title.textContent = "Alertes d'import";
      body.innerHTML = `<div class="import-empty"><p class="muted">Aucun import n'a encore été effectué.</p><p class="muted small">Cliquez sur « Importer un fichier CSV » pour commencer.</p></div>`;
      return;
    }
    const last = history[0];
    const statusClass = last.status === 'success' ? 'green' : last.status === 'partial' ? 'orange' : 'red';
    const statusLabel = last.status === 'success' ? 'Réussi' : last.status === 'partial' ? 'Partiel' : 'Rejeté';
    title.textContent = "Alertes d'import — Dernier import";
    body.innerHTML = `
      <div class="import-alerts-detail">
        <div class="import-status-badge ${statusClass}">${impIcon(statusClass === 'green' ? 'check' : statusClass === 'orange' ? 'warning' : 'x')} ${statusLabel}</div>
        <div class="import-alert-meta">
          <p><strong>Fichier :</strong> ${escape(last.filename)}</p>
          <p><strong>Date :</strong> ${new Date(last.date).toLocaleString(globalThis.SynapseI18n?.locale||'fr-FR')}</p>
          <p><strong>Mode :</strong> ${escape(last.mode)}</p>
        </div>
        <div class="import-result-bilan">
          <dl>
            <div><dt>Lignes lues</dt><dd>${last.summary.read}</dd></div>
            <div><dt>Créés</dt><dd class="green">${last.summary.created}</dd></div>
            <div><dt>Modifiés</dt><dd class="blue">${last.summary.modified}</dd></div>
            <div><dt>Rejetées</dt><dd class="red">${last.summary.rejected}</dd></div>
            <div><dt>Vigilances</dt><dd class="orange">${last.summary.warnings}</dd></div>
          </dl>
        </div>
        ${last.rejectedLines && last.rejectedLines.length > 0 ? `<div class="import-result-errors"><h4>Lignes rejetées</h4><ul class="import-error-list">${last.rejectedLines.slice(0, 15).map(l => `<li><strong>Ligne ${l.line}</strong> — ${escape(l.id)} : ${l.errors.map(e => escape(e.problem)).join(' | ')}</li>`).join('')}</ul></div>` : ''}
        ${last.warningLines && last.warningLines.length > 0 ? `<div class="import-result-errors"><h4>Vigilances</h4><ul class="import-error-list">${last.warningLines.slice(0, 15).map(l => `<li><strong>Ligne ${l.line}</strong> — ${escape(l.id)} : ${l.warnings.map(w => escape(w.problem)).join(' | ')}</li>`).join('')}</ul></div>` : ''}
        <button class="secondary" id="alerts-see-history">Voir l'historique complet</button>
      </div>`;
    document.querySelector('#alerts-see-history').addEventListener('click', () => {
      document.querySelector('#import-alerts-modal').hidden = true;
      openHistory();
    });
  } catch (err) {
    body.innerHTML = `<p class="muted">Impossible de charger l'historique : ${escape(err.message)}</p>`;
  }
}

// ---- Modal historique ----
async function openHistory(){
  const modal = document.querySelector('#history-modal');
  const body = document.querySelector('#history-modal-body');
  body.innerHTML = '<p class="muted">Chargement…</p>';
  modal.hidden = false;
  try {
    const res = await fetch('/api/import/history');
    if (!res.ok) throw new Error('Historique indisponible');
    const { history } = await res.json();
    if (!history || history.length === 0) {
      body.innerHTML = "<p class=\"muted\">Aucun import dans l'historique.</p>";
      return;
    }
    body.innerHTML = `
      <div class="import-history-list">
        ${history.map(h => {
          const cls = h.status === 'success' ? 'green' : h.status === 'partial' ? 'orange' : 'red';
          const label = h.status === 'success' ? 'Réussi' : h.status === 'partial' ? 'Partiel' : 'Rejeté';
          return `<div class="history-item"><div class="history-status ${cls}">${impIcon(cls === 'green' ? 'check' : cls === 'orange' ? 'warning' : 'x')} ${label}</div><div class="history-info"><strong>${escape(h.filename)}</strong><p class="muted small">${new Date(h.date).toLocaleString(globalThis.SynapseI18n?.locale||'fr-FR')} · Mode : ${escape(h.mode)}</p><p class="muted small">${h.summary.created} créés · ${h.summary.modified} modifiés · ${h.summary.rejected} rejetées${h.summary.warnings > 0 ? ' · ' + h.summary.warnings + ' vigilances' : ''}</p></div><button type="button" class="secondary history-report" data-report-id="${escape(h.id)}">${impIcon('file')} Voir le rapport</button></div>`;
        }).join('')}
      </div>`;
    body.querySelectorAll('[data-report-id]').forEach(button => button.addEventListener('click', () => openImportReport({ id: button.dataset.reportId })));
  } catch (err) {
    body.innerHTML = `<p class="muted">Impossible de charger l'historique.</p>`;
  }
}

// Lancer l'init import après le init() principal
const origInit = init;
// init() est déjà appelé ci-dessus ; on attend que DATA soit chargé
// On utilise un petit polling car init() est async
let initImportAttempts = 0;
function waitForDataAndInitImport(){
  if (DATA) { initImport(); }
  else if (initImportAttempts < 50) { initImportAttempts++; setTimeout(waitForDataAndInitImport, 100); }
}
waitForDataAndInitImport();

