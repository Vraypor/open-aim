export const otherKits = {
  Iso: ['Undercut', 'Contingency', 'Double Tap', 'Kill Contract'],
  Phoenix: ['Hot Hands', 'Blaze', 'Curveball', 'Run It Back'],
  Raze: ['Blast Pack', 'Boom Bot', 'Paint Shells', 'Showstopper'],
  Reyna: ['Devour', 'Leer', 'Dismiss', 'Empress'],
  Waylay: ['Lightspeed', 'Saturate', 'Refract / recall', 'Convergent Paths'],
  Yoru: ['Blindside', 'Fakeout', 'Gatecrash / teleport', 'Dimensional Drift'],
};

const equipFirst = new Set([
  'Undercut', 'Contingency', 'Kill Contract', 'Hot Hands', 'Blaze', 'Curveball',
  'Boom Bot', 'Paint Shells', 'Showstopper', 'Leer', 'Lightspeed', 'Saturate',
  'Convergent Paths', 'Blindside', 'Fakeout', 'Gatecrash / teleport', 'Dimensional Drift',
]);
const alternate = new Set(['Contingency','Hot Hands','Curveball','Paint Shells','Lightspeed','Fakeout','Gatecrash / teleport']);

const distance = (a,b) => Math.hypot(a.x-b.x, a.y-b.y, a.z-b.z);
function along(p, length) {
  return {x:p.position.x-Math.sin(p.yaw)*length, y:p.position.y,
    z:p.position.z-Math.cos(p.yaw)*length};
}

// Place casts along the aim line, clipping at the first solid obstruction.
function impact(ctx, maxRange, through=false) {
  const {p, defender, eye, sim} = ctx;
  const slope=Math.tan(p.pitch||0);
  const aimedGround=slope<-.04?1.35/-slope:Infinity;
  const range = Math.min(maxRange, aimedGround, Math.max(1, Math.hypot(defender.x-p.position.x,defender.z-p.position.z)));
  const dz = Math.max(0, Math.min(16, slope*range));
  const end=along(p,range);
  end.y += dz;
  if(through || !sim.sightBlocked(eye(p.position),eye(end)))return end;
  let near=0, far=1;
  for(let i=0;i<9;i++){
    const mid=(near+far)/2, point=along(p,range*mid);
    point.y+=dz*mid;
    if(sim.sightBlocked(eye(p.position),eye(point)))far=mid;else near=mid;
  }
  const point=along(p,range*near);point.y+=dz*near;return point;
}
function queue(ctx, kind, delay, radius, through=false) {
  const point=impact(ctx,ctx.lob?4:kind==='Showstopper'?65:40,through);
  const from=ctx.eye(ctx.p.position);
  (ctx.state.payloads??=[]).push({kind,point,from,yaw:ctx.p.yaw,radius,curve:ctx.curve,start:ctx.state.time,at:ctx.state.time+delay,through});
}
function damage(guard,amount){
  if(!guard.alive)return;
  guard.health=Math.max(0,(guard.health??150)-amount);
  if(guard.health===0){guard.alive=false;guard.visible=false;}
}
function launchPack(ctx){
  const {state:s,p,burst,lift}=ctx;
  const point=s.pack;
  if(distance(point,p.position)<4){burst(p,.44,10,lift(p,8));ctx.credit('Blast Pack');}
  (s.payloads??=[]).push({kind:'Blast Pack',point,radius:4,at:s.time});
  s.pack=null;ctx.emit('Blast Pack detonate','release');s.cue='Satchel detonated.';
}
function anchorReturn(ctx) {
  const {p,state:s}=ctx;
  ctx.moveTo(p,s.marker);s.anchorUntil=0;s.marker=null;s.damage=0;p.health=100;
  ctx.emit('Run It Back return','release');s.cue='Returned to the flame marker.';
}
export function castOther(ctx,key,release=false,alt=false) {
  const {agent,state:s,p,emit,credit,burst,lift}=ctx, now=s.time;
  const name=otherKits[agent][key];
  if(!name)return;
  if(name==='Blast Pack' && s.pack){launchPack(ctx);return;}
  if(name==='Gatecrash / teleport' && s.traveler){
    if(now<s.sentAt+.35){s.cue='Let the tether travel before teleporting.';return;}
    ctx.moveTo(p,s.traveler.position);s.traveler=null;s.phase=now+.3;
    emit('Gatecrash arrival','release');credit(name);s.cue='Teleported to the tether.';return;
  }
  if(name==='Refract / recall' && s.marker){
    ctx.moveTo(p,s.marker);s.marker=null;s.phase=now+.3;
    emit('Refract recall','release');credit(name);s.cue='Returned to the light beacon.';return;
  }
  if(name==='Dimensional Drift' && s.phase>now){
    s.phase=now;s.drifting=false;emit('Dimensional Drift exit','release');s.cue='Left the drift.';return;
  }
  if(s.used[key] && !(name==='Blast Pack' && s.used[key]<2))return;
  if((name==='Devour'||name==='Dismiss') && (!s.orb || s.orbUntil<=now ||
      (name==='Devour' && ctx.sim.sightBlocked(ctx.eye(p.position),ctx.eye(ctx.defender))))){
    s.cue=name+' needs a fresh soul orb from the guard.';return;
  }
  if((name==='Fakeout'||name==='Boom Bot'||name==='Gatecrash / teleport')&&!ctx.sim.moveVaultProbe)return;
  if(equipFirst.has(name) && !release){
    if(s.equipped?.key===key){s.equipped=null;s.cue='Rifle ready.';return;}
    s.equipped={name,key,weapon:p.weapon,knife:p.knife};
    if(name==='Showstopper' && !s.rocketUntil)s.rocketUntil=now+10;
    emit(name,'equip');
    s.cue=name+' ready. '+(alternate.has(name)?'Fire or use alternate fire.':'Fire to cast.');
    return;
  }
  // Raze can satchel while carrying her armed launcher.
  if(name!=='Blast Pack' || s.equipped?.name!=='Showstopper')s.equipped=null;
  s.used[key]=(s.used[key]||0)+1;emit(name,'release');s.cue=name+' active.';
  switch(name){
    case 'Undercut': queue(ctx,name,.18,2.4,true);return;
    case 'Contingency': case 'Blaze':
      s.wall={kind:name,start:{...p.position},yaw:p.yaw,speed:alt?1.5:3,at:now,end:now+(name==='Blaze'?6:4)};break;
    case 'Double Tap': s.focusAt=now+.45;s.focusUntil=now+10;break;
    case 'Kill Contract': queue(ctx,name,.45,4,true);return;
    case 'Hot Hands': queue({...ctx,lob:alt},name,.35,3);return;
    case 'Curveball': case 'Blindside': queue({...ctx,curve:alt?1:-1},name,name==='Curveball'?.6:.75,12);return;
    case 'Run It Back': s.marker={...p.position};s.anchorUntil=now+10;break;
    case 'Blast Pack':
      s.pack=along(p,.6);s.packUntil=now+5;s.cue='Satchel placed. Press Q to detonate.';return;
    case 'Boom Bot': case 'Fakeout':
      if(alt && name==='Fakeout'){s.storedEcho=structuredClone(p);s.cue='Echo placed. Press F to send it forward.';return;}
      s.decoy=structuredClone(p);s.decoyKind=name;s.decoyUntil=now+(name==='Boom Bot'?6:8);s.decoyAt=now;return;
    case 'Paint Shells': queue({...ctx,lob:alt},name,.8,4);return;
    case 'Showstopper': s.rocketUntil=0;queue(ctx,name,.22,5.5);return;
    case 'Leer': queue(ctx,name,.22,15);return;
    case 'Devour': s.orb=false;s.healUntil=now+2;s.healCap=150;s.overhealUntil=now+12;break;
    case 'Dismiss': s.orb=false;s.phase=now+1.5;break;
    case 'Empress': s.empress=true;break;
    case 'Lightspeed':
      burst(p,.33,18,lift(p,Math.max(0,Math.sin(p.pitch)*14)));s.secondDashAt=alt?0:now+.33;break;
    case 'Saturate':queue(ctx,name,.36,5);return;
    case 'Refract / recall': s.marker={...p.position};s.cue='Beacon placed. Press E to return.';break;
    case 'Convergent Paths':queue(ctx,name,.8,5,true);s.boostAt=now+.8;break;
    case 'Gatecrash / teleport': s.traveler=structuredClone(p);s.tetherMoving=!alt;s.sentAt=now;s.cue='Sending tether. Press E to teleport.';return;
    case 'Dimensional Drift':s.phase=now+6;s.drifting=true;s.cue='Scout with your weapon holstered. Press X to exit.';break;
  }
  credit(name);
}

export function stepOtherStart(ctx,input,dt,edges={}){
  const {state:s,p,sim}=ctx, now=s.time;
  if(s.rocketUntil && now>=s.rocketUntil){
    s.rocketUntil=0;s.used[3]=1;
    if(s.equipped?.name==='Showstopper'){s.equipped=null;s.cue='Launcher expired.';}
  }
  const fire=!!input.fire&&!s.fireWasDown, held=s.equipped;
  s.fireWasDown=!!input.fire;
  if(!input.fire)s.consumeFire=false;
  if(held && (held.weapon!==p.weapon||held.knife!==p.knife))s.equipped=null;
  if(s.equipped && (fire || (edges.vaultSlide && alternate.has(held.name)))){
    castOther(ctx,held.key,true,!!edges.vaultSlide);
    s.consumeFire=!!input.fire;
  }
  if(edges.hold && s.storedEcho){
    s.decoy=s.storedEcho;s.storedEcho=null;s.decoyKind='Fakeout';s.decoyAt=now;s.decoyUntil=now+8;
    ctx.emit('Fakeout','release');
  }else if(edges.hold && s.traveler){
    s.traveler=null;ctx.emit('Gatecrash arrival','decoy');s.cue='Triggered a false teleport arrival.';
  }
  if(s.secondDashAt && now>=s.secondDashAt){
    s.secondDashAt=0;ctx.burst(p,.33,18);ctx.emit('Lightspeed','release');
  }
  if(s.traveler){
    if(now>=s.sentAt+20)s.traveler=null;
    else if(s.tetherMoving)sim.moveVaultProbe(s.traveler,5.5);
  }
  if(s.drifting && now>=s.phase){s.drifting=false;ctx.emit('Dimensional Drift exit','release');s.cue='Left the drift.';}
  if(s.pack && now>=s.packUntil)launchPack(ctx);
  if(s.anchorUntil && now>=s.anchorUntil)anchorReturn(ctx);
  if(s.focusAt && now>=s.focusAt){s.focusAt=0;s.shield=true;}
  if(s.focusUntil && now>=s.focusUntil){s.focusUntil=0;s.shield=false;s.focusOrb=null;}
  if(s.focusOrb && !held && !s.consumeFire && input.fire && ctx.looking(p,s.focusOrb,5) && !sim.sightBlocked(ctx.eye(p.position),s.focusOrb)){
    s.shield=true;s.focusOrb=null;s.cue='Energy orb absorbed. Shield restored.';
  }
  if(s.orb && now>=s.orbUntil)s.orb=false;
  if(s.boostAt && now>=s.boostAt){s.boostAt=0;s.hasteUntil=now+4;}
  if(s.healUntil>now){
    p.health=Math.min(s.healCap,(p.health??100)+dt*25);
    s.damage=Math.max(0,s.damage-dt*.55);
  }
  if(!s.empress && s.overhealUntil && now>s.overhealUntil && p.health>100)p.health=Math.max(100,p.health-dt*20);
  return held || s.consumeFire || s.focusAt>now?{...input,fire:false}:input;
}

function wallCoords(w,point) {
  const dx=point.x-w.start.x,dz=point.z-w.start.z;
  return {along:-Math.sin(w.yaw)*dx-Math.cos(w.yaw)*dz, across:Math.cos(w.yaw)*dx-Math.sin(w.yaw)*dz};
}
export function otherScreened({state:s,p},guard){
  const w=s.wall;if(!w || s.time>=w.end)return false;
  const a=wallCoords(w,p.position),b=wallCoords(w,guard.position);
  if(w.kind==='Contingency'){
    const front=.8+(s.time-w.at)*(w.speed??3), t=(front-a.along)/(b.along-a.along);
    return t>=0 && t<=1 && Math.abs(a.across+(b.across-a.across)*t)<3;
  }
  if(a.across*b.across>0 && Math.min(Math.abs(a.across),Math.abs(b.across))>.35)return false;
  const t=Math.min(1,Math.max(0,a.across/(a.across-b.across)||0));
  const cross=a.along+(b.along-a.along)*t;
  return cross>=-.35 && cross<=16;
}

export function stepOtherEnd(ctx,guard,dt){
  const {state:s,sim,p,agent,credit}=ctx, now=s.time;
  if(!otherKits[agent])return;
  if(s.decoy){
    const decoy=s.decoy, visible=!sim.sightBlocked(ctx.eye(decoy.position),ctx.eye(guard.position));
    const near=distance(decoy.position,guard.position),bot=s.decoyKind==='Boom Bot';
    if(bot && guard.alive && visible && near<12 && ctx.looking(decoy,ctx.eye(guard.position),55))s.locked=true;
    if(bot && s.locked)decoy.yaw=Math.atan2(decoy.position.x-guard.position.x,decoy.position.z-guard.position.z);
    const previous={...decoy.position};
    sim.moveVaultProbe(decoy,bot&&s.locked?8:5);
    if(bot && !s.locked && distance(previous,decoy.position)<dt*.15 && !(s.bounceAfter>now)){
      decoy.yaw+=Math.PI*.72;s.bounceAfter=now+.3;
    }
    if(guard.alive && visible && (bot?near<2:now-s.decoyAt>.55 && near<22)){
      if(bot)damage(guard,100);else {s.decoyContact=true;s.blind=now+2;}
      credit(s.decoyKind);s.cue=bot?'Boom Bot struck the guard.':'The guard shot the decoy and was flashed.';s.decoy=null;
    }else if(now>s.decoyUntil)s.decoy=null;
  }
  const due=(s.payloads||[]).filter(e=>e.at<=now);
  if(due.length)s.payloads=s.payloads.filter(e=>e.at>now);
  for(const e of due){
    if((e.kind==='Curveball'||e.kind==='Blindside') && distance(p.position,e.point)<7 &&
       ctx.looking(p,ctx.eye(e.point),55) && !sim.sightBlocked(ctx.eye(p.position),ctx.eye(e.point))){
      s.selfFlashUntil=now+.85;
    }
    if(e.kind==='Paint Shells')s.payloads.push({...e,kind:'Cluster',from:{...e.point},start:now,radius:5,at:now+.48});
    if(e.kind==='Hot Hands')s.fireZone={point:e.point,until:now+3.25};
    if(e.kind==='Leer')s.eyePoint={...e.point,y:e.point.y+1.6};
    const hit=guard.alive && distance(guard.position,e.point)<=e.radius &&
      (e.through || !sim.sightBlocked(ctx.eye(e.point),ctx.eye(guard.position)));
    if(!hit)continue;
    const kind=e.kind;
    switch(kind){
      case 'Undercut':s.fragileUntil=now+4;break;
      case 'Kill Contract':s.duelUntil=now+8;s.cue='Isolated the guard. Win the duel before the timer ends.';break;
      case 'Hot Hands':break;
      case 'Paint Shells':
        damage(guard,60);break;
      case 'Cluster':damage(guard,90);break;
      case 'Showstopper':damage(guard,150);break;
      case 'Blast Pack':damage(guard,40);break;
      case 'Saturate':case 'Convergent Paths':s.hinderUntil=now+(kind==='Saturate'?3:5);break;
      case 'Leer':s.nearsightUntil=now+1.7;break;
      default:s.blind=now+1.6;break;
    }
    credit(kind==='Cluster'?'Paint Shells':kind);
  }
  if(agent==='Reyna')s.blind=s.nearsightUntil>now && distance(guard.position,p.position)>3?s.nearsightUntil:0;
  if(s.wall?.kind==='Blaze' && s.wall.end>now){
    const w=s.wall;
    const touches=point=>{const at=wallCoords(w,point);return Math.abs(at.across)<.6&&at.along>=-.5&&at.along<16;};
    if(touches(p.position)){s.healUntil=now+1;s.healCap=100;}
    if(touches(guard.position))damage(guard,dt*30);
  }
  if(s.fireZone?.until>now){
    if(distance(p.position,s.fireZone.point)<3){s.healUntil=now+1;s.healCap=100;credit('Hot Hands');}
    if(distance(guard.position,s.fireZone.point)<3 && !sim.sightBlocked(ctx.eye(guard.position),ctx.eye(s.fireZone.point)))damage(guard,dt*60);
  }
  if(s.fragileUntil>now && s.guardHealth>guard.health)damage(guard,s.guardHealth-guard.health);
  s.guardHealth=guard.health??150;
  if(!guard.alive && !s.guardDown){
    s.guardDown=true;
    if(agent==='Reyna'){s.orb=true;s.soulPoint={...guard.position,y:guard.position.y+1.4};s.orbUntil=now+3;if(s.empress){s.healUntil=now+2;s.healCap=150;}}
    if(agent==='Iso' && s.focusUntil>now)s.focusOrb={...guard.position,y:guard.position.y+2.3};
    if(s.duelUntil){s.duelUntil=0;s.cue='The guard fell. Duel won.';}
  }
  if(guard.alive && s.duelUntil && s.duelUntil<=now){s.duelUntil=0;s.damage=2;s.cue='The duel expired.';}
}

// Visual positions are derived from the simulation clock so rewind, pause and
// fixed-step replay render the same utility at the same location.
export function otherWorld(s,agent) {
  if(!otherKits[agent])return [];
  const items=[], now=s.time;
  function item(kind,position,stage,extra={}) {
    if(position)items.push({kind,position:{...position},stage,...extra});
  }
  for(const e of s.payloads||[]){
    if(!e.from)continue;
    const t=Math.max(0,Math.min(1,(now-e.start)/(e.at-e.start)));
    const pos={x:e.from.x+(e.point.x-e.from.x)*t,y:e.from.y+(e.point.y-e.from.y)*t,
      z:e.from.z+(e.point.z-e.from.z)*t};
    const arc=4*t*(1-t);
    if(['Paint Shells','Hot Hands','Saturate','Cluster'].includes(e.kind))pos.y+=2.1*arc;
    if(e.kind==='Curveball'){pos.x+=Math.cos(e.yaw)*(e.curve??-1)*1.3*arc;pos.z-=Math.sin(e.yaw)*(e.curve??-1)*1.3*arc;}
    if(e.kind==='Blindside')pos.y+=Math.abs(Math.sin(t*Math.PI*1.7))*.75;
    item(e.kind,pos,'projectile',{yaw:e.yaw,age:now-e.start});
  }
  item('Fakeout',s.storedEcho?.position,'device',{yaw:s.storedEcho?.yaw});
  item(s.decoyKind,s.decoy?.position,'device',{yaw:s.decoy?.yaw});
  item('Gatecrash / teleport',s.traveler?.position,'device',{yaw:s.traveler?.yaw});
  item('Blast Pack',s.pack,'device');
  if(agent==='Waylay')item('Refract / recall',s.marker,'device');
  if(s.anchorUntil>now)item('Run It Back',s.marker,'device');
  item('Energy Orb',s.focusOrb,'device');
  if(s.orb)item('Soul Orb',s.soulPoint,'device');
  if(s.nearsightUntil>now && agent==='Reyna')item('Leer',s.eyePoint,'device');
  if(s.fireZone?.until>now)item('Hot Hands',s.fireZone.point,'zone',{radius:3});
  if(s.wall?.end>now){
    const w=s.wall, flame=w.kind==='Blaze', age=now-w.at;
    const length=flame?Math.min(16,1+age*25):.24;
    const pos=along({position:w.start,yaw:w.yaw},flame?length/2:.8+age*(w.speed??3));
    pos.y+=1.65;
    item(w.kind,pos,'wall',{yaw:w.yaw,width:flame?.25:6,height:3.3,length,age});
  }
  return items;
}
