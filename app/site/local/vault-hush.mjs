// Ability interactions follow Riot's 13.09 notes. Distances and timings below are trainer tuning.
const eye=p=>({...p,y:p.y+1.35});
function direction(p){
  const level=Math.cos(p.pitch);
  return {x:-Math.sin(p.yaw)*level,y:Math.sin(p.pitch),z:-Math.cos(p.yaw)*level};
}
const advance=(p,v,d)=>({x:p.x+v.x*d,y:p.y+v.y*d,z:p.z+v.z*d});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
function affectable(sim,from,to,radius){
  return distance(from,to)<=radius && !sim.sightBlocked(from,to);
}
export function createHushKit(emit){
  let selfLiftUntil=0,consumeFire=false;
  let held, prepared, moving, impact, flow, lifting, fireWasDown, spent;
  function reset(){selfLiftUntil=0;consumeFire=false;held=null;prepared=new Set();moving=[];impact=[];flow=null;lifting=null;fireWasDown=false;spent=new Set();}
  reset();
  function effect(state,ability,phase,cue){
    emit(ability,phase);state.cue=cue;
  }
  function launch(kind,p,state,phase){
    held=null;prepared.delete(kind);spent.add(kind);
    moving.push({kind,pos:eye(p.position),dir:direction(p),until:state.time+(kind==='Suspension'?2.4:.65)});
    effect(state,kind,phase,kind==='Suspension'?'Steer the orb. Fire again to suspend nearby players.':kind+' travelling.');
  }
  return {reset,get equipped(){return held;},save:()=>structuredClone([selfLiftUntil,held,[...prepared],moving,impact,flow,lifting,fireWasDown,[...spent],consumeFire]),
    restore(saved){
      if(!saved){reset();return;}
      [selfLiftUntil,held,prepared,moving,impact,flow,lifting,fireWasDown,spent,consumeFire]=structuredClone(saved);
      prepared=new Set(prepared);spent=new Set(spent);
    },step(sim,p,edges,input,state,dt,credit){
    const now=state.time,fire=input.fire&&!fireWasDown,alt=edges.vaultSlide;
    fireWasDown=input.fire;
    if(!input.fire)consumeFire=false;
    const wasHeld=!!held;
    let consumed=false;
    for(const [edge,kind] of [[edges.flash,'Flashbulb'],[edges.flow,'Displacement'],[edges.finish,'Suspension']]){
      if(!edge)continue;
      if(prepared.has(kind)){launch(kind,p,state,'redirect');continue;}
      const orb=moving.find(o=>o.kind===kind);
      if(orb && kind==='Suspension'){orb.until=now;consumed=true;continue;}
      if(!spent.has(kind)){
        held=kind;effect(state,kind,'equip',kind==='Suspension'?'Fire to send Suspension forward.':'Fire to throw or use alternate fire to prepare '+kind+'.');
      }
    }
    if(held && alt && held!=='Suspension'){
      prepared.add(held);effect(state,held,'prepare','Prepared '+held+'. Press its ability key to redirect it.');held=null;
    }else if(held && fire){
      launch(held,p,state,'throw');consumed=true;
    }else if(fire){
      const orb=moving.find(o=>o.kind==='Suspension');
      if(orb){orb.until=now;consumed=true;}
    }
    if(edges.pull&&!spent.has('Flow')){
      spent.add('Flow');flow={at:now+.23,dir:direction(p)};
      effect(state,'Flow','anchor','Anchor set. Flow is winding up.');
    }
    if(flow && now<flow.at && !p.grounded)p.verticalVelocity=0;
    if(flow && now>=flow.at){
      state.direction=Math.atan2(-flow.dir.x,-flow.dir.z);state.steer=false;
      state.move=now+.44;state.speed=14*Math.hypot(flow.dir.x,flow.dir.z);
      p.verticalVelocity=14*flow.dir.y+2;p.grounded=false;
      effect(state,'Flow','launch','Flow released. Recover your aim.');credit('Flow');flow=null;
    }
    for(const orb of [...moving]){
      if(orb.kind==='Suspension')orb.dir=direction(p);
      const distanceThisTick=dt*(orb.kind==='Suspension'?11:18);
      const next=advance(orb.pos,orb.dir,distanceThisTick);
      const hit=sim.vaultRay?.(orb.pos,orb.dir,distanceThisTick);
      if(now>=orb.until||hit||(!sim.vaultRay && sim.sightBlocked(orb.pos,next))){
        if(hit)orb.pos=advance(orb.pos,orb.dir,Math.max(0,hit.t-.025));
        impact.push(orb);moving.splice(moving.indexOf(orb),1);
        effect(state,orb.kind,'impact',orb.kind+' detonated.');
      }else orb.pos=next;
    }
    state.hushPoint=moving.at(-1)?.pos || (flow?advance(eye(p.position),flow.dir,5):null);
    if(now<selfLiftUntil){p.grounded=false;p.verticalVelocity=now<selfLiftUntil-1.15?4:0;}
    if(consumed&&input.fire)consumeFire=true;
    return {input:held||consumeFire||wasHeld?{...input,fire:false}:input};
  },affectGuard(sim,p,guard,state,dt,credit){
    for(const {kind,pos} of impact){
      const playerEye=eye(p.position);
      if(affectable(sim,pos,playerEye,kind==='Flashbulb'?18:6)){
        if(kind==='Flashbulb'){
          const d=direction(p);
          if(d.x*(pos.x-playerEye.x)+d.y*(pos.y-playerEye.y)+d.z*(pos.z-playerEye.z)>0)
            state.selfFlashUntil=state.time+1.15;
        }else if(kind==='Suspension')selfLiftUntil=state.time+1.55;
        else{
          const dx=pos.x-p.position.x,dz=pos.z-p.position.z;
          state.direction=Math.atan2(-dx,-dz);state.speed=Math.min(10,Math.hypot(dx,dz)/.28);
          state.move=state.time+.28;state.steer=false;
        }
      }
      if(!guard.alive || !affectable(sim,pos,eye(guard.position),kind==='Flashbulb'?18:6))continue;
      if(kind==='Flashbulb'){
        const dx=pos.x-guard.position.x,dz=pos.z-guard.position.z;
        const yaw=Number.isFinite(guard.yaw)?guard.yaw:Math.atan2(guard.position.x-p.position.x,guard.position.z-p.position.z);
        if(-Math.sin(yaw)*dx-Math.cos(yaw)*dz<0)continue;
        state.blind=state.time+1.6;
      }else if(kind==='Displacement'){
        const g=guard.position;
        const fraction=Math.min(1,3/Math.max(.01,Math.hypot(pos.x-g.x,pos.z-g.z)));
        const dest={x:g.x+(pos.x-g.x)*fraction,y:g.y,z:g.z+(pos.z-g.z)*fraction};
        if(sim.sightBlocked(eye(g),eye(dest)))state.blind=state.time+.8;
        else guard.position=dest;
      }else if(kind==='Suspension'){
        lifting={base:guard.position.y,at:state.time};
      }
      credit(kind);
    }
    impact=[];
    if(lifting){
      const age=state.time-lifting.at,offset=Math.max(0,Math.min(1,age*6,(1.8-age)*6));
      guard.position={...guard.position,y:lifting.base+offset*1.6};
      if(!offset && age>0)lifting=null;
    }
  }};
}
