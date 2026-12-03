import { HOOKAH_CODE } from './hookah-round.mjs';

export function createHookahHud() {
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
      const sig=[view.distance,view.title,view.wire,view.shield,view.orb,view.screen,view.cue,view.progress,view.garden,view.flash,view.pull,view.flow,view.hazard,result?.rep].join('|');
      if(signature===sig)return;signature=sig;
      if(view.vault){
        root.setAttribute('aria-label','Entry checkpoint');
        cue.textContent=result?(result.success?'100 / 100 · Trade covered':'0 / 100 · Retry the entry'):view.title;
        status.textContent=result?result.reason:view.instruction+' '+view.cue;
        keys.textContent=result?'Q Retry same setup · X Finish':[
          'Modeled controls: '+view.controls,view.wire?'F Clear wire':view.hazard?'Swarm active':null,
          view.shield?'Shield ready':null,view.screen?'Screen active':null,view.orb?'Soul orb ready':null,
          'Landing '+view.distance+' m','Follower '+view.progress+'%'
        ].filter(Boolean).join('  |  ');
        root.style.borderColor=result&&!result.success||view.hazard?'#ff8e7e':'#62d6bb';
        return;
      }
      root.setAttribute('aria-label','Bind B Hookah checkpoint');
      cue.textContent=result?(result.success?'100 / 100 · Trade covered':'0 / 100 · Crossing failed'):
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
