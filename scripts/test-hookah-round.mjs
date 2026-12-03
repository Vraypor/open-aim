import test from 'node:test';
import assert from 'node:assert/strict';
import {createHookahRound} from '../app/site/local/hookah-round.mjs';

function checkpoint(variant) {
  const round=createHookahRound(variant), dt=1/128;
  const player={position:{x:-45,y:5,z:-99.5},yaw:-.08,pitch:0};
  const actors=[
    {templateId:'killjoy',alive:true,position:{x:-43.8,y:3.05,z:-114}},
    {templateId:'trader',alive:true,position:{x:-45.8,y:5,z:-97}}
  ];
  const sim={saveState:()=>structuredClone({player,actors}),restoreState(saved){
    Object.assign(player,structuredClone(saved.player));actors.splice(0,actors.length,...structuredClone(saved.actors));
  },sightBlocked:()=>false};
  function tick(edges={}) {round.stepStart(sim,player,edges,{},dt);round.stepEnd(sim,player,actors,dt);}
  function finish(){
    for(let i=0;i<3000&&!round.snapshot().result;i++)tick();
    const result=round.snapshot().result;assert.ok(result);return result;
  }
  return {round,player,tick,finish};
}

for(const variant of [0,1,2]){
  test('Holding window earns full credit with timing '+variant,()=>{
    const run=checkpoint(variant);
    assert.equal(run.round.snapshot().reveal,null);
    run.tick({hold:true});assert.equal(run.finish().score,100);
  });
  test('Displacement creates a covered crossing with timing '+variant,()=>{
    const run=checkpoint(variant);run.tick({pull:true});
    const result=run.finish();assert.equal(result.route,'displacement');assert.equal(result.score,100);
  });
}
test('The crossing requires trade cover even when the utility lands',()=>{
  const run=checkpoint(1);run.tick({pull:true});run.player.yaw=Math.PI;
  assert.match(run.finish().reason,/without a trade angle/);
});
test('A fixed retry restores the checkpoint and a varied retry changes the hidden timing',()=>{
  const run=checkpoint(0);const first=run.finish();assert.equal(first.score,0);
  run.tick({flash:true});run.tick({hold:true});const fixed=run.finish();
  assert.equal(fixed.variant,first.variant);assert.equal(fixed.attempt,'fixed');
  run.tick({flow:true});run.tick({pull:true});const varied=run.finish();
  assert.notEqual(varied.variant,first.variant);assert.equal(varied.attempt,'varied');
  run.tick({finish:true});assert.equal(run.round.submitted,true);
});

test('Displacement leaves an active swarm running for its original duration',()=>{
  const run=checkpoint(0);run.player.position={x:-45.1,y:3,z:-104.6};
  run.tick();assert.equal(run.round.snapshot().hazard,true);
  run.tick({pull:true});assert.equal(run.round.snapshot().pull,false);
  assert.equal(run.round.snapshot().hazard,true);
  assert.equal(run.finish().success,false);
});
test('Killjoy still triggers a delayed swarm after being pulled',()=>{
  const run=checkpoint(1);run.tick({pull:true});assert.equal(run.round.snapshot().hazard,false);
  for(let i=0;i<400&&!run.round.snapshot().hazard;i++)run.tick();
  assert.equal(run.round.snapshot().hazard,true);
  assert.equal(run.finish().score,100);
});
