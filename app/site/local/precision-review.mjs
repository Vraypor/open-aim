import {projectDirection} from './shot-diagram.mjs';
const DEG = 180 / Math.PI;
const ROW_LIMIT = 12000;
const rifles = new Set(['phantom', 'vandal', 'guardian', 'bulldog']);
const horizontalFov = Math.tan(103 / 2 / DEG);
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const delta = (p, o) => ({x: p.x - o.x, y: p.y - o.y, z: p.z - o.z});
const at = (o, d, t) => ({x:o.x+d.x*t, y:o.y+d.y*t, z:o.z+d.z*t});
const unit = v => { const n = Math.hypot(v.x,v.y,v.z) || 1; return {x:v.x/n,y:v.y/n,z:v.z/n}; };
const angle = (a,b) => Math.acos(Math.max(-1, Math.min(1,dot(a,b)))) * DEG;
const band = m => m < 15 ? 'close' : m < 30 ? 'medium' : 'long';

function projection(point,eye,yaw,pitch) {
  const v=delta(point,eye), cy=Math.cos(yaw), sy=Math.sin(yaw), cp=Math.cos(pitch), sp=Math.sin(pitch);
  const flat=-sy*v.x-cy*v.z, depth=flat*cp+v.y*sp;
  return depth>0 && Math.abs(cy*v.x-sy*v.z)<=depth*horizontalFov &&
    Math.abs(v.y*cp-flat*sp)<=depth*horizontalFov*9/16;
}

// Support radius of the posed sphere/capsule along the screen-horizontal axis.
function support(part,right) {
  const [x,y,z,w]=part.q ?? [0,0,0,1];
  const axis={x:2*(x*y-w*z),y:1-2*(x*x+z*z),z:2*(y*z+w*x)};
  return part.radius + Math.abs(dot(axis,right))*(part.halfLength||0);
}

export function headMeasure(eye,direction,parts,hitTest,canSee) {
  if (!parts.length) return null;
  const center={x:0,y:0,z:0};
  for (const p of parts) for (const axis of ['x','y','z']) center[axis]+=p.center[axis]/parts.length;
  const v=delta(center,eye), rangeM=Math.hypot(v.x,v.y,v.z);
  if (!(rangeM>0)) return null;
  const right=unit({x:-v.z,y:0,z:v.x});
  if (!right.x && !right.z) right.x=1;
  let low=Infinity, high=-Infinity, first=Infinity;
  for (const p of parts) {
    const side=dot(delta(p.center,center),right), extent=support(p,right);
    low=Math.min(low,side-extent); high=Math.max(high,side+extent);
    const distance=hitTest(eye,direction,p);
    if (distance!=null && distance>=0) first=Math.min(first,distance);
  }
  const widthDeg=2*Math.atan2((high-low)/2,rangeM)*DEG;
  if (!(widthDeg>0)) return null;
  const errorDeg=angle(direction,unit(v)), errorWidths=errorDeg/widthDeg;
  const onHead=Number.isFinite(first) && canSee(at(eye,direction,first));
  const offset=projectDirection(direction,v);
  return {horizontalWidths:offset ? -offset.x/widthDeg : null,verticalWidths:offset ? -offset.y/widthDeg : null,center,rangeM,rangeBand:band(rangeM),widthDeg,errorDeg,errorWidths,onHead};
}

export function createPrecisionReview() {
  let active=false, entries, shots, exposures, firstError, fresh, current, lastMoved, previousExposure, truncated;
  const scored=new Map(), held=new Map();
  function push(list,row) {
    if (list.length>=ROW_LIMIT) { truncated=true; return false; }
    list.push(row); return true;
  }
  function error(tick,kind,actorId) { firstError??={tick,kind,actorId}; }
  function reset() {
    globalThis.__entryResetShotFrames?.();
    active=true; entries=[]; shots=[]; exposures=[]; fresh=[]; scored.clear(); held.clear();
    current=null; lastMoved=-Infinity; firstError=null; previousExposure=''; truncated=false;
  }
  function frame(ctx) {
    if (!active) return;
    const {tick,dt,player,eye,direction,actors,templates,head,parts,hitTest,canSee}=ctx;
    current=ctx;
    const geometric=[], noticed=[];
    let primaryHit;
    const speed=Math.hypot(player.velocity.x,player.velocity.y);
    if (speed>.15) lastMoved=tick;
    for (const actor of actors) {
      if (!actor.alive || !actor.visible || actor.templateId===ctx.alliedTemplate) continue;
      const template=templates.get(actor.templateId);
      if (!template) continue;
      const humanoid=template.body.shape==='humanoid';
      const center=head(actor,template), centerVisible=canSee(center);
      if (humanoid && centerVisible) geometric.push(actor.id);
      if (actor.behavior?.shooter?.lastSeenTick===tick) noticed.push(actor.id);
      if (scored.get(actor.id)===actor.bornTick || !ctx.ready || (player.health??1)<=0 ||
          player.nearsight===1 || (player.blindUntil??0)>tick*dt) continue;
      if (!projection(center,eye,player.yaw,player.pitch)) continue;
      const geometry=parts(actor,template).filter(p=>p.zone==='head');
      const measure=headMeasure(eye,direction,geometry,hitTest,canSee);
      if (!measure || !(centerVisible || measure.onHead || geometry.some(p=>canSee(p.center)))) continue;
      if (measure.onHead && ctx.traceAim) {
        primaryHit??=ctx.traceAim()??{};
        measure.onHead=primaryHit.actorId===actor.id && primaryHit.part==='head';
      }
      scored.set(actor.id,actor.bornTick);
      const mode=ctx.mode==='clearing'||ctx.mode==='holding'?ctx.mode:
        (tick-lastMoved)*dt<=.2?'clearing':'holding';
      const row={actorId:actor.id,bornTick:actor.bornTick,tick,at:tick*dt,mode,
        weapon:ctx.weapon,rifleReady:rifles.has(ctx.weapon),...measure,
        strictOk:mode==='clearing'?measure.onHead&&measure.errorWidths<=.25:null,
        from:{...player.position}, enemy:{...measure.center}};
      if (push(entries,row)) {
        fresh.push(row);
        held.set(actor.id,row);
      }
    }
    const key=JSON.stringify([geometric,noticed]);
    if (key!==previousExposure) {
      previousExposure=key;
      push(exposures,{tick,actorIds:geometric,count:geometric.length,noticedIds:noticed,
        from:{...player.position},yaw:player.yaw});
    }
    if (geometric.length>1) error(tick,'multiple-sightlines',geometric[0]);
    const missed=fresh.find(e=>e.tick===tick && e.mode==='clearing'&&!e.onHead);
    if (missed) error(tick,'entry-placement',missed.actorId);
  }
  function shot(event,poses,poseTime,preHit) {
    if (!active || !current || current.tick!==event.tick) return;
    const {templates,parts,canSee,hitTest}=current;
    let chosen=null, closest=Infinity;
    for (const actor of poses) {
      if (!actor.alive || !actor.visible || actor.templateId===current.alliedTemplate) continue;
      const template=templates.get(actor.templateId);
      if (!template) continue;
      const geometry=parts(actor,template,poseTime).filter(p=>p.zone==='head');
      const measure=headMeasure(event.origin,event.aimDirection,geometry,hitTest,canSee);
      if (!measure) continue;
      const actual=actor.id===(preHit?.actorId??event.hitActorId);
      if (!actual && ((!measure.onHead && !canSee(measure.center)) || measure.errorDeg>=90 || measure.errorDeg>=closest)) continue;
      chosen={actor,geometry,measure}; closest=measure.errorDeg;
      if (actual) break;
    }
    const actorId=chosen?.actor.id??null;
    const bullet=chosen && headMeasure(event.origin,event.direction,chosen.geometry,hitTest,canSee);
    const aimOnHead=!chosen?null:chosen.measure.onHead && preHit?.actorId===actorId && preHit?.part==='head';
    const bulletOnHead=bullet?.onHead??null;
    const classification=event.hitPart==='head'?'head-hit':!chosen?'no-visible-target':
      !aimOnHead?'aim-off-head':event.pellets?.length?'multi-pellet':
      bulletOnHead?'head-ray-obstructed':'spread-miss';
    const row={tick:event.tick,weapon:current.weapon,actorId,hitActorId:event.hitActorId,hitPart:event.hitPart,
      targetBasis:!chosen?null:preHit?.actorId===actorId?'pre-spread intersection':event.hitActorId===actorId?'bullet hit':'nearest visible head',
      origin:{...event.origin},targetCenter:chosen?.measure.center,targetWidthDeg:chosen?.measure.widthDeg,aimDirection:{...event.aimDirection},direction:{...event.direction},
      movementDeg:event.movementDeg,firingDeg:event.firingErrorDeg,spreadDeg:event.spreadDeg,
      aimOnHead,bulletOnHead,classification,errorDeg:chosen?.measure.errorDeg??null,
      errorWidths:chosen?.measure.errorWidths??null,rangeM:chosen?.measure.rangeM??null,
      deflectionDeg:angle(event.aimDirection,event.direction),pelletCount:event.pellets?.length??1};
    const prior=shots.at(-1);
    row.sincePriorShotMs=prior?.weapon===row.weapon ? (row.tick-prior.tick)*current.dt*1000 : null;
    if (push(shots,row)) globalThis.__entryRequestShotFrame?.(row);
    const entry=held.get(actorId);
    if (entry && entry.bornTick===chosen?.actor.bornTick) {
      entry.firstShotTick=event.tick; entry.shotErrorWidths=row.errorWidths;
      entry.shotErrorDeg=row.errorDeg; entry.shotOnHead=aimOnHead;
      if (entry.mode==='holding') entry.strictOk=aimOnHead && row.errorWidths<=.25;
      held.delete(actorId);
    }
    if (classification==='aim-off-head' || classification==='spread-miss') error(event.tick,classification,actorId);
  }
  return {get active(){return active;}, reset,frame,shot,
    drain(events) {
      if (!active) return;
      for (const event of events) if (event.kind==='enemyShot') push(exposures,{tick:event.tick,
        shootingId:event.actorId,damage:event.damage,from:current?{...current.player.position}:null});
      if (fresh.length) {const result=fresh; fresh=[]; return result;}
    },
    cancel(){active=false;current=null;},
    finish(dt){
      if (!active) return null;
      active=false;current=null;
      return {version:1,tickSeconds:dt,entries,shots,exposures,firstError,truncated,
        rangeBands:{closeMaxExclusive:15,mediumMaxExclusive:30},strictMaxWidths:.25};
    }};
}

export const precisionReview=globalThis.__aimPrecisionReview??=createPrecisionReview();
