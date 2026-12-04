// Regional multipliers from Riot patch 5.03. The trainer uses its own target dimensions.
function fireRay(sim,p,guard){
  const origin={...p.position,y:p.position.y+(p.crouch?1.05:1.5)};
  const dir={x:-Math.sin(p.yaw)*Math.cos(p.pitch),y:Math.sin(p.pitch),z:-Math.cos(p.yaw)*Math.cos(p.pitch)};
  const point=t=>({x:origin.x+dir.x*t,y:origin.y+dir.y*t,z:origin.z+dir.z*t});
  let nearest=80,part=null;
  // Ellipsoids track the actor at the current simulation tick, from feet to crown.
  if(guard.alive){
    for(const [region,height,rx,ry] of [['head',1.63,.15,.17],['body',1.06,.25,.44],['legs',.42,.18,.44]]){
      const x=(origin.x-guard.position.x)/rx,y=(origin.y-guard.position.y-height)/ry,z=(origin.z-guard.position.z)/rx;
      const dx=dir.x/rx,dy=dir.y/ry,dz=dir.z/rx;
      const a=dx*dx+dy*dy+dz*dz,b=x*dx+y*dy+z*dz,c=x*x+y*y+z*z-1;
      const det=b*b-a*c;
      if(det<0)continue;
      const t=(-b-Math.sqrt(det))/a;
      if(t>=0 && t<nearest){nearest=t;part=region;}
    }
  }
  const obstacle=sim.vaultRay?.(origin,dir,nearest);
  if(obstacle){nearest=obstacle.t;part=null;}
  else if(!sim.vaultRay && sim.sightBlocked(origin,point(nearest))){
    let low=0,high=nearest;
    for(let i=0;i<8;i++){const mid=(low+high)/2;if(sim.sightBlocked(origin,point(mid)))high=mid;else low=mid;}
    nearest=low;part=null;
  }
  return {part,end:point(nearest),range:nearest};
}
export function createOverdrive(emit){
  let active,firing,spent,remaining,charge,readyAt,nextShot,lastFire,beamEnd,hit,shoot;
  function reset(){
    active=firing=spent=shoot=false;remaining=0;charge=40;readyAt=nextShot=0;lastFire=-1;beamEnd=hit=null;
  }
  reset();
  return {reset,save:()=>structuredClone([active,firing,spent,remaining,charge,readyAt,nextShot,lastFire,beamEnd,hit,shoot]),
    restore(saved){
      if(!saved){reset();return;}
      [active,firing,spent,remaining,charge,readyAt,nextShot,lastFire,beamEnd,hit,shoot]=structuredClone(saved);
    },step(p,edges,input,state,dt){
    if(edges.finish && !spent){
      spent=active=true;remaining=20;readyAt=state.time+.65;
      emit('Overdrive','launch');
      state.cue='Overdrive equipped. Hold fire and track the defender.';
    }
    if(!active)return input;
    remaining=Math.max(0,remaining-dt);
    if(remaining===0){
      active=firing=shoot=false;beamEnd=hit=null;emit('Overdrive','end');
      return input;
    }
    if(!input.fire && state.time-lastFire>.5)charge=Math.min(40,charge+dt*20);
    firing=!!input.fire && state.time>=readyAt && (firing?charge>=1:charge>=10);
    shoot=firing && state.time>=nextShot;
    if(shoot){nextShot=state.time+.05-dt*.35;charge--;lastFire=state.time;}
    if(!firing){beamEnd=null;hit=null;}
    return {...input,fire:false};
  },resolve(sim,p,guard,state,credit){
    if(!shoot)return;
    shoot=false;
    const ray=fireRay(sim,p,guard);beamEnd=ray.end;hit=ray.part;
    if(!hit)return;
    const damage=(18-8*Math.min(1,Math.max(0,(ray.range-20)/23)))*(hit==='head'?3:hit==='legs'?0.85:1);
    guard.health=Math.max(0,(guard.health??150)-damage);
    if(!guard.health){guard.alive=false;guard.visible=false;remaining=20;}
    credit('Overdrive');
  },snapshot(){
    return {active,firing,fuel:Math.ceil(remaining*5),charge:Math.floor(charge),beamEnd,hit};
  }};
}
