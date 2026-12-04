import {drawDashRays} from './dash-screen-rays.mjs';
import { HOOKAH_CODE } from './hookah-round.mjs';

export function createHookahHud() {
  let castId=0;
  let root, cue, status, keys, lastResult, signature;
  function hide(){root?.remove();signature=null;}
  return {
    update(view) {
      if(!view){hide();return;}
      if(!root?.isConnected){
        const host=[...document.querySelectorAll('.al-hud')].find(e=>e.getClientRects().length);
        if(!host)return;
        root=document.createElement('aside');
        root.setAttribute('aria-label','Bind B Hookah checkpoint');
        Object.assign(root.style,{position:'absolute',left:'2.5%',top:'27%',maxWidth:'min(340px,35%)',
          padding:'11px 14px',background:'#10191de6',color:'#f3faf8',borderLeft:'3px solid #62d6bb',
          pointerEvents:'none',font:'500 14px/1.4 system-ui,sans-serif'});
        cue=document.createElement('strong');status=document.createElement('div');keys=document.createElement('small');
        keys.style.color='#b2d2c9';root.append(cue,status,keys);host.append(root);signature=null;
      }
      const result=view.result;
      if(!result)lastResult=null;
      else if(lastResult!==result.rep){
        lastResult=result.rep;
        window.dispatchEvent(new CustomEvent(view.vault?'aim-vault-result':'aim-hookah-result',{detail:view.vault?result:{...result,shareCode:HOOKAH_CODE}}));
      }
      if(view.vault){
        root.dataset.vaultAgent=view.agent;
        root.dataset.site=view.mapSite;
        root.dataset.slot=view.slot;
        root.dataset.sentinel=view.sentinel;
        if(view.castId && view.castId!==castId){
          const sound={Tailwind:'jett/dash',Updraft:'jett/updraft',Cloudburst:'jett/smoke-throw','High Gear / slide':'neon/sprint-1',Slide:'neon/slide-whoosh-1'}[view.effect];
          if(sound){const audio=new Audio('/aim-audio/'+sound+'.wav');audio.volume=.32;audio.play().catch(()=>{});}
          if(['Tailwind','Flow','Lightspeed','Slide'].includes(view.effect)){
            const layer=document.createElement('canvas');
            layer.width=800;layer.height=450;
            Object.assign(layer.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none'});
            root.parentElement.append(layer);
            const ctx=layer.getContext('2d'),start=performance.now();
            function paint(now){
              const age=(now-start)/1000;
              if(!ctx||age>=.45||!root.isConnected){layer.remove();return;}
              ctx.clearRect(0,0,800,450);drawDashRays(ctx,800,450,.5,age,'N');requestAnimationFrame(paint);
            }
            requestAnimationFrame(paint);
          }
          cue.animate([{opacity:.4},{opacity:1}],{duration:200});
        }
        castId=view.castId;
      }
      const sig=[view.distance,view.title,view.wire,view.shield,view.orb,view.screen,view.cue,view.progress,view.garden,view.flash,view.pull,view.flow,view.hazard,result?.rep].join('|');
      if(signature===sig)return;signature=sig;
      if(view.vault){
        root.setAttribute('aria-label','Entry checkpoint');
        cue.textContent=result?(result.success?'100 / 100 · Entry secured':'0 / 100 · Retry the entry'):view.title;
        status.textContent=result?result.reason:view.instruction+' '+view.cue;
        keys.textContent=result?'Q Retry same setup · X Finish':[
          'Modeled controls: '+view.controls,view.wire?'F Clear wire':view.hazard?'Swarm active':null,
          view.shield?'Shield ready':null,view.screen?'Screen active':null,view.orb?'Soul orb ready':null,
          'Landing '+view.distance+' m'
        ].filter(Boolean).join('  |  ');
        root.style.borderColor=result&&!result.success||view.hazard?'#ff8e7e':'#62d6bb';
        const bind=window.__vaultKeyLabel;
        if(bind){const labels={Q:'updraft',C:'cloudburst',E:'tailwind',X:'bladestorm'};const format=text=>text.replace(/\b[QCEX]\b/g,k=>bind(labels[k]));keys.textContent=format(keys.textContent);status.textContent=format(status.textContent);}
        return;
      }
      root.setAttribute('aria-label','Bind B Hookah checkpoint');
      cue.textContent=result?(result.success?'100 / 100 · Entry secured':'0 / 100 · Crossing failed'):
        'Hush · Bind B / Hookah';
      status.textContent=result?result.reason+' '+view.reveal:view.cue;
      const abilities=[view.flash&&'Q Flashbulb',view.pull&&'C Displacement',view.flow&&'E Flow'].filter(Boolean);
      keys.textContent=result?'Q Retry checkpoint · E Vary timing · X Finish':
        [abilities.join(' · '),'F Hold Window',view.garden?'Long has Garden':'',view.hazard?'Swarm active':'','Follower '+view.progress+'%'].filter(Boolean).join('  |  ');
      root.style.borderColor=result&&!result.success||view.hazard?'#ff8e7e':'#62d6bb';
    },
    hide,dispose:hide,
  };
}
