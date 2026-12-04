// Adapt live player projectile positions to the imported flash particle renderer.
// Actor flash tracks use the same pack/system names and particle time in seconds.
const packs={Curveball:['phx','proj','boom'],Blindside:['yru','light','boom'],Leer:['rey','proj','death']};
export const vaultFlashAgent=doc=>{
  const agent=doc?.meta?.vaultEntry?.agent;
  return ['Phoenix','Yoru','Reyna'].includes(agent)?agent.toLowerCase():null;
};
export function createVaultFlashTrack(){
  const tracks=new Map();
  let round,previous=-1;
  function clear(){tracks.clear();previous=-1;round=null;}
  function append(snapshot,now,renderer,output,visible){
    const view=snapshot.hookah;
    if(!view?.vault){if(tracks.size)clear();return;}
    if(round!==view.rep||now<previous)clear();
    round=view.rep;previous=now;
    for(const item of view.utilityWorld??[]){
      const pack=packs[item.kind];if(!pack||!renderer?.hasPack(pack[0]))continue;
      const p=item.position,pos=[p.x,p.y,p.z],yaw=item.yaw??0;
      let track=tracks.get(item.kind);
      if(!track||track.stage!==item.stage||track.ended){
        track={start:now-(item.age??0),stage:item.stage,dir:[-Math.sin(yaw),0,-Math.cos(yaw)],pack};
        tracks.set(item.kind,track);
      }
      track.last=now;track.pos=pos;track.ended=false;
      const sys=item.stage==='device'?'birth':pack[1];
      const effect={sys:pack[0]+'.'+sys,t:Math.max(0,now-track.start),pos,dir:track.dir,order:1,seed:11};
      if(visible(effect))output.push(effect);
    }
    for(const [kind,track] of tracks){
      if(track.last===now)continue;
      track.ended=true;
      const age=now-track.last;
      if(age>1.15){tracks.delete(kind);continue;}
      const effect={sys:track.pack[0]+'.'+track.pack[2],t:age,pos:track.pos,dir:track.dir,order:2,seed:12};
      if(visible(effect))output.push(effect);
    }
  }
  return {append,clear};
}
