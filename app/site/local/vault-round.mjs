const kits = {
  Hush: ['Flashbulb', 'Displacement', 'Flow'],
  Iso: ['Undercut', 'Contingency', 'Double Tap'],
  Jett: ['Updraft', 'Cloudburst', 'Tailwind'],
  Neon: ['Relay Bolt', 'Fast Lane', 'High Gear / slide'],
  Phoenix: ['Curveball', 'Blaze', 'Run It Back'],
  Raze: ['Paint Shells', 'Boom Bot', 'Blast Pack'],
  Reyna: ['Leer', '', 'Dismiss'],
  Waylay: ['Saturate', 'Refract / recall', 'Lightspeed', 'Convergent Paths'],
  Yoru: ['Blindside', 'Fakeout', 'Gatecrash / teleport', 'Dimensional Drift'],
};
const flat = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const gap = (a,b) => Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const eye = p => ({...p,y:p.y+1.35});
const mix = (a,b,t) => ({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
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
  const suggested=kits[agent].filter(name=>name && description.includes(name.split(' / ')[0].toLowerCase()));
  function credit(name){if(!suggested.length||suggested.includes(name))state.effective=true;}
  const goal=suggested.length?'Practice '+suggested.join(' or ')+'.':'Use an agent ability.';
  const device={...start};
  const length=flat(start,landing);
  const landingRadius=Math.min(2.3,Math.max(.65,length*.24));
  let checkpoint, state;
  function reset(rep) {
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
  function screen(duration){state.screen=state.time+duration;}
  function cast(sim,p,key) {
    const now=state.time, ability=kits[agent][key];
    if(!ability)return;
    if(ability==='Refract / recall' && state.marker && !state.used.recall){
      moveTo(p,state.marker); state.used.recall=true; state.cue='Returned to beacon. Reacquire the angle.';return;
    }
    if(ability==='Gatecrash / teleport' && state.probe){
      if(now-state.probeTime<.35){state.cue='Let the tether travel before teleporting.';return;}
      moveTo(p,state.probe.position); state.probe=null; credit(ability); state.phase=now+.3;
      state.cue='Gatecrash arrival. Turn onto the guard.';return;
    }
    if(ability==='High Gear / slide' && state.used[key] && now<state.move && state.steer){
      state.castId++;state.effect="Slide";burst(p,.53,13);state.cue='Sliding. Reacquire the trade angle.';return;
    }
    if(state.used[key])return;
    if(ability==='Dismiss'&&!state.orb){state.cue='Dismiss requires a soul orb. Eliminate the guard first.';return;}
    if(ability==='Gatecrash / teleport' && !sim.moveVaultProbe)return;
    state.used[key]=true;state.castId=(state.castId||0)+1;state.effect=ability;
    let effective=true;
    state.cue=ability+' active.';
    switch(ability){
      case 'Flow': burst(p,.68,11,lift(p,5));break;
      case 'Tailwind': burst(p,.44,15);break;
      case 'Lightspeed': burst(p,.54,14,lift(p,Math.max(2,Math.sin(p.pitch)*10)));break;
      case 'Blast Pack': burst(p,.56,10,lift(p,7));break;
      case 'Updraft': p.verticalVelocity=lift(p,8);p.grounded=false;break;
      case 'High Gear / slide': burst(p,2.2,8,0,true);state.cue='Steer with your view. Use alternate fire while sprinting to slide.';break;
      case 'Double Tap': state.shield=true;break;
      case 'Contingency': case 'Blaze': case 'Fast Lane': screen(3.5);break;
      case 'Cloudburst': state.smoke={...landing};screen(3);break;
      case 'Run It Back': state.marker={...p.position};state.returnAt=now+7;break;
      case 'Refract / recall': state.marker={...p.position};break;
      case 'Dimensional Drift': state.phase=now+3;state.cue='Scouting with rifle holstered. Exit on the trade angle.';break;
      case 'Dismiss': state.phase=now+1.5;state.orb=false;break;
      case 'Gatecrash / teleport':
        state.probe=structuredClone(p); state.probeTime=now;effective=false;
        state.cue='Tether travelling along the floor. Press E again to teleport.';break;
      case 'Fakeout': case 'Boom Bot':
        state.pending={at:now+.65,kind:ability};break;
      default: {
        const point=eye(defender), through=ability==='Undercut';
        effective=looking(p,point,ability==='Curveball'?72:52) && (through||!sim.sightBlocked(eye(p.position),point));
        if(effective){
          state.pending={at:now+(['Paint Shells','Curveball','Blindside'].includes(ability)?.45:.12),kind:ability};
          state.cue=ability+' lined up on the guard.';
        }else state.cue=ability+' missed the guard. Use another ability to establish the entry.';
      }
    }
    if(effective)credit(ability);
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
    save:()=>structuredClone(state),restore(saved){if(saved)state=structuredClone(saved);},
    get failed(){return state.result?.success===false;},get submitted(){return state.submit;},
    stepStart(sim,p,edges,input,dt){
      if(!checkpoint)checkpoint=sim.saveState();
      if(state.result){
        if(edges.flash){const rep=state.rep+1;sim.restoreState(checkpoint);reset(rep);}
        else if(edges.finish)state.submit=true;
        return {input:{...input,fire:false},forced:false};
      }
      state.time+=dt;
      const now=state.time;
      if(edges.flash)cast(sim,p,0);
      if(edges.pull)cast(sim,p,1);
      if(edges.flow && !(agent==='Neon' && state.used[2]))cast(sim,p,2);
      if(edges.vaultSlide && agent==='Neon' && input.forward>0 && state.steer && state.used[2] && now<state.move)cast(sim,p,2);
      if(edges.finish)cast(sim,p,3);
      if(state.probe && now-state.probeTime<3)sim.moveVaultProbe(state.probe);
      if(state.pending&&now>=state.pending.at){
        state.blind=now+(state.pending.kind==='Leer'?1.7:2.5);
        if(state.pending.kind==='Displacement')state.pulled=true;
        state.cue=state.pending.kind+' pressured the guard. Take the opening.';
        if(state.pending.kind==='Fakeout')state.decoyContact=true;
        state.pending=null;
      }
      if(state.returnAt && now>=state.returnAt){moveTo(p,state.marker);state.returnAt=0;state.cue='Run It Back returned you to the marker.';}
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
      return {input:forced || now<state.phase?{...input,fire:false}:input,forced};
    },
    stepEnd(sim,p,actors,dt){
      if(state.result)return;
      const now=state.time, pos=p.position;
      if(now>=55){finish(false,'Time expired before the landing and trade were secured.');return;}
      const guard=actors.find(a=>a.templateId==='guard'), follower=actors.find(a=>a.templateId==='trader');
      if(!guard)return;
      if(follower && !follower.alive){finish(false,'Your follower fell during the crossing.');return;}
      if(!guard.alive && !state.guardDown){state.guardDown=true;state.orb=true;}
      if(guard.alive && state.blind>now && state.pulled && agent==='Hush' && !state.shifted){
        const next=mix(guard.position,landing,.14);
        if(!sim.sightBlocked(eye(guard.position),eye(next)))guard.position=next;
        state.shifted=true;
      }
      const distance=flat(pos,landing);
      state.distance=distance;
      const onSite=distance<=landingRadius && Math.abs(pos.y-landing.y)<2 && p.grounded!==false;
      const target=eye(guard.position), visible=!sim.sightBlocked(eye(pos),target);
      const covered=(!guard.alive || visible&&looking(p,target,28)) && now>=state.phase;
      const screened=state.screen>now && (!state.smoke||distance<3);
      const nearDevice=flat(pos,device)<Math.min(2,length*.3) && flat(pos,start)>.55;
      if(sentinel==='Killjoy'&&guard.alive&&!state.swarmSpent && (state.decoyContact || (slot===2?state.landed:slot===3?state.landed&&state.trade>.4:nearDevice||onSite))){
        state.swarmSpent=true;state.swarm=now+2;state.cue='Nanoswarm active. Wait outside the magenta ring.';
      }
      state.decoyContact=false;
      const hazard=state.swarm>now&&flat(pos,landing)<1.8;
      const caught=sentinel==='Cypher'&&!state.cleared&&nearDevice;
      if(caught)state.cue='Live wire! Face the magenta marker and press F.';
      if(hazard||caught || (onSite&&guard.alive&&visible&&!covered&&!screened&&now>=state.blind&&now>=state.phase))state.damage+=dt;
      if(state.damage>1.1){
        if(state.shield){state.shield=false;state.damage=0;state.cue='Shield absorbed contact.';}
        else if(state.returnAt){moveTo(p,state.marker);state.returnAt=0;state.damage=0;state.cue='Run It Back absorbed the hit.';return;}
        else {finish(false,caught?'The live wire stopped your crossing.':hazard?'You stayed in the active swarm.':'The guard caught you without cover.');return;}
      }
      if(!follower){
        state.landed=onSite;
        const ready=onSite && covered && state.effective && !hazard && (sentinel!=='Cypher'||state.cleared);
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
      const tradable=covered && allySight && flat(pos,follower.position)<Math.max(6,Math.min(13,length+2)) && distance<=landingRadius+3;
      if(tradable)state.trade+=dt;else state.risk+=dt;
      if(state.risk>2){finish(false,'The follower lost trade cover. Face the guard and stay near the landing.');return;}
      const height=Math.max(0,landing.y-start.y);
      const allyInSupport=flat(follower.position,landing)<Math.min(8,4+height) &&
        Math.abs(pos.y-follower.position.y)<Math.max(4,height+1) && state.traceIndex>=state.track.length*.4 && tradable;
      if((state.traceIndex>=state.track.length && state.trade>.65) || (allyInSupport && state.trade>1.5))finish(true,'Reached the marked landing and covered the follower through the crossing.');
    },
    snapshot(){
      return {vault:true,agent,mapSite:config.mapSite,slot,sentinel,castId:state.castId||0,effect:state.effect,title:agent+' · '+config.title,instruction:config.instruction,
        distance:Math.round(state.distance??length),controls:kits[agent].map((a,i)=>a?['Q','C','E','X'][i]+' '+a:'').filter(Boolean).join(' · '),
        sentinel,landing,device,marker:state.probe?.position??state.marker,cue:state.cue,
        progress:Math.round(100*state.traceIndex/state.track.length),wire:sentinel==='Cypher'&&!state.cleared,
        hazard:state.time<state.swarm,hazardPosition:landing,blinded:state.time<state.blind,
        shield:state.shield,screen:state.time<state.screen,orb:agent==='Reyna'&&state.orb,result:state.result};
    }
  };
}
