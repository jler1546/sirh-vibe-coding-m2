// Rapport BI RH : PDF A4, graphiques simples et périmètre explicitement tracé.
// Aucune dépendance externe, pas de donnée nominative ni de donnée médicale.
import { buildAdpAnalytics, buildRemuneration, civilToday, formatMeanTenure, QUALITY_CHECKS } from './adp-rules.js';

const W=595,H=842,LEFT=40,RIGHT=555,INK='#22383f',TEAL='#627f83',
  LIGHT='#e2eced',SAND='#eee2ca',GREY='#60747c',WHITE='#ffffff',BRAND_DENSE='#1B2B4E',CLAY='#E08A6D';
// Logo Synapse 360 (assets/logos/synapse360-icone-32.svg) tracé en vectoriel dans le PDF :
// anneau ouvert de 15 unités (trait 6, extrémités arrondies) et deux points de 4,5 unités,
// dans un carré de 48 unités ramené à `size` points, coin supérieur gauche en (x, top).
function brandLogoOps(x, top, size, ring, dot) {
  const f = n => n.toFixed(3);
  const arc = (cx, cy, r, from, to, segments) => {
    const rad = d => d * Math.PI / 180, step = (to - from) / segments, parts = [];
    parts.push(`${f(cx + r * Math.cos(rad(from)))} ${f(cy + r * Math.sin(rad(from)))} m`);
    for (let i = 0; i < segments; i += 1) {
      const a = rad(from + i * step), b = rad(from + (i + 1) * step), k = 4 / 3 * Math.tan((b - a) / 4);
      const x1 = cx + r * Math.cos(a), y1 = cy + r * Math.sin(a), x2 = cx + r * Math.cos(b), y2 = cy + r * Math.sin(b);
      parts.push(`${f(x1 - k * r * Math.sin(a))} ${f(y1 + k * r * Math.cos(a))} ${f(x2 + k * r * Math.sin(b))} ${f(y2 - k * r * Math.cos(b))} ${f(x2)} ${f(y2)} c`);
    }
    return parts.join(' ');
  };
  const scale = size / 48;
  return [
    'q', `${f(scale)} 0 0 ${f(-scale)} ${x} ${top} cm`,
    `${ring} RG 6 w 1 J`, `${arc(24, 24, 15, -9.98, 279.98, 4)} S`,
    `${ring} rg`, `${arc(24, 24, 4.5, 0, 360, 4)} h f`,
    `${dot} rg`, `${arc(34.61, 13.39, 4.5, 0, 360, 4)} h f`,
    'Q',
  ].join('\n');
}

const rgb=hex=>{
  const n=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
  return n.map(v=>v.toFixed(3)).join(' ');
};
function encode(text) {
  const mapping={ '€':'\x80','’':"'",'‘':"'",'–':'-','—':'-','…':'...',
    '‑':'-','\u202f':' ','\u00a0':' ','•':'-' };
  return Array.from(String(text??'')).map(ch=>{
    if(Object.hasOwn(mapping,ch))return mapping[ch];
    return ch.codePointAt(0)<=255?ch:'?';
  }).join('').replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');
}
const short=(value,n=38)=>String(value??'—').length>n?String(value).slice(0,n-1)+'…':String(value??'—');
const fmtValue=value=>new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1}).format(Number(value||0));
function pdfBytes(pages) {
  const objects=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids ['+pages.map((_,i)=>(5+2*i)+' 0 R').join(' ')+'] /Count '+pages.length+' >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
  ];
  pages.forEach((page,i)=>{
    const stream=page.join('\n');
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(6+2*i)+' 0 R >>');
    objects.push('<< /Length '+Buffer.byteLength(stream,'latin1')+' >>\nstream\n'+stream+'\nendstream');
  });
  const chunks=[Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n','latin1')];
  const offsets=[];let position=chunks[0].length;
  objects.forEach((object,index)=>{
    offsets.push(position);
    const b=Buffer.from((index+1)+' 0 obj\n'+object+'\nendobj\n','latin1');
    chunks.push(b);position+=b.length;
  });
  const xref=position;
  let index='xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n';
  offsets.forEach(offset=>{index+=String(offset).padStart(10,'0')+' 00000 n \n';});
  chunks.push(Buffer.from(index,'latin1'));
  chunks.push(Buffer.from('trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n','latin1'));
  return Buffer.concat(chunks);
}
export function generateBiPdf({people=[],services={},filters={},today=civilToday(),analysis=null,turnover=null,absenteeism=null,equality=null}) {
  const summary=analysis?.summary||buildAdpAnalytics(people,services,today);
  const pages=[];let ops=[],y=0;
  const fill=(x,baseline,width,height,color)=>{
    ops.push(rgb(color)+' rg '+x+' '+baseline+' '+width+' '+height+' re f');
  };
  const text=(x,baseline,value,size=9,bold=false,color=INK)=>{
    ops.push(rgb(color)+' rg BT /F'+(bold?'2':'1')+' '+size+' Tf 1 0 0 1 '+x+' '+baseline+' Tm ('+encode(value)+') Tj ET');
  };
  const ensure=height=>{if(y-height<76)newPage();};
  const hline=(at)=>fill(LEFT,at,RIGHT-LEFT,0.7,LIGHT);
  function newPage() {
    if(ops.length)pages.push(ops);
    ops=[];fill(0,H-91,W,91,BRAND_DENSE);
    ops.push(brandLogoOps(LEFT,H-22,22,rgb(WHITE),rgb(CLAY)));
    text(LEFT+30,H-37,'Synapse 360 | Effectifs et RH analytics',12,true,WHITE);
    text(LEFT,H-60,'Rapport genere le '+new Intl.DateTimeFormat('fr-FR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Paris'}).format(new Date()),9,false,WHITE);
    text(LEFT,H-78,'Photographie : '+today+'  |  Perimetre : '+short(filters.description||'Population active',62),8,false,WHITE);
    y=H-119;
  }
  function section(label) {
    ensure(38);
    text(LEFT,y,short(label,74),11,true,TEAL);
    y-=11;hline(y);y-=19;
  }
  function note(value) {
    const max=110;let str=String(value);
    while(str.length){const boundary=str.length>max?Math.max(1,str.lastIndexOf(' ',max)):str.length;const size=boundary===1?max:boundary;ensure(17);text(LEFT,y,str.slice(0,size),8,false,GREY);str=str.slice(size).trimStart();y-=15;}
  }
  function chart(title,entries,unit='personnes',denominator=summary.total) {
    section(title);
    if(!entries.length){text(LEFT,y,'Aucune donnee disponible pour cette selection.',9,false,GREY);y-=26;return;}
    const valid=entries.filter(([,v])=>Number.isFinite(Number(v)));
    const max=Math.max(...valid.map(([,v])=>Number(v)),1);
    for(const [label,value,sample] of valid) {
      ensure(23);
      const n=Number(value);
      text(LEFT,y,short(label,27),9,false,INK);
      fill(235,y-1,182,7,LIGHT);
      if(n>0)fill(235,y-1,182*n/max,7,TEAL);
      const val=unit==='ans'?(value==null?'—':fmtValue(n)+' ans'):fmtValue(n);
      text(425,y,val,9,true,INK);
      if(unit==='personnes'&&denominator>0)text(505,y,fmtValue(n*100/denominator)+' %',8,false,GREY);
      if(unit==='ans')text(505,y,'n='+String(sample||0),8,false,GREY);
      y-=22;
    }
    y-=8;
  }
  function cards() {
    const values=[
      ['EFFECTIF TOTAL',String(summary.total)],
      ['CONTRATS PRECAIRES',summary.precariousRate==null?'—':fmtValue(summary.precariousRate)+' %'],
      ['ANCIENNETE MOY.',formatMeanTenure(summary.meanTenure)],
      ['AGE MOYEN',summary.meanAge==null?'—':fmtValue(summary.meanAge)+' ans']
    ];
    const width=122,gap=9;const height=73;
    values.forEach(([label,value],i)=>{
      const x=LEFT+i*(width+gap);
      fill(x,y-height,width,height,i%2?SAND:LIGHT);
      text(x+10,y-22,label,7.1,true,GREY);
      text(x+10,y-51,value,String(value).length>12?11:15,true,TEAL);
    });
    y-=height+21;
  }
  function pie(){
    ensure(190);section('Effectifs par type de contrat');
    const colors=['#477681','#8f9c75','#b47756','#816d8f','#b6a166','#7b8992'];
    const cx=LEFT+65,cy=y-58,radius=52;let start=-Math.PI/2;
    if(!summary.total){note('Aucun collaborateur ne satisfait les filtres.');return;}
    summary.contracts.forEach(([label,count],i)=>{
      const angle=count/summary.total*Math.PI*2,end=start+angle;
      let path=rgb(colors[i%colors.length])+' rg '+cx+' '+cy+' m ';
      const steps=Math.max(2,Math.ceil(angle/.09));
      for(let step=0;step<=steps;step++){const a=start+angle*step/steps;path+=(cx+radius*Math.cos(a)).toFixed(2)+' '+(cy+radius*Math.sin(a)).toFixed(2)+' l ';}
      ops.push(path+'h f');start=end;
      fill(LEFT+145,y-i*18-4,8,8,colors[i%colors.length]);text(LEFT+160,y-i*18,short(label,25)+' : '+count+' ('+fmtValue(count*100/summary.total)+' %)',8,false,INK);
    });y-=144;
  }
  function ageHistogram(){
    const entries=[...summary.ageSexBands].reverse(),max=Math.max(...entries.flatMap(([,f,h])=>[f,h]),1);
    ensure(Math.min(520,entries.length*22+80));section('Pyramide des ages : femmes / hommes');
    text(LEFT+100,y,'Femmes',9,true,INK);text(LEFT+370,y,'Hommes',9,true,INK);y-=22;
    for(const [label,f,h] of entries){
      ensure(32);
      if(f)fill(LEFT+215-170*f/max,y-3,170*f/max,13,TEAL);
      if(h)fill(LEFT+300,y-3,170*h/max,13,'#b67858');
      text(LEFT+20,y,String(f),8,true,INK);text(LEFT+231,y,label.replace(' ans',''),8,false,INK);text(LEFT+485,y,String(h),8,true,INK);y-=22;
    }
    note(summary.unknownSexAge+' personnes avec un age connu et un sexe non renseigne.');y-=8;
  }

  function grid() {
    section('Croisement des effectifs : service / type de contrat');
    const labels=['CDI','CDD','Alternance','Stage','Autre'];
    const byService=new Map();
    people.forEach(p=>{
      const label=services[p.code_service]||p.code_service||'Sans service';
      if(!byService.has(label))byService.set(label,[]);
      byService.get(label).push(p);
    });
    const headerY=y;fill(LEFT,headerY-7,515,21,LIGHT);
    const starts=[45,279,334,384,432,481,531];
    ['Service','CDI','CDD','Alt.','Stage','Autre','Total'].forEach((lab,i)=>text(starts[i],headerY,lab,8,true,INK));
    y-=28;
    for(const [label,list] of [...byService].sort((a,b)=>b[1].length-a[1].length)){
      ensure(21);fill(LEFT,y-6,515,19,pages.length%2===0?WHITE:'#f6f8f7');
      text(45,y,short(label,38),8,false,INK);
      const counts=labels.map(key=>list.filter(p=>(labels.includes(p.type_contrat)?p.type_contrat:'Autre')===key).length);
      [...counts,list.length].forEach((n,i)=>text(starts[i+1],y,String(n),8,i===5,INK));
      y-=21;
    }
    y-=14;
  }
  newPage();
  section('Vue de synthese - filtre applique');
  cards();
  note('Perimetre : '+(filters.description||'Population fournie')+'.');
  note('Contrats precaires : '+summary.precarious+' / '+summary.total+' personnes. Anciennete : '+summary.tenureCount+' dates exploitables. Age : '+summary.ageCount+' dates exploitables.');
  pie();
  chart('Effectifs par service',summary.departments);
  ageHistogram();
  if(summary.unknownAge)note(summary.unknownAge+' date(s) de naissance manquante(s), exclue(s) de la repartition par age.');
  chart('Anciennete moyenne par service',summary.tenureByDepartment,'ans');
  chart('Anciennete moyenne par classification',summary.tenureByClassification,'ans');
  grid();
  section('ETP, mouvements et qualite');
  note('ETP calculables : '+(summary.fte==null?'Non renseigne':fmtValue(summary.fte))+' ; '+summary.fteKnown+' taux connus, '+summary.fteMissing+' manquants. Prestataires exclus du calcul ETP.');
  if(analysis)note(analysis.unclassifiedHire+' dates entree non renseignees et '+analysis.futureHire+' entrees futures dans le perimetre metier.');
  if(analysis)note('Periode du '+analysis.period.start+' au '+analysis.period.end+' : '+analysis.period.entrants+' entrees / '+analysis.period.leavers+' sorties. Memes filtres metier, toutes populations confondues.');
  note('Dossiers sans signalement : '+(summary.total-summary.quality.issuePeople)+' / '+summary.total+' ; '+summary.quality.errorPeople+' avec au moins une erreur.');
  const plain=text=>String(text).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’]/g,"'");
  for(const check of QUALITY_CHECKS)note((check.level==='erreur'?'Erreur - ':'A verifier - ')+plain(check.label)+' : '+summary.quality[check.key]+'.');
  for(const warning of summary.classificationWarnings||[])note('Referentiel : '+plain(warning));
  const pay=analysis?.remuneration||buildRemuneration(people,services);
  section('Remunerations');
  const money=value=>value==null?'Non renseigne':new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(value);
  note('Masse salariale brute mensuelle : '+money(pay.total)+'. Moyenne en equivalent temps plein : '+money(pay.fteMean)+'. Mediane ETP : '+money(pay.fteMedian)+'.');
  note('Projection annuelle brute : '+money(pay.annual)+'. Douze mois constants, hors cotisations patronales, pas une paie realisee.');
  note(pay.count+' salaires exploitables sur '+pay.employees+' salaries ; '+pay.missingIds.length+' montants manquants ou invalides. Prestataires exclus.');
  chart('Repartition par tranche de salaire',pay.bands);
  for(const [heading,groups] of [['Remuneration par service',pay.byService],['Remuneration par classification',pay.byClassification]]){
    section(heading);
    for(const row of groups)note(row.label+' : n='+row.count+' ; masse mensuelle '+money(row.total)+' ; moyenne '+money(row.mean)+' ; mediane '+money(row.median)+'.');
    if(!groups.length)note('Aucune donnee disponible.');
  }
  note('Honoraires des prestataires : '+money(pay.fees.total)+' par mois ; '+pay.fees.count+' montants renseignes, '+pay.fees.missing+' manquants ou invalides.');
  if(analysis){
    section('Mouvements mensuels');
    for(const [month,ins,outs,net] of analysis.period.months||[])note(month+' : '+ins+' entrees / '+outs+' sorties ; evolution nette '+net+'.');
  }
  const pct=value=>value==null?'non calculable':new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(value)+' %';
  if(turnover){
    section('Mouvements et turnover');
    note('Turnover : '+pct(turnover.turnover)+' = ((entrees + sorties) / 2) / effectif moyen, soit '+pct(turnover.annualized)+' sur 12 mois. Taux de sortie : '+pct(turnover.exitRate)+'. Taux d entree : '+pct(turnover.entryRate)+'.');
    note('Effectif : '+turnover.initial+' en debut de periode, '+turnover.final+' en fin de periode ; '+turnover.entrants+' entree(s), '+turnover.leavers+' sortie(s) dont '+turnover.resignations+' demission(s) ; '+turnover.earlyLeavers+' depart(s) de moins d un an d anciennete. Prestataires exclus.');
    for(const row of turnover.byService)note('Service '+row.label+' : effectif moyen '+fmtValue(row.average)+', '+row.entrants+' entree(s), '+row.leavers+' sortie(s), turnover '+pct(row.turnover)+'.');
    for(const row of turnover.reasons)note('Motif de sortie '+row.label+' : '+row.count+'.');
  }
  if(absenteeism){
    section('Absenteisme');
    note('Taux : '+pct(absenteeism.rate)+' = jours ouvres d absence / jours ouvres theoriques (quotite incluse, hors jours feries). '+fmtValue(absenteeism.absent)+' jours sur '+fmtValue(absenteeism.expected)+'.');
    note(absenteeism.stops+' arret(s), duree moyenne '+(absenteeism.averageLength==null?'-':fmtValue(absenteeism.averageLength)+' jours ouvres')+' ; '+absenteeism.people+' salarie(s) absent(s) au moins une fois sur '+absenteeism.workforce+' presents sur la periode ; '+fmtValue(absenteeism.daysPerEmployee)+' jours d absence par salarie. Cout estime : '+new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR',maximumFractionDigits:0}).format(absenteeism.cost||0)+' (salaire brut, hors charges).');
    for(const row of absenteeism.reasons)note(row.label+' : '+row.stops+' arret(s), '+fmtValue(row.days)+' jours, taux '+pct(row.rate)+'.');
    for(const row of absenteeism.byService)note('Service '+row.label+' : taux '+pct(row.rate)+' ('+fmtValue(row.absent)+' jours).');
    if(absenteeism.fictional)note('Demo : absences fictives.');
  }
  if(equality){
    section('Index egalite professionnelle - annee '+equality.period.start.slice(0,4));
    note('Note : '+(equality.calculable?equality.score+' / 100':'non calculable ('+equality.maxPoints+' points calculables, 75 minimum)')+'. Periode du '+equality.period.start+' au '+equality.period.end+' ; '+equality.size+' salaries retenus ('+equality.women+' femmes, '+equality.men+' hommes) ; bareme '+(equality.bracket==='large'?'250 salaries et plus':'50 a 249 salaries')+'.');
    for(const item of equality.indicators){
      const value=item.applicable===false?'non applicable':item.calculable?item.points+' / '+item.max+' points':'non calculable';
      const detail=item.key==='pay'&&item.calculable?' (ecart '+fmtValue(item.gap)+' %'+(item.favours?' en faveur des '+item.favours:'')+')':(item.key==='raises'||item.key==='promotions')&&item.calculable?' (ecart '+fmtValue(item.gap)+' points)':item.key==='maternity'&&item.calculable?' ('+item.raised+' / '+item.returns+' augmentees)':item.key==='top10'&&item.calculable?' ('+item.women+' femmes, '+item.men+' hommes)':'';
      note(item.label+' : '+value+detail+'.');
    }
    note('Index calcule sur toute l entreprise pour l annee civile, independamment des filtres du rapport.');
    if(equality.fictional)note('Demo : sexe et historique d augmentations, de promotions et de retours de conge maternite fictifs.');
  }
  section('Lecture et limites');
  note('Effectif = nombre de fiches du perimetre selectionne. Le taux de contrats courts inclut CDD, Stage et Alternance.');
  note('Anciennete = moyenne des dates entree valides, en annees et mois. Age = moyenne des dates de naissance valides. Les valeurs n indiquent les echantillons des moyennes.');
  note('Presence recalculee selon les dates connues. Services, contrats et classifications actuels : aucun historique fiable pour comparer les periodes.');
  note('Les taux sont calcules sur le perimetre filtre. Aucun indicateur individuel de sante. Remunerations agregees reservees aux RH.');
  if(!summary.total)note('Aucun collaborateur ne satisfait les filtres.');
  pages.push(ops);
  for(let i=0;i<pages.length;i++){
    const footer=pages[i];footer.push(rgb(LIGHT)+' rg '+LEFT+' 51 '+(RIGHT-LEFT)+' 1 re f');
    footer.push(rgb(GREY)+' rg BT /F1 8 Tf 1 0 0 1 '+LEFT+' 35 Tm ('+encode('Synapse 360 - Rapport RH')+') Tj ET');
    footer.push(rgb(GREY)+' rg BT /F1 8 Tf 1 0 0 1 485 35 Tm ('+encode('Page '+(i+1)+' / '+pages.length)+') Tj ET');
  }
  return pdfBytes(pages);
}
