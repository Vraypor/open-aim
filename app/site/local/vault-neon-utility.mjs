const WALL_LENGTH=32, SEPARATION=2.25, HEIGHT=3.7, PULSE_RADIUS=3.5;
const add=(p,v,k)=>({x:p.x+v.x*k,y:p.y+v.y*k,z:p.z+v.z*k});
const length=v=>Math.hypot(v.x,v.y,v.z);
const cross=(a,b)=>a.x*b.z-a.z*b.x;
const minus=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});

export function castNeonUtility({state:s,sim,p,eye,emit},key){
  if(key>1||s.used[key])return;
  s.used[key]=true;
  const heading={x:-Math.sin(p.yaw),y:0,z:-Math.cos(p.yaw)};
  if(key===0){
    const v={x:heading.x*Math.cos(p.pitch)*22,y:Math.sin(p.pitch)*22,z:heading.z*Math.cos(p.pitch)*22};
    s.neonBolt={position:eye(p.position),velocity:v,hits:0,until:s.time+5};
    s.neonPulses??=[];
    emit('Relay Bolt','cast');s.cue='Relay Bolt travelling.';
  }else{
    const lateral={x:Math.cos(p.yaw),y:0,z:-Math.sin(p.yaw)};
    s.neonWalls=[-SEPARATION,SEPARATION].map(offset=>{
      const start=add(p.position,lateral,offset);
      const hit=sim.vaultRay(eye(start),heading,WALL_LENGTH);
      return {start,end:add(start,heading,hit?.t??WALL_LENGTH),height:HEIGHT};
    });
    s.laneOrigin={...p.position};s.laneHeading=heading;s.laneUntil=s.time+5;
    emit('Fast Lane','cast');s.cue='Move between the two walls.';
  }
}

export function stepNeonUtility({state:s,sim,p,credit,eye},guard,dt){
  const b=s.neonBolt;
  if(b){
    b.velocity.y-=14*dt;
    const speed=length(b.velocity), dir=add({x:0,y:0,z:0},b.velocity,1/speed);
    const hit=sim.vaultRay(b.position,dir,speed*dt);
    if(hit){
      const point=add(b.position,dir,hit.t),normal={x:hit.nx,y:hit.ny,z:hit.nz};
      let dot=b.velocity.x*normal.x+b.velocity.y*normal.y+b.velocity.z*normal.z;
      if(dot>0){normal.x*=-1;normal.y*=-1;normal.z*=-1;dot*=-1;}
      const position=add(point,normal,.06);
      s.neonPulses.push({position,radius:PULSE_RADIUS,at:s.time+.22,end:s.time+.92});
      if(++b.hits===2)s.neonBolt=null;
      else{b.position=position;b.velocity=add(b.velocity,normal,-1.78*dot);}
    }else b.position=add(b.position,b.velocity,dt);
    if(s.time>b.until)s.neonBolt=null;
  }
  s.neonPulses=(s.neonPulses??[]).filter(pulse=>pulse.end>s.time);
  for(const pulse of s.neonPulses){
    if(s.time<pulse.at||pulse.fired)continue;
    pulse.fired=true;
    const target=eye(guard.position);
    if(guard.alive&&length(minus(target,pulse.position))<=pulse.radius&&!sim.sightBlocked(pulse.position,target)){
      s.hinderUntil=s.time+2.5;credit('Relay Bolt');s.cue='Relay Bolt concussed the guard.';
    }
  }
  if(s.laneUntil<=s.time)s.neonWalls=null;
  if(!s.neonWalls)return false;
  const delta=minus(p.position,s.laneOrigin),h=s.laneHeading;
  const along=delta.x*h.x+delta.z*h.z;
  if(along>1 && Math.abs(cross(delta,h))<SEPARATION &&
      s.neonWalls.every(w=>length(minus(w.end,w.start))>=along))credit('Fast Lane');
  const from=eye(guard.position),ray=minus(eye(p.position),from);
  return s.neonWalls.some(w=>{
    const segment=minus(w.end,w.start),offset=minus(w.start,from),den=cross(ray,segment);
    if(Math.abs(den)<1e-8)return false;
    const t=cross(offset,segment)/den,u=cross(offset,ray)/den;
    const y=from.y+ray.y*t;
    return t>=0&&t<=1&&u>=0&&u<=1&&y>=w.start.y&&y<=w.start.y+w.height;
  });
}
