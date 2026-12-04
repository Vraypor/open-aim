import {createVaultCastPresentation} from './vault-cast-presentation.mjs';
import { HOOKAH_CODE } from './hookah-round.mjs';

export function createHookahHud(audio) {
  const fx=createVaultCastPresentation(audio);
  let castId=0, scope, spent;
  let root, cue, status, keys, lastResult, signature;
  function hide(){root?.remove();signature=null;fx.clear();}
  return {
    update(view) {
      if(!view){hide();scope=null;castId=0;lastResult=null;spent=null;return;}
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
        const round=[view.title,view.slot,view.sentinel,view.rep].join('|');
        if(scope!==round||(view.castId||0)<castId){castId=0;scope=round;fx.clear();}
        fx.warm(view.agent);
        fx.selfFlash(root.parentElement,view.selfFlashed);
        fx.overdrive(view.overdrive);
        const show=event=>{
          if(event.id<=castId)return;
          castId=event.id;
          if(event.phase!=='native' && !event.nativeEffect && view.agent!=='Jett' && !['High Gear / slide','Slide'].includes(event.effect)){
            fx.show(root.parentElement,view.agent,event.effect,event.phase??event.effectPhase);
          }
        };
        if(view.casts?.length)for(const event of view.casts)show(event);
        else if(view.castId)show({id:view.castId,effect:view.effect,phase:view.effectPhase,nativeEffect:view.nativeEffect});
      }else{
        const current=[view.flash,view.pull,view.flow];
        if(spent)for(let i=0;i<3;i++)if(spent[i]&&!current[i])fx.show(root.parentElement,'Hush',['Flashbulb','Displacement','Flow'][i]);
        spent=current;
      }
      fx.checkAudio();
      const sig=[view.distance,view.title,view.wire,view.shield,view.orb,view.screen,view.cue,view.progress,view.garden,view.flash,view.pull,view.flow,view.hazard,view.overdrive?.charge,view.overdrive?.fuel,result?.rep].join('|');
      if(signature===sig)return;signature=sig;
      if(view.vault){
        root.setAttribute('aria-label','Entry checkpoint');
        cue.textContent=result?(result.success?'100 / 100 · Entry secured':'0 / 100 · Retry the entry'):view.title;
        status.textContent=result?result.reason:view.instruction+' '+view.cue;
        keys.textContent=result?'Q Retry same setup · X Finish':[
          'Modeled controls: '+view.controls,view.wire?'F Clear wire':view.hazard?'Swarm active':null,
          view.shield?'Shield ready':null,view.screen?'Screen active':null,view.orb?'Soul orb ready':null,
          view.overdrive?.active?'Overdrive '+view.overdrive.charge+'/40 · '+view.overdrive.fuel+'%':null,
          'Landing '+view.distance+' m'
        ].filter(Boolean).join('  |  ');
        root.style.borderColor=result&&!result.success||view.hazard?'#ff8e7e':'#62d6bb';
        const bind=window.__vaultKeyLabel;
        if(bind){const labels={Q:'updraft',C:'cloudburst',E:'tailwind',X:'bladestorm'};const format=text=>text.replace(/\b[QCEX]\b/g,k=>bind(labels[k],view.agent));keys.textContent=format(keys.textContent);status.textContent=format(status.textContent);}
        return;
      }
      root.setAttribute('aria-label','Bind B Hookah checkpoint');
      cue.textContent=result?(result.success?'100 / 100 · Entry secured':'0 / 100 · Crossing failed'):
        'Hush · Bind B / Hookah';
      status.textContent=result?result.reason+' '+view.reveal:view.cue;
      const abilities=[view.flash&&'Q Flashbulb',view.flow&&'C Flow',view.pull&&'E Displacement'].filter(Boolean);
      keys.textContent=result?'Q Retry checkpoint · E Vary timing · X Finish':
        [abilities.join(' · '),'F Hold Window',view.garden?'Long has Garden':'',view.hazard?'Swarm active':'','Follower '+view.progress+'%'].filter(Boolean).join('  |  ');
      root.style.borderColor=result&&!result.success||view.hazard?'#ff8e7e':'#62d6bb';
    },
    hide,dispose:hide,
  };
}
