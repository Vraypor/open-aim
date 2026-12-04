import assert from 'node:assert/strict';
import test from 'node:test';
import {createVaultRound} from '../app/site/local/vault-round.mjs';

function fixture(agent) {
  const start={x:0,y:0,z:0}, landing={x:4,y:0,z:-5}, defender={x:0,y:0,z:-9};
  const meta={id:'arena',name:'Arena',vaultEntry:{start,landing,defender,agent,title:'Practice',instruction:'',sentinel:'None'}};
  const round=createVaultRound(meta);
  const player={position:{...start},yaw:0,pitch:0,health:80,grounded:true};
  const guard={templateId:'guard',position:{...defender},health:150,alive:true};
  const sim={saveState:()=>({}),sightBlocked:()=>false,
    moveVaultProbe(p,speed){p.position.x-=Math.sin(p.yaw)*speed*.01;p.position.z-=Math.cos(p.yaw)*speed*.01;}};
  let tick=0;
  function step(edges={},input={}){const result=round.stepStart(sim,player,edges,input,.01);round.stepEnd(sim,player,[guard],.01,++tick);return result.input;}
  function wait(seconds){for(let i=0;i<Math.ceil(seconds*100);i++)step();}
  function equip(key){step({[{Q:'flash',C:'pull',E:'flow',X:'finish'}[key]]:true});}
  function cast(key){equip(key);if(round.snapshot().equippedAbility){step({},{fire:true});step();}}
  return {round,player,guard,sim,step,wait,cast,equip,state:()=>round.save()};
}
test('Iso applies fragile through walls, amplifies gun damage, and restores a broken shield after an orb shot',()=>{
  const f=fixture('Iso');f.sim.sightBlocked=()=>true;f.cast('Q');f.wait(.2);
  assert(f.state().fragileUntil>0);assert(!f.state().blind);
  f.guard.health-=30;f.step();assert.equal(f.guard.health,90);
  f.cast('E');f.wait(.5);assert(f.state().shield);
  let saved=f.state();saved.shield=false;f.round.restore(saved);
  f.guard.alive=false;f.step();assert(f.state().focusOrb);
  f.sim.sightBlocked=()=>false;f.player.pitch=Math.atan2(.95,9);f.step({},{fire:true});assert(f.state().shield);
});
test('Iso wall travels beyond defender and his duel expires if the guard survives',()=>{
  const f=fixture('Iso');f.cast('C');assert.equal(f.state().wall.kind,'Contingency');
  f.cast('X');f.wait(.5);assert(f.state().duelUntil>0);f.wait(8.1);assert(f.round.failed);
});
test('Phoenix fire heals at the impact location while damaging the guard, and the ultimate restores position',()=>{
  const f=fixture('Phoenix');f.cast('Q');f.wait(.4);assert(f.guard.health<150);assert(!f.state().blind);
  f.player.position.z=-9;f.wait(.4);assert(f.player.health>80);f.cast('X');f.player.position.z=-4;
  f.wait(10.1);assert.equal(f.player.position.z,-9);assert.equal(f.player.health,100);assert.equal(f.state().effect,'Run It Back return');
});
test('Raze can chain satchels, cluster damage arrives in waves, and rockets are blocked by cover',()=>{
  const f=fixture('Raze');f.cast('Q');assert(f.state().pack);f.cast('Q');assert(f.player.verticalVelocity>0);
  f.cast('Q');f.cast('Q');assert.equal(f.state().used[0],2);
  f.cast('E');f.wait(.81);assert.equal(f.guard.health,90);assert(!f.state().blind);
  f.wait(.5);assert.equal(f.guard.alive,false);
  const cover=fixture('Raze');cover.sim.sightBlocked=()=>true;cover.cast('X');cover.wait(.3);assert.equal(cover.guard.health,150);
  const bot=fixture('Raze');bot.cast('C');bot.wait(1.3);assert.equal(bot.guard.health,50);
});
test('Reyna needs a fresh orb, and Empress automatically heals without consuming it',()=>{
  const f=fixture('Reyna');f.cast('Q');assert(!f.state().castId);f.cast('C');f.wait(.3);assert(f.state().blind>0);
  f.cast('X');f.guard.alive=false;f.step();f.wait(.5);assert(f.player.health>80);assert(f.state().orb);
  f.cast('E');assert(!f.state().orb);assert(f.state().phase>f.state().time);
  const expired=fixture('Reyna');expired.guard.alive=false;expired.step();expired.wait(3.1);expired.cast('E');assert(!expired.state().phase);
  const devour=fixture('Reyna');devour.guard.alive=false;devour.step();devour.cast('Q');devour.wait(2.1);assert(devour.player.health>100);
});
test('Waylay can redirect a second dash, hinder without flashing, recall, and gain ultimate haste',()=>{
  const f=fixture('Waylay');f.cast('Q');f.player.yaw=.3;f.wait(.35);assert.equal(f.state().direction,.3);assert.equal(f.state().used[0],1);
  f.player.yaw=0;f.cast('C');f.wait(.4);assert(f.state().hinderUntil>0);assert(!f.state().blind);
  f.cast('E');f.player.position.x+=6;f.cast('E');assert.equal(f.player.position.x,0);
  f.cast('X');f.wait(.82);assert(f.state().hasteUntil>f.state().time);
});
test('Yoru tether teleports to traveled position, decoy draws a shot, and drift can exit early',()=>{
  const f=fixture('Yoru');f.cast('E');f.wait(.6);f.cast('E');assert(f.player.position.z < -3);assert.equal(f.state().effect,'Gatecrash arrival');
  f.cast('C');f.wait(.6);assert(f.state().blind>f.state().time);
  f.cast('X');assert(f.state().phase>f.state().time);f.cast('X');assert.equal(f.state().phase,f.state().time);
});
test('simultaneous utility stays visible at its simulated position and survives rewind',async()=>{
  const {otherWorld}=await import('../app/site/local/vault-other-kits.mjs');
  const f=fixture('Phoenix');f.cast('C');f.cast('Q');f.wait(.1);
  const saved=f.state(), world=otherWorld(saved,'Phoenix');
  assert(world.some(o=>o.kind==='Blaze'&&o.stage==='wall'&&o.length>1));
  const ball=world.find(o=>o.kind==='Hot Hands'&&o.stage==='projectile');
  assert(ball.position.z<0&&ball.position.z>-9);
  f.wait(.4);assert(otherWorld(f.state(),'Phoenix').some(o=>o.kind==='Hot Hands'&&o.stage==='zone'));
  f.round.restore(saved);assert.deepEqual(otherWorld(f.state(),'Phoenix'),world);
});
test('aiming Hot Hands down places the fire at Phoenix’s feet and heals him without hitting a distant guard',()=>{
  const f=fixture('Phoenix');f.player.pitch=-1.2;f.cast('Q');f.wait(.8);
  assert(f.player.health>80);assert.equal(f.guard.health,150);
});
test('Leer removes the guard’s long sight while leaving nearby opponents visible',()=>{
  const f=fixture('Reyna');f.cast('C');f.wait(.3);assert(f.state().blind>0);
  f.player.position.z=-8;f.step();assert.equal(f.state().blind,0);
  f.player.position.z=0;f.step();assert(f.state().blind>f.state().time);
});
test('equip reserves no charge; changing slots, canceling and holding fire cannot leak a rifle shot',()=>{
  const f=fixture('Raze');f.equip('X');assert.equal(f.state().effectPhase,'equip');assert(!f.state().used[3]);
  f.equip('C');assert.equal(f.round.snapshot().equippedAbility,'Boom Bot');f.equip('C');assert(!f.round.snapshot().equippedAbility);
  f.step({},{fire:true});f.step({finish:true},{fire:true});assert(!f.state().used[3]);f.step();
  assert.equal(f.step({},{fire:true}).fire,false);assert.equal(f.state().effectPhase,'release');
  assert.equal(f.step({},{fire:true}).fire,false);assert.equal(f.state().used[3],1);
  f.step();assert.equal(f.step({},{fire:true}).fire,true);
});
test('alternate fire deploys a stationary tether, stores a clone, slows Iso’s wall and performs a single dash',()=>{
  const y=fixture('Yoru');y.equip('E');y.step({vaultSlide:true});y.wait(.5);assert.equal(y.state().traveler.position.z,0);
  y.step({hold:true});assert(!y.state().traveler);assert.equal(y.state().effectPhase,'decoy');
  y.equip('C');y.step({vaultSlide:true});assert(y.state().storedEcho);assert(!y.state().decoy);y.step({hold:true});assert(y.state().decoy);
  const iso=fixture('Iso');iso.equip('C');iso.step({vaultSlide:true});assert.equal(iso.state().wall.speed,1.5);
  const w=fixture('Waylay');w.equip('Q');w.step({vaultSlide:true});w.wait(.4);assert.equal(w.state().casts.filter(e=>e.phase==='release').length,1);
});
test('Raze keeps the armed rocket during a satchel jump and loses an unfired rocket on expiry',()=>{
  const f=fixture('Raze');f.equip('X');f.equip('Q');f.equip('Q');assert(f.player.verticalVelocity>0);
  assert.equal(f.round.snapshot().equippedAbility,'Showstopper');f.step({},{fire:true});f.wait(.3);assert(!f.guard.alive);
  const expired=fixture('Raze');expired.equip('X');expired.wait(10.01);expired.equip('X');
  assert(!expired.round.snapshot().equippedAbility);assert.equal(expired.state().used[3],1);
});
