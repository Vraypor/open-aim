// Per-cast motion and sound envelopes. Sounds use the game's master bus so trainer
// volume, muting and recordings apply to the recreated abilities as well.
import {paintCast,warmArt} from './vault-cast-art.mjs';

const casts={
  Flashbulb:['bulb',550,540,1240,'sine'], Displacement:['pull',570,510,85,'triangle'],
  Flow:['rush',470,140,620,'sine'], Suspension:['suspend',840,165,775,'triangle'],
  Undercut:['slash',460,540,89,'sawtooth'],Contingency:['panel',720,127,272,'triangle'],
  'Double Tap':['shield',560,290,690,'sine'],'Kill Contract':['contract',840,368,69,'sawtooth'],
  Overdrive:['charge',570,300,1050,'triangle'],
  'Relay Bolt':['bolt',620,1170,240,'square'],'Fast Lane':['lane',760,140,920,'sawtooth'],
  'Hot Hands':['flame',710,290,55,'sawtooth'],Blaze:['firewall',830,115,312,'sawtooth'],
  Curveball:['curve',610,320,1150,'triangle','phx-pre.pvldPD3r.ogg','phx-post.D1ldfGxT.ogg'],
  'Run It Back':['anchor',720,178,580,'triangle'],'Run It Back return':['return',580,585,159,'triangle'],
  'Blast Pack':['satchel',460,940,460,'square'],'Blast Pack detonate':['detonate',520,170,38,'sawtooth'],
  'Boom Bot':['bot',930,66,350,'square'],'Paint Shells':['shells',700,585,118,'triangle'],
  Showstopper:['rocket',800,112,39,'sawtooth'],
  Devour:['drain',800,184,415,'sine'],Leer:['eye',760,240,490,'sine','rey-pre.B0Dm6k8u.ogg','rey-eye.BVuQbuR5.ogg'],
  Dismiss:['dismiss',650,469,91,'sine'],Empress:['empress',890,141,315,'sawtooth'],
  Lightspeed:['prism',450,385,1015,'sine'],Saturate:['shard',610,1195,440,'triangle'],
  'Refract / recall':['beacon',540,490,825,'sine'],'Refract recall':['recall',450,860,325,'sine'],
  'Convergent Paths':['paths',860,196,988,'triangle'],
  Blindside:['blindside',650,372,938,'sine','yru-pre.BECko5qA.ogg','yru-post.Bgf_dYrt.ogg'],
  Fakeout:['clone',880,194,83,'triangle'],'Gatecrash / teleport':['tether',680,219,460,'sine'],
  'Gatecrash arrival':['arrival',530,685,84,'sawtooth'],'Dimensional Drift':['drift',810,146,470,'triangle'],
  'Dimensional Drift exit':['exit',540,470,142,'triangle']
};
const borrowed={Reyna:['Leer'],Phoenix:['Curveball'],Yoru:['Blindside']};
const buffers=new WeakMap();
const neonSample=key=>'/aim-audio/neon/x-'+key+'.wav';
const overdriveClips=['cast-1','off','loop','fire-1','head-1','hit-1'].map(neonSample);
function sample(context,name){
  let cache=buffers.get(context);
  if(!cache){cache=new Map();buffers.set(context,cache);}
  if(!cache.has(name)){
    cache.set(name,fetch(name.startsWith('/')?name:'/media/'+name).then(r=>{
      if(!r.ok)throw Error(name);
      return r.arrayBuffer();
    }).then(data=>context.decodeAudioData(data)).catch(()=>{cache.delete(name);return null;}));
  }
  return cache.get(name);
}
export function createVaultCastPresentation(audio={}){
  const live=[],voices=new Set();
  let layer,ctx,frame=0,readyAgent,flash,reduceAnim,arcLoop,lastShot=-Infinity,lastHit=-Infinity;
  const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const enabled=()=>{
    const settings=audio?.settings?.();return settings?.enabled!==false&&settings?.volume>0;
  };
  function play(output,source,at,duration,level){
    const {context,master}=output,gain=context.createGain();
    gain.gain.setValueAtTime(.0001,at);
    gain.gain.exponentialRampToValueAtTime(level,at+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
    source.connect(gain);gain.connect(master);
    const finish=()=>{voices.delete(source);gain.disconnect();source.disconnect();};
    source.onended=finish;voices.add(source);
    if(voices.size>18){const oldest=voices.values().next().value;voices.delete(oldest);oldest.stop();}
    source.start(at);source.stop(at+duration);
  }
  function sound(profile,phase){
    if(!enabled())return;
    const output=audio.ensure?.();if(!output)return;
    const {context}=output,at=context.currentTime;
    const [,ms,start,end,wave,first,second]=profile;
    // Predecoded clips are preferred. Synthesis covers cache misses on a first cast.
    if(first){
      const clips=readySamples.get(context);
      if(clips?.has(first)){
        for(const [index,name] of [first,second].entries()){
          const buffer=clips.get(name);if(!buffer)continue;
          const node=context.createBufferSource();node.buffer=buffer;
          play(output,node,at+index*ms*.00067,Math.max(.04,Math.min(2.8,buffer.duration)),.48);
        }
        return;
      }
    }
    const preparing=phase==='equip'||phase==='prepare',impact=phase==='impact';
    const duration=ms/1000*(preparing?.26:.7),base=preparing?start*.75:start;
    for(const [part,ratio] of [1,impact?.5:1.51].entries()){
      const node=context.createOscillator(),offset=part*.032;
      node.type=part?'sine':wave;
      node.frequency.setValueAtTime(base*ratio,at+offset);
      node.frequency.exponentialRampToValueAtTime((preparing?base*1.2:end)*ratio,at+offset+duration);
      play(output,node,at+offset,duration,part?.045:(wave==='square'||wave==='sawtooth'?.068:.14));
    }
  }
  const readySamples=new WeakMap();
  function overdriveSound(key,level,loop=false){
    if(!enabled())return;
    const output=audio.ensure?.();if(!output)return;
    const {context,master}=output;
    const buffer=readySamples.get(context)?.get(neonSample(key));if(!buffer)return;
    const source=context.createBufferSource();source.buffer=buffer;
    if(!loop){play(output,source,context.currentTime,Math.max(.05,Math.min(buffer.duration,key==='fire-1'?.29:2.4)),level);return true;}
    const gain=context.createGain();gain.gain.value=level;
    source.loop=true;source.connect(gain);gain.connect(master);source.start();arcLoop=()=>{
      source.stop();source.disconnect();gain.disconnect();arcLoop=null;
    };
  }
  function overdrive(state){
    if(!state?.active||!enabled()||document.hidden){arcLoop?.();lastShot=lastHit=-Infinity;return;}
    if(!arcLoop)overdriveSound('loop',.11,true);
    const now=performance.now();
    if(state.firing&&now-lastShot>=190){overdriveSound('fire-1',.29);lastShot=now;}
    if(state.firing&&state.hit&&now-lastHit>=250){overdriveSound(state.hit==='head'?'head-1':'hit-1',.25);lastHit=now;}
  }
  function warm(agent){
    const canPlay=enabled(),key=agent+canPlay;if(key===readyAgent)return;
    readyAgent=key;warmArt(agent);
    if(!canPlay||(!borrowed[agent]&&agent!=='Neon'))return;
    const context=audio.ensure?.()?.context;if(!context)return;
    let clips=readySamples.get(context);if(!clips){clips=new Map();readySamples.set(context,clips);}
    const names=agent==='Neon'?overdriveClips:borrowed[agent].flatMap(key=>casts[key].slice(5));
    for(const name of names){
      sample(context,name).then(b=>{if(b)clips.set(name,b);});
    }
  }
  function draw(now){
    frame=0;
    if(!layer?.isConnected){clear();return;}
    ctx.clearRect(0,0,800,450);
    for(let i=live.length-1;i>=0;i--){
      const u=(now-live[i].at)/live[i].ms;
      if(u>=1)live.splice(i,1);else paintCast(ctx,live[i],Math.max(0,u));
    }
    if(live.length)frame=requestAnimationFrame(draw);
    else{layer.remove();layer=null;}
  }
  function show(host,agent,effect,phase){
    const profile=casts[effect];if(!profile||document.hidden)return;
    if(effect!=='Overdrive'||!overdriveSound(phase==='end'?'off':'cast-1',.45))sound(profile,phase);
    if(!layer){
      layer=document.createElement('canvas');layer.width=800;layer.height=450;
      layer.setAttribute('aria-hidden','true');
      Object.assign(layer.style,{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none'});
      host.append(layer);ctx=layer.getContext('2d');if(!ctx){layer.remove();layer=null;return;}
    }
    let [shape,ms]=profile;
    if(phase==='prepare'||phase==='equip'){shape='charge';ms=300;}
    if(phase==='anchor')shape='beacon';
    if(phase==='redirect')shape='shard';
    if(phase==='impact'&&effect==='Flashbulb')shape='detonate';
    reduceAnim?.cancel();reduceAnim=null;
    if(motion?.matches){
      // A short, static cue keeps the cast readable without animated streaks.
      ctx.clearRect(0,0,800,450);paintCast(ctx,{agent,shape:shape==='rush'||shape==='prism'?'charge':shape},.55);
      live.length=0;ms=170;
      reduceAnim=layer.animate([{opacity:.75},{opacity:0}],{duration:ms});reduceAnim.onfinish=()=>{if(!live.length){layer?.remove();layer=null;}};
      return;
    }
    live.push({agent,shape,ms,at:performance.now()});if(live.length>5)live.shift();
    if(!frame)frame=requestAnimationFrame(draw);
  }
  function selfFlash(host,active){
    if(!active){flash?.remove();flash=null;return;}
    if(flash?.isConnected)return;
    flash=document.createElement('div');flash.setAttribute('aria-hidden','true');
    let look={};
    try{look=JSON.parse(localStorage.getItem('al-display-settings-v1'))||{};}catch{}
    // Match the trainer's full, soft, and flat flash luminance range.
    const luma=look.flashLook==='flat'?.08:look.flashLook==='soft'
      ?Math.min(.65,Math.max(.1,Number(look.flashSoftLuma)||.4)):.65;
    const level=Math.round(255*(1.055*Math.pow(motion?.matches?Math.min(.25,luma):luma,1/2.4)-.055));
    Object.assign(flash.style,{position:'absolute',inset:0,pointerEvents:'none',
      background:'rgb('+level+' '+level+' '+level+' / 94%)'});
    host.append(flash);
  }
  function silence(){
    for(const v of voices){try{v.stop();}catch{}}
    voices.clear();
  }
  function clear(){
    if(frame)cancelAnimationFrame(frame);
    frame=0;reduceAnim?.cancel();reduceAnim=null;arcLoop?.();lastShot=lastHit=-Infinity;live.length=0;layer?.remove();layer=null;flash?.remove();flash=null;silence();
  }
  return {warm,show,selfFlash,overdrive,clear,checkAudio(){if(voices.size&&!enabled())silence();}};
}
