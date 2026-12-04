// World-space cast props are pooled across simulation snapshots and checkpoint retries.
import {Group,Mesh,MeshBasicMaterial,BoxGeometry,SphereGeometry,OctahedronGeometry,
  CylinderGeometry,TorusGeometry,Vector3,DoubleSide} from '/studio/vendor/three.module.js';

const colors={Iso:0xae8dff,Neon:0x22caff,Phoenix:0xff792c,Raze:0xffb52c,
  Reyna:0xdf55fc,Waylay:0xffe997,Yoru:0x466bff,Hush:0x8ae9cb};
export function createVaultWorld(parent){
  const pool=new Map(),materials=new Map(),geometries=new Map();
  const up=new Vector3(0,1,0),delta=new Vector3();
  let serial=0;
  function geom(shape){
    if(!geometries.has(shape)){
      const build={box:()=>new BoxGeometry(1,1,1),sphere:()=>new SphereGeometry(.5,12,8),
        shard:()=>new OctahedronGeometry(.5),ring:()=>new TorusGeometry(.47,.03,5,36),
        rod:()=>new CylinderGeometry(.5,.5,1,8)};
      geometries.set(shape,build[shape]());
    }
    return geometries.get(shape);
  }
  function part(root,shape,color,opacity,x,y,z,sx,sy,sz){
    const k=color+'|'+opacity;
    if(!materials.has(k))materials.set(k,new MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity===1,side:DoubleSide}));
    const mesh=new Mesh(geom(shape),materials.get(k));mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);
    root.add(mesh);return mesh;
  }
  function model(kind,stage,color){
    const root=new Group();
    const add=(shape,x,y,z,sx,sy,sz,opacity=1,c=color)=>part(root,shape,c,opacity,x,y,z,sx,sy,sz);
    const hoop=(x,y,z,r,opacity=.85)=>{const ring=add('ring',x,y,z,r,r,r,opacity);ring.rotation.x=Math.PI/2;};
    if(stage==='wall'){
      add('box',0,.5,0,1,1,1,.35);
      for(const h of [.03,.27,.73,.98])add('box',0,h,0,1.02,h===.27||h===.73?.008:.02,1.02,.8);
    }else if(stage==='zone'||kind==='Relay Pulse'){
      const floor=add('rod',0,.018,0,2,.036,2,.19);floor.renderOrder=1;
      hoop(0,.045,0,2);hoop(0,.04,0,1.7,.45);
      if(kind==='Hot Hands')for(let i=0;i<7;i++)add('shard',.65*Math.cos(i*.9),.12,.65*Math.sin(i*.9),.1,.4,.1,.75);
    }else if(kind==='Fakeout'){
      add('sphere',0,1.55,0,.26,.31,.27,.96);
      add('box',0,1.12,0,.41,.55,.23,.86);
      for(const side of [-1,1]){
        add('rod',side*.245,1.1,-.065,.115,.51,.13,.9).rotation.x=side*.35;
        add('rod',side*.11,.47,0,.15,.86,.17,.9).rotation.x=side*.17;
      }
    }else if(kind==='Boom Bot'){
      add('box',0,.29,0,.49,.32,.61);add('shard',0,.46,-.19,.24,.16,.22,1,0xecfff9);
      for(const side of [-1,1])for(const z of [-.18,.18]){
        add('rod',side*.25,.14,z,.25,.1,.25,1,0x394449).rotation.z=Math.PI/2;
      }
    }else if(kind==='Blast Pack'){
      add('box',0,.09,0,.43,.16,.3);add('box',0,.18,0,.23,.03,.18,1,0x66ffc9);

    }else if(kind==='Beam'){
      add('rod',0,0,0,1,1,1,.42);add('rod',0,0,0,.33,1,.33,1,0xddfaff);
    }else if(kind==='Gatecrash / teleport'||kind==='Refract / recall'||kind==='Run It Back'){
      add('shard',0,.2,0,.3,.42,.3,.93);hoop(0,.055,0,.62);
    }else{
      add(kind==='Energy Orb'||kind==='Hot Hands'?'sphere':'shard',0,0,0,.3,.34,.3);
      add('ring',0,0,0,.41,.41,.41,.68);
    }
    parent.add(root);return root;
  }
  function place(key,kind,stage,pos,color){
    let item=pool.get(key);
    if(!item){item=model(kind,stage,color);pool.set(key,item);}
    item.visible=true;item.userData.frame=serial;item.position.set(pos.x,pos.y,pos.z);return item;
  }
  function update(h,snapshot){
    serial++;
    const color=colors[h.agent]??0xadcfff;
    for(const [i,item] of (h.utilityWorld??[]).entries()){
      const {kind,stage,position}=item;
      if(!position||['Leer','Curveball','Blindside'].includes(kind))continue;
      const prop=place(h.agent+i+kind+stage,kind,stage,position,color);
      prop.rotation.y=item.yaw??0;
      if(stage==='wall'){prop.position.y-=(item.height??3)/2;prop.scale.set(item.width??1,item.height??3,item.length??1);}
      else if(stage==='zone')prop.scale.set(item.radius??1,1,item.radius??1);
      else if(kind==='Fakeout'){
        const stride=.32*Math.sin((item.age??snapshot.tick/128)*12);
        prop.children[3].rotation.x=stride;prop.children[5].rotation.x=-stride;
      }else if(stage==='projectile')prop.rotation.z=snapshot.tick*.055;
    }
    if(h.neonBolt)place('relay','Relay Bolt','projectile',h.neonBolt,colors.Neon).rotation.z=snapshot.tick*.1;
    for(const [i,p] of (h.neonPulses??[]).entries()){
      const pulse=place('pulse'+i,'Relay Pulse','zone',p.position,colors.Neon);
      pulse.scale.set(p.radius,1,p.radius);
    }
    for(const [i,w] of (h.neonWalls??[]).entries()){
      const wall=place('lane'+i,'Fast Lane','wall',w.start,colors.Neon);
      const dx=w.end.x-w.start.x,dz=w.end.z-w.start.z;
      wall.position.x+=dx/2;wall.position.z+=dz/2;
      wall.rotation.y=Math.atan2(dx,dz);wall.scale.set(.075,w.height,Math.hypot(dx,dz));
    }
    const drive=h.overdrive,p=snapshot.player;
    if(drive?.firing&&drive.beamEnd&&p){
      const c=Math.cos(p.yaw),s=Math.sin(p.yaw),end=drive.beamEnd;
      const start={x:p.position.x+.24*c-.3*s,y:p.position.y+(p.crouch?.86:1.27),z:p.position.z-.24*s-.3*c};
      const beam=place('beam','Beam','beam',start,colors.Neon);
      delta.set(end.x-start.x,end.y-start.y,end.z-start.z);
      const len=delta.length();beam.position.addScaledVector(delta,.5);
      if(len>.002){beam.quaternion.setFromUnitVectors(up,delta.normalize());beam.scale.set(.045,len,.045);}
      else beam.visible=false;
      const contact=place('spark','Relay Bolt','projectile',end,colors.Neon);contact.scale.setScalar(drive.hit?.7:.37);
    }
    for(const prop of pool.values())if(prop.userData.frame!==serial)prop.visible=false;
  }
  function dispose(){
    for(const prop of pool.values())parent.remove(prop);
    for(const mat of materials.values())mat.dispose();
    for(const geo of geometries.values())geo.dispose();
    pool.clear();materials.clear();geometries.clear();
  }
  return {update,dispose};
}
