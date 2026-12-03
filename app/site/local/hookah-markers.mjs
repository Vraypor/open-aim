import {Group, Mesh, MeshBasicMaterial, RingGeometry, OctahedronGeometry, DoubleSide} from '/studio/vendor/three.module.js';

export function createHookahMarkers(scene) {
  const group=new Group();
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
  scene.add(group);
  function mark(marker, actor, height) {
    marker.visible=!!actor?.alive;
    if(marker.visible)marker.position.set(actor.position.x,actor.position.y+height,actor.position.z);
  }
  return {
    update(snapshot) {
      const h=snapshot.hookah;
      mark(ally,snapshot.actors.find(a=>a.templateId==='trader'),2.22);
      mark(flash,h.blinded&&snapshot.actors.find(a=>a.templateId==='killjoy'),2.18);
      swarm.visible=h.hazard;
      if(h.hazard){
        const p=h.hazardPosition;swarm.position.set(p.x,p.y+.12,p.z);
        swarm.material.opacity=.65+.33*Math.sin(snapshot.tick*.12);
      }
    },
    dispose(){
      scene.remove(group);
      for(const child of group.children){child.geometry.dispose();child.material.dispose();}
    }
  };
}
