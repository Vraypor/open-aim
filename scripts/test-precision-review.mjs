import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createPrecisionReview, headMeasure} from '../app/site/local/precision-review.mjs';
import {grade, firstFinding, buildPrecisionPanel} from '../app/site/local/precision-review-view.mjs';

const eye={x:0,y:1,z:0}, straight={x:0,y:0,z:-1};
function sphere(eye,ray,part) {
  const v=Object.fromEntries(['x','y','z'].map(k=>[k,part.center[k]-eye[k]]));
  const depth=v.x*ray.x+v.y*ray.y+v.z*ray.z;
  const discriminant=part.radius**2-(v.x*v.x+v.y*v.y+v.z*v.z-depth**2);
  return discriminant>=0 && depth>=0?depth-Math.sqrt(discriminant):null;
}
const actors=[{id:4,bornTick:0,templateId:'a',alive:true,visible:true,position:{x:0,y:1,z:-25},behavior:{}}];
function frame(tick,overrides={}) {
  return {tick,dt:1/128,ready:true,eye,direction:straight,player:{position:eye,velocity:{x:1,y:0},yaw:0,pitch:0},
    weapon:'vandal',actors,templates:new Map([['a',{body:{shape:'humanoid'}}]]),head:a=>a.position,
    parts:a=>[{zone:'head',kind:'sphere',center:a.position,radius:.12}],
    hitTest:sphere,canSee:()=>true,...overrides};
}
test('equal angular error changes grade as the posed head recedes',()=>{
  const deg=.3*Math.PI/180, aim={x:Math.sin(deg),y:0,z:-Math.cos(deg)};
  function measure(z){return headMeasure(eye,aim,[{center:{x:0,y:1,z},radius:.12}],sphere,()=>true);}
  const near=measure(-8),far=measure(-35);
  assert.ok(near.onHead);assert.ok(!far.onHead);
  assert.ok(far.errorWidths>near.errorWidths*4);assert.ok(Math.abs(far.errorDeg-.3)<1e-9);
  assert.equal(near.rangeBand,'close');assert.equal(far.rangeBand,'long');
});
test('entry defers for readiness and occlusion and samples each actor life once',()=>{
  const r=createPrecisionReview();r.reset();r.frame(frame(1,{ready:false}));r.frame(frame(2,{canSee:()=>false}));
  r.frame(frame(3));assert.equal(r.drain([])[0].tick,3);
  r.frame(frame(4));assert.equal(r.drain([]),undefined);
  r.frame(frame(5,{actors:[{...actors[0],bornTick:5}]}));assert.equal(r.drain([])[0].bornTick,5);
  const out=r.finish(1/128);assert.equal(out.entries.length,2);assert.equal(out.entries[0].strictOk,true);
});
test('separates geometric head sightlines, noticed ticks and actual shots',()=>{
  const r=createPrecisionReview();r.reset();
  r.frame(frame(8,{actors:[actors[0],{...actors[0],id:7,behavior:{shooter:{lastSeenTick:8}}}]}));
  r.drain([{kind:'enemyShot',tick:8,actorId:4,damage:18}]);
  const out=r.finish(1/128);
  assert.deepEqual(out.exposures[0].actorIds,[4,7]);assert.deepEqual(out.exposures[0].noticedIds,[7]);
  assert.equal(out.exposures[1].shootingId,4);assert.equal(out.firstError.kind,'multiple-sightlines');
});
test('holding scores the attributable pre-spread aim and preserves actual miss evidence',()=>{
  const r=createPrecisionReview();r.reset();r.frame(frame(2,{mode:'holding'}));const [row]=r.drain([]);
  assert.equal(row.strictOk,null);
  const radians=.02;
  r.shot({tick:2,hitActorId:null,hitPart:null,direction:{x:Math.sin(radians),y:0,z:-Math.cos(radians)},
    aimDirection:straight,origin:eye,movementDeg:.7,firingErrorDeg:.5,spreadDeg:1.2},actors,0,{actorId:4,part:'head'});
  const out=r.finish(1/128), shot=out.shots[0];assert.equal(shot.classification,'spread-miss');
  assert.deepEqual([shot.aimOnHead,shot.bulletOnHead,shot.movementDeg,shot.firingDeg],[true,false,.7,.5]);
  assert.equal(row.strictOk,true);assert.equal(row.firstShotTick,2);assert.equal(firstFinding(out,'auto',true).tick,2);
});
test('strict centre and holding change the measured condition',()=>{
  const entry={mode:'clearing',tick:2,errorWidths:.4,errorDeg:.1,onHead:true,firstShotTick:8,shotErrorWidths:.1,shotErrorDeg:.02,shotOnHead:true};
  assert.equal(grade(entry,'auto',true).pass,false);assert.equal(grade(entry,'clearing',false).pass,true);assert.equal(grade(entry,'holding',true).pass,true);
  assert.equal(grade({...entry,shotOnHead:null},'holding',false).pass,null);
});
test('results controls change profiles, inspection pages and seek target',()=>{
  class Node{constructor(tag){this.tag=tag;this.textContent='';this.children=[]}append(...kids){this.children.push(...kids)}replaceChildren(...kids){this.children=kids}}
  globalThis.document={createElement:tag=>new Node(tag)};
  const walk=n=>[n,...n.children.flatMap(walk)], r=createPrecisionReview();r.reset();r.frame(frame(4));r.drain([]);let seek;
  const panel=buildPrecisionPanel({precision:r.finish(1/128),firstTick:1},tick=>seek=tick);
  const label=text=>walk(panel).find(n=>n.tag==='label'&&n.textContent.startsWith(text)).children[0];
  label('Scoring').value='holding';label('Scoring').onchange();assert.ok(walk(panel).some(n=>n.textContent==='Awaiting attributable shot'));
  label('Profile').value='1';label('Profile').onchange();assert.ok(walk(panel).some(n=>n.textContent.includes('0.25 head widths')));
  label('Inspect').value='Sightlines';label('Inspect').onchange();
  assert.ok(walk(panel).some(n=>n.textContent==='Open head sightlines'));walk(panel).find(n=>n.textContent==='Show sample on map').onclick();
  assert.equal(seek,4);delete globalThis.document;
});
test('both shipped kernel URLs include matching instrumentation',()=>{
  for(const file of ['BiMsX6Xn.js','CnrSARj_.js']){
    const load=dir=>fs.readFileSync(new URL('../app/site/'+dir+'/next/js/'+file,import.meta.url),'utf8');
    assert.equal(load('_assets/r20261021-1'),load('').replace(/^\uFEFF/,''));
  }
});
