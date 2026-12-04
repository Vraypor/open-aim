import test from 'node:test';
import assert from 'node:assert/strict';
import {createHushKit} from '../app/site/local/vault-hush.mjs';
import {createOverdrive} from '../app/site/local/vault-overdrive.mjs';
const dt=1/128;
const player=()=>({position:{x:0,y:0,z:0},yaw:0,pitch:0,grounded:true});
const target=()=>({alive:true,health:150,position:{x:0,y:0,z:-8},yaw:0});
const clear={sightBlocked:()=>false};
test('Hush can prepare a flash, fire her rifle, and redirect the flash separately',()=>{
  const events=[],credit=[],kit=createHushKit((...event)=>events.push(event)),p=player(),g=target(),state={time:0};
  const tick=(edges={},fire=false)=>{
    state.time+=dt;
    const result=kit.step(clear,p,edges,{fire},state,dt);
    kit.affectGuard(clear,p,g,state,dt,name=>credit.push(name));return result.input.fire;
  };
  tick({flash:true});tick({vaultSlide:true});
  assert.equal(tick({},true),true);
  tick({flash:true});
  const saved=JSON.parse(JSON.stringify(kit.save()));
  kit.reset();kit.restore(saved);
  for(let i=0;i<90;i++)tick();
  assert.deepEqual(events.map(x=>x[1]),['equip','prepare','redirect','impact']);
  assert.deepEqual(credit,['Flashbulb']);assert.ok(state.blind>state.time);
});
test('Overdrive uses alternate weapon damage and stops at cover',()=>{
  const events=[],kit=createOverdrive((...event)=>events.push(event)),p=player(),g=target(),state={time:0};
  let blocked=true;
  function step(edges={}){
    state.time+=dt;
    const input=kit.step(p,edges,{fire:true},state,dt);
    assert.equal(input.fire,false);
    kit.resolve({sightBlocked:()=>blocked},p,g,state,()=>{});
  }
  step({finish:true});
  for(let i=0;i<115;i++)step();
  assert.equal(g.health,150);assert.equal(kit.snapshot().hit,null);
  const saved=kit.save();kit.reset();kit.restore(saved);
  blocked=false;p.pitch=.018;
  for(let i=0;i<40;i++)step();
  assert.equal(g.alive,false);assert.equal(kit.snapshot().fuel,100);
  assert.deepEqual(events,[['Overdrive','launch']]);
});
