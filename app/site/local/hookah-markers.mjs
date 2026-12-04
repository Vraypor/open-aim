import {createVaultWorld} from './vault-cast-world.mjs';
import {Group, Mesh, MeshBasicMaterial, RingGeometry, OctahedronGeometry, DoubleSide} from '/studio/vendor/three.module.js';

export function createHookahMarkers(scene) {
  const group=new Group();
  const casts=createVaultWorld(group);
  function mesh(geometry,color) {
    const material=new MeshBasicMaterial({color,side:DoubleSide,transparent:true,opacity:.85,depthWrite:false});
    const marker=new Mesh(geometry,material);
    group.add(marker);
    return marker;
  }
  const swarm=mesh(new RingGeometry(2.28,2.5,48),0xf556ae);
  swarm.rotation.x=-Math.PI/2;
  const ally=mesh(new OctahedronGeometry(.14),0x42f1c5);
  const flash=mesh(new OctahedronGeometry(.23),0xfff1a6);
  const landing=mesh(new RingGeometry(.9,1.05,40),0x42f1ef);
  landing.rotation.x=-Math.PI/2;
  const anchor=mesh(new OctahedronGeometry(.25),0xf556ae);
  const beacon=mesh(new OctahedronGeometry(.21),0xaaa4ff);
  function point(mesh,p,height){
    mesh.visible=!!p;
    if(p)mesh.position.set(p.x,p.y+height,p.z);
  }
  scene.add(group);
  function mark(marker, actor, height) {
    marker.visible=!!actor?.alive;
    if(marker.visible)marker.position.set(actor.position.x,actor.position.y+height,actor.position.z);
  }
  return {
    update(snapshot) {
      const h=snapshot.hookah;
      point(landing,h.landing,.15);
      point(anchor,h.wire&&h.device,1.35);
      point(beacon,h.utilityWorld?.length?null:h.marker,.35);
      casts.update(h,snapshot);
      mark(ally,snapshot.actors.find(a=>a.templateId==='trader'),2.22);
      mark(flash,h.blinded&&snapshot.actors.find(a=>a.templateId===(h.vault?'guard':'killjoy')),2.18);
      swarm.visible=h.hazard;
      if(h.hazard){
        const p=h.hazardPosition;swarm.position.set(p.x,p.y+.12,p.z);
        swarm.material.opacity=.65+.33*Math.sin(snapshot.tick*.12);
      }
    },
    dispose(){
      casts.dispose();scene.remove(group);
      for(const child of group.children){child.geometry.dispose();child.material.dispose();}
    }
  };
}
