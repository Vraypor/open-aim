import {shotDiagram} from './shot-diagram.mjs';
const names = {
  'entry-placement':'Crosshair missed the visible head on entry',
  'multiple-sightlines':'Two or more bot head sightlines were open',
  'aim-off-head':'Pre-spread aim missed the visible head',
  'spread-miss':'Spread moved an on-head shot off the head',
  'head-hit':'Head hit', 'no-visible-target':'No visible target attributed',
  'head-ray-obstructed':'Head ray with another impact', 'multi-pellet':'Multi-pellet shot'
};
const fmt = (value, digits=2) => Number.isFinite(value) ? value.toFixed(digits) : '—';
const ids = list => list?.length ? list.map(v=>'#'+v).join(', ') : 'none';
const coordinate = v => v ? [v.x,v.y,v.z].map(x=>fmt(x,3)).join(', ') : '—';
const readPreference=(key,fallback)=>{ try{return localStorage.getItem(key)||fallback;}catch{return fallback;} };
const savePreference=(key,value)=>{ try{localStorage.setItem(key,value);}catch{} };

export function grade(entry,profile,strict) {
  const mode=profile==='auto'?entry.mode:profile;
  const holding=mode==='holding';
  const onHead=holding?entry.shotOnHead:entry.onHead;
  const widths=holding?entry.shotErrorWidths:entry.errorWidths;
  return {mode, tick:holding?entry.firstShotTick:entry.tick, onHead,
    widths,deg:holding?entry.shotErrorDeg:entry.errorDeg,
    pass:typeof onHead==='boolean'?onHead && (!strict || widths<=.25):null};
}

export function firstFinding(report,profile,strict) {
  const options=[];
  for (const exposure of report.exposures) if (exposure.count>1) {
    options.push({kind:'overlap',tick:exposure.tick,text:names['multiple-sightlines']+' ('+ids(exposure.actorIds)+')'}); break;
  }
  for (const entry of report.entries) {
    const score=grade(entry,profile,strict);
    if (score.pass===false) options.push({tick:score.tick,text:(score.onHead?'Outside the strict centre zone':
      score.mode==='holding'?names['aim-off-head']:names['entry-placement'])+' · #'+entry.actorId});
  }
  for (const shot of report.shots) if (['aim-off-head','spread-miss'].includes(shot.classification)) {
    options.push({tick:shot.tick,text:names[shot.classification]+' · #'+shot.actorId}); break;
  }
  return options.sort((a,b)=>a.tick-b.tick)[0]??null;
}

function element(tag,text) {
  const node=document.createElement(tag);
  if (text!==undefined) node.textContent=text;
  return node;
}
function field(label,options,selected,onChange) {
  const wrapper=element('label',label+' '), select=element('select');
  for (const [value,title] of options) {
    const option=element('option',title);option.value=value;select.append(option);
  }
  select.value=selected; select.onchange=()=>onChange(select.value);
  wrapper.append(select); return wrapper;
}

export function buildPrecisionPanel(data,seek) {
  const report=data.precision, panel=element('details'); panel.className='al-precision-review';
  panel.append(element('summary','Precision review'));
  const body=element('div');body.className='al-precision-body';panel.append(body);
  let mode=readPreference('aim.precision.mode','auto'), strict=readPreference('aim.precision.strict','0')==='1';
  let tab='Entries', index=0;
  const time=tick=>fmt((tick-data.firstTick)*report.tickSeconds,2)+' s';
  function draw() {
    const nodes=[], controls=element('div');controls.className='al-precision-controls';
    controls.append(field('Scoring',[['auto','By movement'],['clearing','Clearing'],['holding','Holding']],mode,
      value=>{mode=value;savePreference('aim.precision.mode',mode);draw();}),
      field('Profile',[['0','Visible head'],['1','Strict centre']],strict?'1':'0',
      value=>{strict=value==='1';savePreference('aim.precision.strict',value);draw();}));
    nodes.push(controls);
    nodes.push(element('p','Clearing uses the first gun-ready visible head sample. Holding uses the first attributed shot. By movement treats the 200 ms after movement as clearing.'+(strict?' Strict centre requires a visible intersection within 0.25 head widths.':'')));
    const finding=firstFinding(report,mode,strict), first=element('div');first.className='al-precision-finding';
    first.append(element('strong',finding?.kind==='overlap'?'First sightline overlap':'First recorded error'),element('span',finding?time(finding.tick)+' · '+finding.text:'No measured error'));
    if (finding && seek) {const replay=element('button','Show on map'); replay.type='button';
      replay.onclick=()=>seek(finding.tick);first.append(replay);}
    nodes.push(first);
    const bands=element('div');bands.className='al-precision-bands';
    for (const [key,title] of [['close','<15 m'],['medium','15–<30 m'],['long','30 m+']]) {
      const values=report.entries.filter(e=>e.rangeBand===key).map(e=>grade(e,mode,strict)).filter(g=>g.pass!==null);
      const item=element('span'); item.append(element('small',title),element('b',values.length?values.filter(v=>v.pass).length+' / '+values.length:'—'));
      bands.append(item);
    }
    nodes.push(bands);
    const rows={Entries:report.entries,Shots:report.shots,Sightlines:report.exposures}[tab], toolbar=element('div');
    toolbar.className='al-precision-controls';
    toolbar.append(field('Inspect',['Entries','Shots','Sightlines'].map(v=>[v,v]),tab,v=>{tab=v;index=0;draw();}));
    index=Math.min(index,Math.max(0,rows.length-1));
    if(rows.length){
      const prev=element('button','Previous'),next=element('button','Next');prev.type=next.type='button';
      prev.disabled=index===0;next.disabled=index+1>=rows.length;
      prev.onclick=()=>{index--;draw();};next.onclick=()=>{index++;draw();};
      toolbar.append(prev,element('span',(index+1)+' / '+rows.length),next);
    }
    nodes.push(toolbar);
    if (!rows.length) nodes.push(element('p','No '+tab.toLowerCase()+' recorded.'));
    else {
      const row=rows[index], lines=[];
      lines.push(['Time',time(row.tick)+' · tick '+row.tick]);
      if (tab==='Entries') {
        const g=grade(row,mode,strict);
        lines.push(['Target','#'+row.actorId+' · '+fmt(row.rangeM,1)+' m'],['Measurement',g.mode+' · '+row.weapon],
          ['Entry error',fmt(row.errorDeg)+'° · '+fmt(row.errorWidths)+' head widths'],
          ['Entry crosshair',row.onHead?'On visible head':'Off visible head'],
          ['Entry offset',fmt(row.horizontalWidths)+' widths right / '+fmt(row.verticalWidths)+' widths high'],['Grade',g.pass===null?'Awaiting attributable shot':g.pass?'Pass':'Miss']);
        if (g.mode==='holding') lines.push(['First shot',g.tick==null?'—':time(g.tick)+' · '+fmt(g.deg)+'° · '+fmt(g.widths)+' widths']);
      } else if (tab==='Shots') {
        if (row.frame) {
          const preview=element('canvas');preview.width=row.frame.width;preview.height=row.frame.height;
          preview.style.cssText='width:100%;max-width:500px;height:auto';
          preview.setAttribute('aria-label','First rendered game view after the shot');
          preview.getContext('2d').putImageData(row.frame,0,0);
          nodes.push(preview,element('small','First completed game render after this shot'));
        }
        nodes.push(shotDiagram(row));
        lines.push(['Outcome',names[row.classification]??row.classification],['Target',row.actorId==null?'—':'#'+row.actorId+' · '+row.targetBasis],
          ['Bullet impact',row.hitActorId==null?'No actor':'#'+row.hitActorId+' · '+row.hitPart],['Pre-spread error',fmt(row.errorDeg)+'° · '+fmt(row.errorWidths)+' head widths'],
          ['Spread budget','Movement '+fmt(row.movementDeg)+'° · firing '+fmt(row.firingDeg)+'° · total '+fmt(row.spreadDeg)+'°'],
          ['Since previous same-weapon shot',row.sincePriorShotMs == null ? '—' : fmt(row.sincePriorShotMs,0)+' ms'],['Realized deflection',fmt(row.deflectionDeg)+'° · '+row.pelletCount+' pellet(s)'],
          ['Pre-spread direction',coordinate(row.aimDirection)],['Bullet direction',coordinate(row.direction)]);
      } else if (row.shootingId!=null) {
        lines.push(['Bot fired','#'+row.shootingId],['Damage',String(row.damage)]);
      } else {
        lines.push(['Open head sightlines',ids(row.actorIds)],['Bots tracking this tick',ids(row.noticedIds)],
          ['Player position',coordinate(row.from)]);
      }
      const dl=element('dl');
      for(const [term,value] of lines) dl.append(element('dt',term),element('dd',value));
      nodes.push(dl);
      if (tab==='Entries' && data.practice?.checkpoints?.some(c=>c.actorId===row.actorId && c.tick===row.tick)) {
        const retry=element('button','Practice this entry');retry.type='button';
        retry.onclick=async()=>{const {openPractice}=await import('/local/practice-panel.mjs');openPractice({actorId:row.actorId,tick:row.tick});};
        nodes.push(retry);
      }
      if (seek) {const replay=element('button','Show sample on map');replay.type='button';replay.onclick=()=>seek(row.tick);nodes.push(replay);}
    }
    if (report.truncated) nodes.push(element('p','Recording limit reached. Later samples may be absent.'));
    body.replaceChildren(...nodes);
  }
  draw();return panel;
}

let observer=null, dismissTimer=null, panel=null;
export function presentPrecision(data,seek) {
  if (typeof document==='undefined') return;
  observer?.disconnect();clearTimeout(dismissTimer);panel?.remove();panel=null;
  if (!data?.precision) return;
  const place=()=>{
    const host=document.querySelector('.al-result-modal');
    if (!host) return false;
    if (!panel){
      if (!document.querySelector('#al-precision-style')) {
        const style=element('style');style.id='al-precision-style';
        style.textContent='.al-precision-review{font:inherit;color:inherit;border-block:1px solid #ffffff28;padding:8px 0;min-width:0}.al-precision-review summary{cursor:pointer;font-weight:700}.al-precision-body{max-height:40vh;overflow:auto;padding:10px 6px 2px 0;font-size:12px}.al-precision-body button,.al-precision-body select{color:inherit;background:#20232a;border:1px solid #ffffff40;padding:3px 7px;font:inherit;cursor:pointer}.al-precision-body button:disabled{opacity:.45}.al-precision-controls,.al-precision-finding,.al-precision-bands{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.al-precision-body p{margin:7px 0;color:#bbc0c8}.al-precision-finding{padding:8px 0}.al-precision-bands{margin:5px 0 10px;gap:24px}.al-precision-bands span{display:grid}.al-precision-body dl{display:grid;grid-template-columns:auto 1fr;gap:3px 12px}.al-precision-body dd{margin:0;overflow-wrap:anywhere}.al-precision-body dt{color:#bbc0c8}';
        document.head.append(style);
      }
      panel=buildPrecisionPanel(data,seek);
    }
    if (!host.contains(panel)) (host.querySelector('.al-result-head')??host.firstElementChild)?.after(panel);
    return host.contains(panel);
  };
  if (place()) return;
  observer=new MutationObserver(()=>{if(place())observer.disconnect();});
  observer.observe(document.body,{childList:true,subtree:true});
  dismissTimer=setTimeout(()=>observer?.disconnect(),20000);
}
