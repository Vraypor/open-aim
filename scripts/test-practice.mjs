import test from 'node:test';
import assert from 'node:assert/strict';
import {ACTIVE_SETUP, createPracticeCapture, createOpponentWait, decodeSetup, encodeSetup, makeVariation} from '../app/site/local/practice-runtime.mjs';
import {advanceRoutine, compareWeak, reasonsFor} from '../app/site/local/practice-store.mjs';
import native from '../app/practice-launch.cjs';

const scene={meta:{id:'test-drill',name:'Test drill',seed:19},rules:{duration:40},actors:[],spawners:[],environment:{map:'bind'}};
const snapshot=tick=>({tick,player:{position:{x:1,z:2}},actors:[{id:5,spawnerId:'corner',home:{x:4,z:7}}]});
test('checkpoint precedes encounter, retains captured state and maps replay to a separate native drill',()=>{
  const capture=createPracticeCapture();capture.setup(scene);
  const state={tick:8,player:{yaw:1},actors:[{hp:50}],reload:-Infinity};
  capture.observe(snapshot(8),[],undefined,{saveState:()=>state});
  state.actors[0].hp=0;
  const e={actorId:5,tick:12,strictOk:false,mode:'clearing'};
  capture.observe(snapshot(12),[],[e],{});
  const cp=capture.finish().checkpoints[0];
  assert.equal(cp.state.tick,8);assert.equal(cp.state.actors[0].hp,50);
  const original=structuredClone(cp.state);
  const varied=makeVariation(cp,()=>0);
  assert.deepEqual(cp.state,original);
  assert.equal(varied.untilTick,cp.tick+24);
  const actor={id:5,visible:true}, other={id:6,visible:true}, gate=createOpponentWait(varied);
  gate.reset([actor,other],8);assert.equal(actor.visible,false);assert.equal(other.visible,true);
  assert.equal(gate.gate(actor,35),true);assert.equal(gate.gate(actor,36),false);assert.equal(actor.visible,true);
  const fixed=native.prepare(scene,'fixed',cp.angleKey);
  assert.equal(JSON.parse(native.entry().scene.doc).meta.seed,19);
  assert.notEqual(fixed.code,native.prepare(scene,'varied',cp.angleKey).code);
  assert.equal(scene.meta.id,'test-drill');
  const setup={sceneId:fixed.sceneId,mode:'fixed',actorId:5,state:original};
  globalThis.localStorage={getItem:key=>key===ACTIVE_SETUP?encodeSetup(setup):null};
  assert.deepEqual(decodeSetup(encodeSetup(setup)),setup);
  assert.deepEqual(capture.setup({...scene,meta:{id:fixed.sceneId}}),setup);
  capture.observe(snapshot(16),[{kind:'kill',actorId:4}]);assert.equal(capture.outcome,null);
  capture.observe(snapshot(17),[{kind:'kill',actorId:5}]);assert.equal(capture.outcome,'cleared');
  assert.equal(capture.finish().attempt,'fixed');
  assert.throws(()=>capture.setup({...scene,meta:{id:'practice-expired'}}),/expired/);
});
test('authored Hush and wave scheduling do not offer generic kernel checkpoints',()=>{
  for(const [id,waves] of [['hush-bind-hookah',null],['other',{}]]) {
    const c=createPracticeCapture();c.setup({...scene,meta:{id}});
    c.observe({...snapshot(1),waves},[],[],{saveState(){throw Error('unsupported');}});
    assert.deepEqual(c.finish().checkpoints,[]);
  }
});
test('weak angles use the original entry rate and holding uses its first shot',()=>{
  assert.deepEqual(reasonsFor({mode:'holding',onHead:false,strictOk:null}),[]);
  assert.deepEqual(reasonsFor({mode:'holding',strictOk:false}),['First-shot precision']);
  assert.ok(compareWeak({first:2,misses:2},{first:5,misses:3})<0);
});
test('routine advances only once for the matching launch, including its last step',()=>{
  const state={items:[{id:'r',steps:[{},{}]}],active:{id:'r',index:0,pending:'launch-1'}};
  assert.equal(advanceRoutine(state,'unrelated'),false);
  assert.equal(advanceRoutine(state,'launch-1'),true);
  assert.equal(advanceRoutine(state,'launch-1'),false);
  assert.equal(state.active.index,1);
  state.active.pending='launch-2';assert.equal(advanceRoutine(state,'launch-2'),true);
  assert.equal(state.active,null);
});

test('routine settings change a separate drill, keep the source equipment, and reject overrides for authored Hush',()=>{
  const source={...scene,actors:[{id:'target',body:{shape:'humanoid'},behaviors:[]}],rules:{weapon:'vandal'}};
  const result=native.prepare(source,'drill','origin',{weapon:'guardian',rank:'gold'});
  const doc=JSON.parse(native.entry().scene.doc);
  assert.match(result.sceneId,/^routine-loadout-/);
  assert.equal(doc.rules.weapon,'guardian');assert.equal(source.rules.weapon,'vandal');
  assert.ok(doc.actors[0].behaviors.some(b=>b.kind==='shooter'));assert.deepEqual(source.actors[0].behaviors,[]);
  assert.throws(()=>native.prepare({...source,meta:{id:'hush-bind-hookah'}},'drill','source',{rank:'gold'}),/authored/);
});
test('routine repetitions finish before advancing to the following drill',()=>{
  const value={items:[{id:'set',steps:[{repetitions:2},{}]}],active:{id:'set',index:0,pending:'one'}};
  assert.ok(advanceRoutine(value,'one'));assert.equal(value.active.index,0);assert.equal(value.active.pass,1);
  value.active.pending='two';assert.ok(advanceRoutine(value,'two'));assert.equal(value.active.index,1);assert.equal(value.active.pass,0);
});
