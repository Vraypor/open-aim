// Bind B Window and B Site coordinates are in the native Duality map's metres.
export const HOOKAH_CODE = '6aa70359381d7bab';
const pocket = { x: -43.8, y: 3.05, z: -114 };
const landing = { x: -45.1, y: 3, z: -104.6 };
const followerStart = { x: -45.8, y: 5.04, z: -97 };
const path = [followerStart, {x:-45.3,y:5,z:-100.8}, {x:-45.2,y:6.1,z:-102},
  landing, {x:-46.2,y:3,z:-108.2}];
const timings = ['first-contact', 'second-contact', 'plant'];
const reveals = ['Killjoy planned to trigger on Hush.', 'Killjoy planned to wait for the follower.', 'Killjoy planned to save the swarm for plant.'];
const flat = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const mix = (a,b,t) => a + (b-a)*t;
const eye = p => ({...p,y:p.y+1.5});

function aimed(player, target, degrees) {
  const dx=target.x-player.position.x, dz=target.z-player.position.z;
  const dy=target.y-player.position.y-1.5, cosPitch=Math.cos(player.pitch);
  const alignment=(-Math.sin(player.yaw)*cosPitch*dx + Math.sin(player.pitch)*dy - Math.cos(player.yaw)*cosPitch*dz);
  return alignment >= Math.hypot(dx,dy,dz)*Math.cos(degrees*Math.PI/180);
}

function newRep(variant, index, attempt) {
  return { variant, index, attempt, time:0, route:'window', hold:false, progress:0, exposure:0,
    risk:0, established:0, coverTime:0, blindUntil:0, flowUntil:0, dx:0, dz:0, spent:{}, swarmAt:null,
    pulled:false, displacedUntil:0, crossed:false, result:null, submit:false, cue:'Cover the defender pocket. F calls Long through Garden.' };
}

export function createHookahRound(seed) {
  let state=newRep((seed>>>0)%3,1,'first');
  let checkpoint=null;
  function result(success,reason) {
    state.result={shareCode:HOOKAH_CODE,success,score:success?100:0,reason,variant:timings[state.variant],
      route:state.route,seconds:Math.round(state.time*100)/100,attempt:state.attempt,rep:state.index};
  }
  return {
    save(){return structuredClone(state);},
    restore(saved){if(saved)state=structuredClone(saved);},
    get submitted(){return state.submit;},
    get failed(){return state.result?.success===false;},
    stepStart(sim, player, edges, input, dt) {
      if(!checkpoint)checkpoint=sim.saveState();
      if(state.result) {
        if(edges.flash || edges.flow) {
          const next=edges.flow, variant=(state.variant+(next?1:0))%3, index=state.index+1;
          sim.restoreState(checkpoint);
          state=newRep(variant,index,next?'varied':'fixed');
        } else if(edges.finish)state.submit=true;
        return {input:{...input,fire:false},forced:false};
      }
      state.time+=dt;
      const now=state.time;
      const target=eye(pocket);
      if(edges.hold && player.position.z>-102.5 && flat(player.position,path[1])<5){
        state.hold=true;state.route='window';state.cue='Long is taking Garden. Keep your crosshair on the defender pocket.';
      }
      if(edges.flash&&!state.spent.flash) {
        state.spent.flash=true;
        if(aimed(player,target,24)&&!sim.sightBlocked(eye(player.position),target)){
          state.blindUntil=now+3.3;state.cue='Flashbulb blinded Killjoy. Cross before she recovers.';
        } else state.cue='Flashbulb missed the defender. Rebuild cover or call Long.';
      }
      if(edges.pull&&!state.spent.pull){
        state.spent.pull=true;
        if(aimed(player,eye(landing),33)||aimed(player,target,18)){
          state.pulled=true;state.displacedUntil=now+2.5;state.route='displacement';state.cue='Killjoy pulled out of the pocket. Watch for her swarm.';
        } else state.cue='Displacement missed the landing pocket.';
      }
      if(edges.flow&&!state.spent.flow){
        state.spent.flow=true;state.route='flow';state.flowUntil=now+.74;
        state.dx=-Math.sin(player.yaw);state.dz=-Math.cos(player.yaw);
        state.cue='Flow active. Land near cover and turn onto Killjoy.';
      }
      const forced=now<state.flowUntil;
      if(forced){
        player.velocity={x:state.dx*12,y:state.dz*12};
        input={...input,fire:false,jump:edges.flow===true||input.jump};
      }
      return {input,forced};
    },
    stepEnd(sim,player,actors,dt){
      if(state.result)return;
      const defender=actors.find(a=>a.templateId==='killjoy');
      const follower=actors.find(a=>a.templateId==='trader');
      if(!defender||!follower)return;
      if(!follower.alive){result(false,'Your follower fell before the crossing.');return;}
      const now=state.time, pos=player.position;
      if(state.pulled){defender.position.x=pocket.x-.6;defender.position.z=pocket.z+1.5;}
      const target=eye(defender.position);
      const exposed=defender.alive&&!sim.sightBlocked(eye(pos),target);
      const angle=!defender.alive || exposed && aimed(player,target,20);
      const window=flat(pos,path[1])<5 && pos.z>-102.6;
      const onSite=pos.z<-102.5 && flat(pos,landing)<9;
      const protectedWindow=window&&state.hold&&angle;
      const garden=protectedWindow&&now>=4.2;
      const covered=(window||onSite)&&angle;
      if(onSite){state.crossed=true;if(state.route==='window')state.route='entry';}
      if(defender.alive&&state.swarmAt===null&&(
          state.variant===0 && onSite ||
          state.variant===1 && state.progress>.32 ||
          state.variant===2 && state.progress>.89
      )){
        state.swarmAt=now;state.cue=state.variant===2?'Swarm on the plant pocket. Hold the trade.':'Swarm on the landing. Give it space.';
      }
      const active=state.swarmAt!==null && now-state.swarmAt<1.65;
      const hazard=state.variant===2?path[4]:landing;
      if(active&&flat(pos,hazard)<2.5)state.exposure+=dt;
      if(onSite&&angle&&(now<state.blindUntil||now<state.displacedUntil||!exposed))state.established+=dt;
      if(onSite&&exposed&&now>=state.blindUntil&&now>=state.displacedUntil&&(state.established<.2||!angle))state.exposure+=dt;
      if(state.exposure>.77){result(false,'Hush was caught exposed. Clear the pocket, move out of the swarm or hold Window.');return;}
      if(garden || state.crossed || state.pulled||!defender.alive){
        const threatened=active&&flat(follower.position,hazard)<3.5;
        if(!threatened)state.progress=Math.min(1,state.progress+dt/3.8);
        else if(!covered)state.risk+=dt;
        if(!covered && state.progress>.25)state.risk+=dt;
        if(covered && state.progress>.55)state.coverTime+=dt;
        if(state.risk>.95){result(false,'The follower crossed without a trade angle. Keep the pocket in view.');return;}
        const fraction=state.progress*(path.length-1), i=Math.min(Math.floor(fraction),path.length-2), t=fraction-i;
        const a=path[i],b=path[i+1];
        follower.position={x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z:mix(a.z,b.z,t)};
        // Garden pressure lets a held window cover the same site crossing as an entry.
        if(state.progress===1)result(covered&&state.coverTime>.65,
          covered&&state.coverTime>.65?'Follower crossed B with trade cover.':'Follower reached B without reliable trade cover.');
      }
      if(!state.result && now>22)result(false,'The team ran out of time. Call Long or create a covered entry.');
    },
    snapshot(){
      return {cue:state.cue,progress:Math.round(state.progress*100),garden:state.hold&&state.time>=4.2,
        flash:!state.spent.flash,pull:!state.spent.pull,flow:!state.spent.flow,
        hazard:state.swarmAt!==null&&state.time-state.swarmAt<1.65,
        blinded:state.time<state.blindUntil,hazardPosition:state.swarmAt===null?null:(state.variant===2?path[4]:landing),
        result:state.result,reveal:state.result?reveals[state.variant]:null};
    }
  };
}
