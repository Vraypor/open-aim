import {neonTuning} from './neon-kit.mjs';
import {castNeonUtility,stepNeonUtility} from './vault-neon-utility.mjs';
import {createOverdrive} from './vault-overdrive.mjs';
import {createHushKit} from './vault-hush.mjs';
import {otherKits,castOther,stepOtherStart,stepOtherEnd,otherScreened,otherWorld} from './vault-other-kits.mjs';
const kits = {
  Hush: ['Flashbulb', 'Flow', 'Displacement', 'Suspension'],
  Jett: ['Updraft', 'Cloudburst', 'Tailwind', 'Blade Storm'],
  Neon: ['Relay Bolt', 'Fast Lane', 'High Gear / slide', 'Overdrive'],
  ...otherKits,
};
const flat = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const gap = (a,b) => Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const eye = p => ({...p,y:p.y+1.35});
function looking(p, point, degrees) {
  const from=eye(p.position), dx=point.x-from.x, dy=point.y-from.y, dz=point.z-from.z;
  const pitch=Math.cos(p.pitch);
  return -Math.sin(p.yaw)*pitch*dx + Math.sin(p.pitch)*dy - Math.cos(p.yaw)*pitch*dz >= Math.hypot(dx,dy,dz)*Math.cos(degrees*Math.PI/180);
}
function moveTo(player, position) {
  player.position={...position}; player.velocity={x:0,y:0}; player.verticalVelocity=0;
}
export function createVaultRound(meta) {
  const config=meta.vaultEntry, {agent, start, landing, defender, sentinel, slot}=config;
  if (!kits[agent]) return null;
  const description=(config.title+' '+config.instruction).toLowerCase();
  const suggested=kits[agent].filter(name=>name && name.split(' / ').some(alias=>description.includes(alias.toLowerCase())));
  if(agent==='Jett' && /\bdash\b/.test(description) && !suggested.includes('Tailwind'))suggested.push('Tailwind');
  function credit(name){if(!suggested.length||suggested.includes(name))state.effective=true;}
  const goal=suggested.length?'Practice '+suggested.join(' or ')+'.':'Use an agent ability.';
  const device={...start};
  const length=flat(start,landing);
  const landingRadius=Math.min(2.3,Math.max(.65,length*.24));
  let checkpoint, state;
  const hush=agent==='Hush'?createHushKit(emit):null;
  const drive=agent==='Neon'?createOverdrive(emit):null;
  function emit(effect,phase){
    state.castId=(state.castId||0)+1;
    state.effect=effect;
    state.effectPhase=phase;
    (state.casts??=[]).push({id:state.castId,effect,phase});
    if(state.casts.length>8)state.casts.shift();
  }
  function ctx(sim,p){return {state,sim,p,agent,defender,landing,credit,burst,lift,looking,eye,moveTo,emit};}
  function observeNative(p,tick,dt){
    function mark(effect,ability=effect){
      emit(effect,'native');credit(ability);state.cue=effect+' active.';
    }
    if(agent==='Jett'){
      if(p.twPhase===3 && p.twSince===tick)mark('Tailwind');
      if(p.upAt===tick)mark('Updraft');
      if(p.bsActive===1 && p.equipTick===tick)mark('Blade Storm');
      if([0,1,2].some(index=>p['smoke'+index+'t']===tick))mark('Cloudburst');
    }else if(agent==='Neon'){
      if(p.neSlide===tick)mark('Slide','High Gear / slide');
      else if(p.neOn===1 && tick-p.neAt>=Math.round(neonTuning.equipSeconds/dt) &&
          Math.hypot(p.velocity.x,p.velocity.y)>neonTuning.slideMinSpeed && state.gearAt!==p.neAt){
        state.gearAt=p.neAt;
        mark('High Gear',description.includes('slide')&&!description.includes('high gear')?'High Gear':'High Gear / slide');
      }
    }
  }
  function reset(rep) {
    hush?.reset();drive?.reset();
    state={rep, time:0, used:{}, effective:false, blind:0, screen:0, phase:0, move:0,
      speed:0, direction:0, steer:false, shield:false, marker:null, probe:null, probeTime:0,
      pending:null, landed:false, damage:0, risk:0, trade:0, crossed:0, track:[{...start}],
      traceIndex:0, cleared:false, swarm:0, swarmSpent:false, orb:false, result:null, submit:false,
      cue:sentinel==='Cypher'?'Press F to clear the nearby magenta wire anchor. Reach the cyan ring and secure the angle.':'Reach the cyan ring, then face the guard to secure the angle.'};
  }
  reset(1);
  function finish(success,reason) {
    state.result={success,score:success?100:0,reason,variant:sentinel,route:config.title,
      shareCode:config.shareCode,mapSite:config.mapSite,agent,title:config.title,sentinel,sceneId:meta.id,name:meta.name,rep:state.rep,
      attempt:state.rep===1?'first':'fixed',seconds:Math.round(state.time*100)/100};
  }
  // The terrain varies by route. Give elevated trainers enough apex clearance to
  // cross the edge while preserving a grounded dash on level routes.
  function lift(p,minimum) {
    const rise=landing.y-p.position.y;
    return rise>.6?Math.max(minimum,Math.sqrt(2*25*(rise+1.6))):minimum;
  }
  function burst(p,time,speed,lift=0,steer=false) {
    state.move=state.time+time; state.speed=speed; state.direction=p.yaw; state.steer=steer;
    if(lift){p.verticalVelocity=lift;p.grounded=false;}
  }
  function cast(sim,p,key) {
    if(otherKits[agent])castOther(ctx(sim,p),key);
    else if(agent==='Neon' && key<2)castNeonUtility(ctx(sim,p),key);
  }
  function advanceFollower(sim,player,follower,dt) {
    const next=state.track[state.traceIndex];
    if(!next)return;
    const pawn=state.allyPawn??={...structuredClone(player),position:{...follower.position},verticalVelocity:0,grounded:true};
    const d=flat(pawn.position,next);
    pawn.yaw=Math.atan2(pawn.position.x-next.x,pawn.position.z-next.z);
    sim.moveVaultProbe(pawn,Math.min(5,d/dt));
    follower.position={...pawn.position};
    if(flat(pawn.position,next)<.08)state.traceIndex++;
  }
  return {
    save:()=>({...structuredClone(state),hushState:hush?.save?.(),driveState:drive?.save?.()}),
    restore(saved){if(saved){state=structuredClone(saved);hush?.restore?.(saved.hushState);drive?.restore?.(saved.driveState);}},
    get abilityEquipped(){return !!state.equipped;},get combatStim(){return !!state.empress;},get finished(){return !!state.result;},get failed(){return state.result?.success===false;},get submitted(){return state.submit;},
    stepStart(sim,p,edges,input,dt){
      if(!checkpoint)checkpoint=sim.saveState();
      if(state.result){
        if(edges.flash){const rep=state.rep+1;sim.restoreState(checkpoint);reset(rep);}
        else if(edges.finish)state.submit=true;
        return {input:{...input,fire:false},forced:false};
      }
      state.time+=dt;
      const now=state.time;
      if(hush){input=hush.step(sim,p,edges,input,state,dt,credit).input;}
      else{
        if(edges.flash)cast(sim,p,0);
        if(edges.pull)cast(sim,p,1);
        if(edges.flow)cast(sim,p,2);
        if(edges.finish)cast(sim,p,3);
        if(otherKits[agent])input=stepOtherStart(ctx(sim,p),input,dt,edges);
      }
      if(drive)input=drive.step(p,edges,input,state,dt);
      if(edges.hold && sentinel==='Cypher' && !state.cleared){
        if(flat(p.position,device)<1.6 || flat(p.position,device)<12 && looking(p,eye(device),40) && !sim.sightBlocked(eye(p.position),eye(device))){
          state.cleared=true;state.cue='Wire anchor cleared. The crossing is open.';
        }else state.cue='Face the magenta wire marker from a visible position and press F.';
      }
      const forced=now<state.move && (!state.steer || input.forward>0);
      if(forced){
        const direction=state.steer?p.yaw:state.direction;
        p.velocity={x:-Math.sin(direction)*state.speed,y:-Math.cos(direction)*state.speed};
      }
      const haste=!forced && now<state.hasteUntil && input.forward>0;
      if(haste){
        const len=Math.hypot(input.forward,input.strafe);
        p.velocity={x:8*(Math.cos(p.yaw)*input.strafe-Math.sin(p.yaw)*input.forward)/len,
          y:8*(-Math.sin(p.yaw)*input.strafe-Math.cos(p.yaw)*input.forward)/len};
      }
      return {input:forced || now<state.phase?{...input,fire:false}:input,forced:forced||haste};
    },
    stepEnd(sim,p,actors,dt,tick){
      if(state.result)return;
      const now=state.time, pos=p.position;
      if(now>=55){finish(false,'Time expired before the landing and trade were secured.');return;}
      const guard=actors.find(a=>a.templateId==='guard'), follower=actors.find(a=>a.templateId==='trader');
      if(!guard)return;
      observeNative(p,tick,dt);
      drive?.resolve(sim,p,guard,state,credit);
      const neonScreened=agent==='Neon'&&stepNeonUtility(ctx(sim,p),guard,dt);
      hush?.affectGuard(sim,p,guard,state,dt,credit);
      if(otherKits[agent])stepOtherEnd(ctx(sim,p),guard,dt);
      if(follower && !follower.alive){finish(false,'Your follower fell during the crossing.');return;}
      if(!otherKits[agent] && !guard.alive && !state.guardDown){state.guardDown=true;state.orb=true;}
      const distance=flat(pos,landing);
      state.distance=distance;
      const onSite=distance<=landingRadius && Math.abs(pos.y-landing.y)<2 && p.grounded!==false;
      const target=eye(guard.position), visible=!sim.sightBlocked(eye(pos),target);
      const covered=(!guard.alive || visible&&looking(p,target,28)) && now>=state.phase;
      const screened=state.guardedByWall=neonScreened || (otherKits[agent]&&otherScreened(ctx(sim,p),guard)) || (state.screen>now && (!state.smoke||distance<3));
      const nearDevice=flat(pos,device)<Math.min(2,length*.3) && flat(pos,start)>.55;
      if(sentinel==='Killjoy'&&guard.alive&&!state.swarmSpent && (state.decoyContact || (slot===2?state.landed:slot===3?state.landed&&state.trade>.4:nearDevice||onSite))){
        state.swarmSpent=true;state.swarm=now+2;state.cue='Nanoswarm active. Wait outside the magenta ring.';
      }
      state.decoyContact=false;
      const hazard=state.swarm>now&&flat(pos,landing)<1.8;
      const caught=sentinel==='Cypher'&&!state.cleared&&nearDevice;
      if(caught)state.cue='Live wire! Face the magenta marker and press F.';
      if(((hazard||caught) && !(state.phase>now||state.duelUntil>now)) || (onSite&&guard.alive&&visible&&!covered&&!screened&&now>=state.blind&&now>=state.phase))state.damage+=dt*(state.hinderUntil>now?.3:1);
      if(state.damage>1.1){
        if(state.anchorUntil>now){moveTo(p,state.marker);state.anchorUntil=0;state.marker=null;state.damage=0;p.health=100;emit('Run It Back return');return;}
        if(state.shield){state.shield=false;state.damage=0;state.cue='Shield absorbed contact.';}
        else {finish(false,caught?'The live wire stopped your crossing.':hazard?'You stayed in the active swarm.':'The guard caught you without cover.');return;}
      }
      if(state.duelUntil>now){state.trade=0;return;}
      const weaponReady=p.twPhase!==3 && !(p.upUntil>tick) && !(p.cbBlock>tick) && p.neOn!==1 && !(p.neOff>tick);
      if(!follower){
        state.landed=onSite;
        const ready=onSite && covered && weaponReady && state.effective && !hazard && (sentinel!=='Cypher'||state.cleared);
        state.trade=ready?state.trade+dt:0;
        if(onSite)state.cue=!state.effective?goal:'Hold the defender angle.';
        if(state.trade>.65)finish(true,'Reached the landing and secured the defender angle.');
        return;
      }
      // Record the entry line. The follower walks it with its own terrain collision.
      if(!state.landed && gap(pos,state.track.at(-1))>.22)state.track.push({...pos});
      if(onSite&&!state.landed){
        state.track.push({...pos});state.landed=true;state.cue='Landing reached. Hold the guard angle for the follower.';
      }
      if(!state.landed){
        // Keep a short gap on longer routes and wait for a cleared sentinel.
        const next=state.track[state.traceIndex];
        if(next && flat(follower.position,pos)>3 && !(sentinel==='Cypher'&&!state.cleared)){
          advanceFollower(sim,p,follower,dt);
        }
        return;
      }
      if(!state.effective){state.cue=goal+' Hold the guard angle for the follower.';return;}
      if(sentinel==='Cypher'&&!state.cleared){state.cue='The follower is waiting. Look at the wire marker and press F.';return;}
      if(state.swarm>now)return;
      advanceFollower(sim,p,follower,dt);
      const allySight=!guard.alive||!sim.sightBlocked(eye(follower.position),target);
      const tradable=covered && weaponReady && allySight && flat(pos,follower.position)<Math.max(6,Math.min(13,length+2)) && distance<=landingRadius+3;
      if(tradable)state.trade+=dt;else state.risk+=dt;
      if(state.risk>2){finish(false,'The follower lost trade cover. Face the guard and stay near the landing.');return;}
      const height=Math.max(0,landing.y-start.y);
      const allyInSupport=flat(follower.position,landing)<Math.min(8,4+height) &&
        Math.abs(pos.y-follower.position.y)<Math.max(4,height+1) && state.traceIndex>=state.track.length*.4 && tradable;
      if((state.traceIndex>=state.track.length && state.trade>.65) || (allyInSupport && state.trade>1.5))finish(true,'Reached the marked landing and covered the follower through the crossing.');
    },
    snapshot(){
      return {vault:true,agent,rep:state.rep,casts:state.casts??[],effectPhase:state.effectPhase,nativeEffect:state.effectPhase==='native',mapSite:config.mapSite,slot,sentinel,castId:state.castId||0,effect:state.effect,title:agent+' · '+config.title,instruction:config.instruction,
        distance:Math.round(state.distance??length),controls:kits[agent].map((a,i)=>a?['Q','C','E','X'][i]+' '+a:'').filter(Boolean).join(' · '),
        sentinel,landing,device,marker:state.traveler?.position??state.pack??state.probe?.position??state.hushPoint??state.decoy?.position??state.focusOrb??state.marker,cue:state.cue,
        progress:Math.round(100*state.traceIndex/state.track.length),wire:sentinel==='Cypher'&&!state.cleared,
        hazard:state.time<state.swarm,hazardPosition:landing,blinded:state.time<state.blind,
        equippedAbility:state.equipped?.name??hush?.equipped,utilityWorld:otherKits[agent]?otherWorld(state,agent):[],shield:state.shield,selfFlashed:state.time<state.selfFlashUntil,overdrive:drive?.snapshot(),neonBolt:state.neonBolt?.position,neonPulses:state.neonPulses?.filter(p=>p.fired),neonWalls:state.neonWalls,screen:state.time<state.screen||state.guardedByWall,orb:agent==='Reyna'&&state.orb,result:state.result};
    }
  };
}
