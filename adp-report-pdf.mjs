// Rapport BI RH : PDF A4, graphiques simples et périmètre explicitement tracé.
// Aucune dépendance externe, pas de donnée nominative ni de donnée médicale.
import { buildAdpAnalytics, civilToday } from './adp-rules.js';

const W=595,H=842,LEFT=40,RIGHT=555,INK='#22383f',TEAL='#627f83',
  LIGHT='#e2eced',SAND='#eee2ca',GREY='#60747c',WHITE='#ffffff';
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
export function generateBiPdf({people=[],services={},filters={},today=civilToday()}) {
  const summary=buildAdpAnalytics(people,services,today);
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
    ops=[];fill(0,H-91,W,91,TEAL);
    text(LEFT,H-37,'SYNAPSE 360   |   PILOTAGE SOCIAL',15,true,WHITE);
    text(LEFT,H-60,'Analyse BI des effectifs - donnees fictives',9,false,WHITE);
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
    while(str.length){ensure(17);text(LEFT,y,str.slice(0,max),8,false,GREY);str=str.slice(max);y-=15;}
  }
  function chart(title,entries,unit='personnes') {
    section(title);
    if(!entries.length){text(LEFT,y,'Aucune donnee disponible pour cette selection.',9,false,GREY);y-=26;return;}
    const valid=entries.filter(([,v])=>Number.isFinite(Number(v)));
    const max=Math.max(...valid.map(([,v])=>Number(v)),1);
    for(const [label,value] of valid) {
      ensure(23);
      const n=Number(value);
      text(LEFT,y,short(label,27),9,false,INK);
      fill(235,y-1,182,7,LIGHT);
      if(n>0)fill(235,y-1,182*n/max,7,TEAL);
      const val=unit==='ans'?fmtValue(n)+' ans':fmtValue(n);
      text(425,y,val,9,true,INK);
      if(unit==='personnes'&&summary.total>0)text(505,y,fmtValue(n*100/summary.total)+' %',8,false,GREY);
      y-=22;
    }
    y-=8;
  }
  function cards() {
    const values=[
      ['SALARIES',String(summary.total)],
      ['CDD + ALT. + STAGE',String(summary.precarious)],
      ['ANCIENNETE MOY.',summary.meanTenure==null?'—':fmtValue(summary.meanTenure)+' ans'],
      ['AGE NON RENSEIGNE',String(summary.unknownAge)]
    ];
    const width=122,gap=9;const height=73;
    values.forEach(([label,value],i)=>{
      const x=LEFT+i*(width+gap);
      fill(x,y-height,width,height,i%2?SAND:LIGHT);
      text(x+10,y-22,label,7.1,true,GREY);
      text(x+10,y-51,value,17,true,TEAL);
    });
    y-=height+21;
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
  chart('Effectifs par type de contrat',summary.contracts);
  chart('Effectifs par service',summary.departments);
  chart('Effectifs par tranche d age (5 ans)',summary.ageBands);
  if(summary.unknownAge)note(summary.unknownAge+' date(s) de naissance manquante(s), exclue(s) de la repartition par age.');
  chart('Anciennete moyenne par service',summary.tenureByDepartment,'ans');
  chart('Anciennete moyenne par classification',summary.tenureByClassification,'ans');
  grid();
  section('Lecture et limites');
  note('Effectif = nombre de fiches du perimetre selectionne. Le taux de contrats courts inclut CDD, Stage et Alternance.');
  note('Anciennete calculee a partir de la date d embauche. Comparaisons etablies au meme jour, sans historique de snapshots.');
  note('Les taux sont calcules sur le perimetre filtre. Aucun indicateur individuel de sante ni aucune donnee de remuneration dans ce document.');
  if(!summary.total)note('Aucun collaborateur ne satisfait les filtres.');
  pages.push(ops);
  for(let i=0;i<pages.length;i++){
    const footer=pages[i];footer.push(rgb(LIGHT)+' rg '+LEFT+' 51 '+(RIGHT-LEFT)+' 1 re f');
    footer.push(rgb(GREY)+' rg BT /F1 8 Tf 1 0 0 1 '+LEFT+' 35 Tm ('+encode('Synapse 360 - simulation RH / usage pedagogique')+') Tj ET');
    footer.push(rgb(GREY)+' rg BT /F1 8 Tf 1 0 0 1 485 35 Tm ('+encode('Page '+(i+1)+' / '+pages.length)+') Tj ET');
  }
  return pdfBytes(pages);
}
