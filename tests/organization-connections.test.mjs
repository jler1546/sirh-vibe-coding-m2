import test from 'node:test';
import assert from 'node:assert/strict';
import { organizationConnections } from '../organization-tree.js';
const card=(id,parentId,left,top,stackId=null,height=132)=>({id,parentId,left,top,width:244,height,stackId});
const start=edge=>edge.points[0],end=edge=>edge.points.at(-1);
function assertNoOverpaint(segments){
 for(let i=0;i<segments.length;i++)for(let j=i+1;j<segments.length;j++){
  const [[ax,ay],[bx,by]]=segments[i],[[cx,cy],[dx,dy]]=segments[j];
  if(ay===by&&cy===dy&&ay===cy)assert.ok(Math.min(bx,dx)<=Math.max(ax,cx));
  if(ax===bx&&cx===dx&&ax===cx)assert.ok(Math.min(by,dy)<=Math.max(ay,cy));
 }
}
test('liaisons : une carte alignée reçoit une ligne droite, même dans une colonne de feuilles',()=>{
 const [group]=organizationConnections([card('dg',null,100,0),card('assistant','dg',100,232,'leaf')]);
 assert.deepEqual(group.segments,[[[222,132],[222,232]]]);
 assert.deepEqual(end(group.edges[0]),[222,232]);
});
test('liaisons : même ligne de distribution pour responsables et feuilles isolées, sans détour latéral',()=>{
 const [group]=organizationConnections([card('perrin',null,400,0),card('manager','perrin',0,232),card('fontaine','perrin',320,232,'leaf'),card('other','perrin',640,232)]);
 assert.equal(group.edges.length,3);
 assert.deepEqual(end(group.edges.find(e=>e.childId==='fontaine')),[442,232]);
 assert.equal(group.segments.filter(([[,y],[,ey]])=>y===ey).length,1);
 assert.ok(group.edges.every(edge=>edge.points[1][1]===182));
 assertNoOverpaint(group.segments);
});
test('liaisons : rail latéral seulement pour les cartes sous la première dans une pile',()=>{
 const nodes=[card('manager',null,320,0),card('a','manager',100,232,'stack'),card('b','manager',100,434,'stack'),card('c','manager',100,636,'stack')];
 const [group]=organizationConnections(nodes);
 assert.deepEqual(end(group.edges[0]),[222,232]);
 assert.deepEqual(end(group.edges[1]),[100,500]);assert.deepEqual(end(group.edges[2]),[100,702]);
 assert.ok(group.edges.every(edge=>JSON.stringify(start(edge))==='[442,132]'));
 assertNoOverpaint(group.segments);
 // Aucun segment ne traverse l’intérieur d’une carte.
 for(const [[x,y],[ex,ey]] of group.segments)for(const node of nodes){
  if(x===ex&&x>node.left&&x<node.left+node.width)assert.ok(Math.min(ey,node.top+node.height)<=Math.max(y,node.top));
  if(y===ey&&y>node.top&&y<node.top+node.height)assert.ok(Math.min(ex,node.left+node.width)<=Math.max(x,node.left));
 }
});
test('liaisons : cartes de tailles différentes et responsables absents sans tronçon orphelin',()=>{
 const nodes=[card('parent',null,200,0),card('a','parent',0,232,null,160),card('b','parent',500,250),card('orphan','missing',900,200)];
 const groups=organizationConnections(nodes);assert.equal(groups.length,1);assert.equal(groups[0].edges.length,2);
 assertNoOverpaint(groups[0].segments);assert.deepEqual(organizationConnections([]),[]);
});

test('liaisons : assistante à droite reliée horizontalement, autres équipes reliées en dessous',()=>{
 const nodes=[card('dg',null,100,0),{...card('assistant','dg',404,0),sideReport:true},card('manager','dg',100,232)];
 const [group]=organizationConnections(nodes);
 assert.deepEqual(group.edges.find(e=>e.childId==='assistant').points,[[344,66],[404,66]]);
 assert.deepEqual(end(group.edges.find(e=>e.childId==='manager')),[222,232]);
 assertNoOverpaint(group.segments);
});
