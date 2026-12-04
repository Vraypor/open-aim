export function abilityDemos(clips){
  const details=document.createElement('details');
  const summary=document.createElement('summary');
  summary.textContent='Official ability demos';
  const choices=document.createElement('div');
  const video=document.createElement('video');
  video.controls=true;video.preload='none';video.hidden=true;
  const status=document.createElement('p');
  video.onerror=()=>{status.textContent='The Riot video could not load. Check your internet connection.';};
  details.append(summary,choices,video,status);
  function stop(){
    video.pause();video.removeAttribute('src');video.load();video.hidden=true;status.textContent='';
  }
  details.ontoggle=()=>{if(!details.open)stop();};
  let current;
  return {element:details,stop,update(agent){
    if(agent===current)return;
    current=agent;stop();choices.replaceChildren();
    for(const clip of clips[agent]||[]){
      const b=document.createElement('button');
      b.type='button';b.textContent=clip.ability;
      b.onclick=()=>{
        status.textContent='';video.hidden=false;video.setAttribute('aria-label',agent+' '+clip.ability);
        video.src=clip.url;video.play().catch(()=>{});
      };
      choices.append(b);
    }
  }};
}
