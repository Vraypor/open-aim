// Neon ships one skinned ability-arm set. Borrow its equip and idle clips for the
// recreated casts, keeping the gameplay High Gear state in the simulation intact.
export function createVaultNeonPose(){
  let rep,cast=0,at=0,until=0,previous=-1,active=false,driveAt=0;
  return function pose(snapshot,seconds){
    const v=snapshot.hookah,n=snapshot.neon;
    if(v?.agent!=='Neon'||!n){rep=null;cast=0;active=false;until=0;previous=-1;return n??null;}
    if(rep!==v.rep||previous>seconds||cast>(v.castId??0)){
      rep=v.rep;cast=0;active=false;until=0;
    }
    previous=seconds;
    if(v.overdrive?.active&&!active)driveAt=seconds;
    active=!!v.overdrive?.active;
    if(cast!==v.castId){
      const event=v.casts?.at(-1);
      cast=v.castId??0;
      if(event?.effect==='Relay Bolt'||event?.effect==='Fast Lane'){
        at=seconds;until=seconds+(event.effect==='Relay Bolt'?.36:.58);
      }else until=0;
    }
    if(seconds<until||active&&(!n.highGear||v.overdrive.firing)){
      return {...n,highGear:true,equipAt:seconds<until?at:driveAt,awayAt:null,sprinting:false};
    }
    return n;
  };
}
