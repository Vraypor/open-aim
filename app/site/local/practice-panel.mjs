import {ACTIVE_SETUP, encodeSetup, makeVariation} from './practice-runtime.mjs';
import {REASONS, listAngles, recordRound, bookmark, recordHookah, recordVaultEntry, reasonsFor, routines, saveRoutines, advanceRoutine, percentileTime} from './practice-store.mjs';

let latest, panel, selected, tab='queue', draft=[], draftName='', auto=true, catalog, saving=Promise.resolve(), busy=false;
let hushRound=[], vaultRound=[];
if(typeof window!=='undefined' && !globalThis.__aimWorkerThread) {
  window.addEventListener('aim-vault-result',event=>{
    const rep=event.detail;
    if (!rep || !/^[a-f0-9]{16}$/.test(rep.shareCode) || !['first','fixed','varied'].includes(rep.attempt) || !Number.isFinite(rep.seconds)) return;
    if (rep.rep===1) vaultRound=[];
    saving=saving.catch(()=>{}).then(async()=>{
      const angleKey=await recordVaultEntry(rep);
      vaultRound.push({authored:true,angleKey,rep});
    });
    saving.catch(e=>message(e.message));
  });
  window.addEventListener('aim-hookah-result',event=>{
    const rep=event.detail;
    if(!rep || !['first','fixed','varied'].includes(rep.attempt) || !Number.isFinite(rep.seconds)) return;
    if(rep.rep===1) hushRound=[];
    saving=saving.catch(()=>{}).then(async()=>{
      const angleKey=await recordHookah(rep);
      hushRound.push({authored:true,angleKey,rep});
    });
    saving.catch(e=>message(e.message));
  });
}
function el(tag,text,cls) {
  const node=document.createElement(tag);
  if(text!=null) node.textContent=text;
  if(cls) node.className=cls;
  return node;
}
function message(text) {
  const box=panel?.querySelector('[role=status]');
  if(box) box.textContent=text;
  else if(text) console.warn('Encounter practice:',text);
}
function button(label,action) {
  const b=el('button',label); b.type='button';
  b.onclick=async()=>{
    if(busy) return;
    busy=true; b.disabled=true;
    try { await action(); } catch(error) { message(error.message); }
    finally { b.disabled=false; busy=false; }
  };
  return b;
}
function select(values,value,onchange,label) {
  const node=el('select'); node.setAttribute('aria-label',label);
  for(const [v,text] of values) { const option=el('option',text);option.value=v;node.append(option); }
  if(value!=null) node.value=value;
  node.onchange=()=>onchange(node.value);
  return node;
}
function line(...children) {const row=el('div',null,'ep-row');row.append(...children);return row;}
function describe(cp) {
  if(cp.authored && cp.rep.sentinel) return cp.rep.sentinel==='None'?'Open site':cp.rep.sentinel+' setup';
  if(cp.authored) return cp.rep.route+' · '+cp.rep.variant;
  const [,,x,z,direction]=JSON.parse(cp.angleKey);
  const range=Number.isFinite(cp.entry.rangeM)?Math.round(cp.entry.rangeM)+' m · ':'';
  return range+'target ('+x+', '+z+') · approach '+['E','SE','S','SW','W','NW','N','NE'][direction];
}
async function catalogItems() {
  if(!catalog) {
    const res=await fetch('/prod-api/api/v1/public/val/aimlab/workshop');
    const json=await res.json();
    catalog=(json.data??[]).filter(i=>/^[a-f0-9]{16}$/i.test(i.shareCode) && !(/^(practice-|routine-)/.test(i.sceneKey)));
  }
  return catalog;
}
async function activateVault(code) {
  const response=await fetch('/api/local/vault-code?'+new URLSearchParams({code}));
  if(!response.ok) throw Error('This vault route is unavailable.');
  window.__aimChooseVaultEntry(await response.json());
}
function navigate(code) {
  sessionStorage.setItem('review-play',code);
  location.assign('/aim');
}
async function launch(angle,mode,token=null,seconds=12) {
  if(!window.__aimDesktop?.preparePractice) throw Error('Open the desktop app to launch a saved checkpoint.');
  const state=angle.cp.state;
  const variation=mode==='varied'?makeVariation(angle.cp):null;
  const {sceneId,code}=await window.__aimDesktop.preparePractice(angle.scene,mode,angle.angleKey);
  localStorage.setItem(ACTIVE_SETUP,encodeSetup({sceneId,state,angleKey:angle.angleKey,actorId:angle.cp.actorId,seconds,mode,variation,routineToken:token}));
  navigate(code);
}
async function currentStep(value=routines()) {
  const a=value.active,r=value.items.find(x=>x.id===a?.id);
  const step=r?.steps[a.index];
  if(!step) throw Error('This routine has no remaining steps.');
  a.pending=crypto.randomUUID();
  if(step.code) {
    const response=await fetch('/prod-api/api/v1/public/val/aimlab/scenes/'+step.code);
    const data=(await response.json()).data;
    const doc=typeof data?.doc==='string'?JSON.parse(data.doc):data?.doc;
    if(!doc?.meta?.id) throw Error('This drill is unavailable. Skip it to continue.');
    if(doc.meta.vaultEntry) await activateVault(step.code);
    const configured=(step.weapon||step.rank) && await window.__aimDesktop.preparePractice(doc,'drill',step.code,{weapon:step.weapon,rank:step.rank});
    a.expectedScene=configured?.sceneId??doc.meta.id;
    saveRoutines(value);
    sessionStorage.setItem('entrylab.practice.drill-token',a.pending);
    navigate(configured?.code??step.code);
  } else {
    const angle=(await listAngles()).find(x=>x.angleKey===step.angleKey);
    if(!angle) throw Error('Checkpoint unavailable. Skip it to continue.');
    a.expectedScene=null;
    saveRoutines(value);
    await launch(angle,step.mode,a.pending,step.seconds);
  }
}
function resultButton(runId,remaining=40) {
  if(latest?.runId!==runId) return;
  const head=document.querySelector('.al-result-head-tools, .al-result-head');
  if(head) {
    if(!head.querySelector('.ep-result-open')) {
      const b=button('Practice',()=>openPractice({round:true}));b.className='ep-result-open';head.append(b);
    }
  } else if(remaining) setTimeout(()=>resultButton(runId,remaining-1),150);
}
export function reviewPractice(data) {
  const p=data.practice;
  if(!p) return;
  latest=p;
  latest.firstError=data.precision?.firstError;
  resultButton(p.runId);
  saving=saving.catch(()=>{}).then(async()=>{
    await recordRound(data);
    const value=routines(), active=value.active;
    let token=p.routineToken;
    if(!token && p.attempt==='first' && active?.expectedScene===p.sceneId) token=sessionStorage.getItem('entrylab.practice.drill-token');
    if(advanceRoutine(value,token)) {
      sessionStorage.removeItem('entrylab.practice.drill-token');
      saveRoutines(value);
      const r=value.items.find(x=>x.id===active.id);
      if(value.active && r?.auto) await currentStep(value);
    }
  });
  saving.catch(e=>message(e.message));
}
function details(angle,refresh) {
  const cp=angle.cp;
  const section=el('section',null,'ep-detail');
  section.append(el('h3',angle.name),el('p',describe(cp)));
  if(angle.first != null) section.append(el('p',angle.misses+' flagged / '+angle.first+' first entries · '+angle.fixed+' fixed · '+angle.varied+' varied retries · '+angle.clears+' cleared'));
  if(!cp.authored) section.append(el('p',[angle.scene.environment?.map,cp.entry.weapon??angle.scene.rules.weapon,cp.entry.mode,cp.entry.rangeBand,'setup '+(cp.revision??'legacy')].filter(Boolean).join(' · ')));
  if(angle.days) {
    const table=el('table');table.setAttribute('aria-label','Daily first-entry results');
    const head=el('tr');for(const label of ['Day','Entries',cp.authored?'Crossings cleared':'Strict passes','First-shot hits',cp.authored?'Median rep':'Median shot','Slow (p90)'])head.append(el('th',label));table.append(head);
    for(const [date,day] of Object.entries(angle.days).sort(([a],[b])=>b.localeCompare(a))) {
      const row=el('tr'),time=q=>{const t=percentileTime(day,q);return t==null?'—':t+' ms'};
      for(const text of [date,day.entries,day.passed+'/'+day.judged,day.shots?day.hits+'/'+day.shots+' ('+Math.round(100*day.hits/day.shots)+'%)':'—',time(.5),time(.9)]) row.append(el('td',text));
      table.append(row);
    }
    section.append(table);
  }
  if(cp.authored) {
    section.append(el('p',cp.rep.reason+' · '+cp.rep.seconds+' s · '+cp.rep.attempt),el('p',cp.rep.sentinel?'Use the drill HUD to retry this route or finish.':'Use Q after feedback to repeat the timing, E for the next variation, or X to finish.'));
    section.append(line(button(cp.rep.sentinel?'Play vault entry':'Play Hush',async()=>{if(cp.rep.sentinel) await activateVault(cp.rep.shareCode);navigate(cp.rep.shareCode)}),button(angle.bookmark?'Remove bookmark':'Bookmark reason',async()=>{await bookmark(angle.angleKey,angle.bookmark?'':cp.rep.reason);await refresh()})));
    return section;
  }
  const labels=reasonsFor(cp.entry);
  if(labels.length) section.append(el('p',labels.join(' · ')));
  section.append(el('p','Checkpoint at tick '+cp.state.tick+' before entry at '+cp.tick+'. Fixed restores the saved kernel state. Camera effects and input history restart. Varied delays the selected opponent’s appearance and movement by 0.19–0.75 s.'));
  const reason=select(REASONS.map(x=>[x,x]),angle.bookmark || REASONS[0],()=>{},'Bookmark reason');
  section.append(line(reason,button('Save bookmark',async()=>{await bookmark(angle.angleKey,reason.value,angle);await refresh();}),
    ...(angle.bookmark?[button('Remove bookmark',async()=>{await bookmark(angle.angleKey,'');await refresh();})]:[])));
  section.append(line(button('Retry fixed',()=>launch(angle,'fixed')),button('Retry varied',()=>launch(angle,'varied'))));
  return section;
}
function addDraft(step) {draft.push(step);tab='routines';return render();}
function routineUI(box,angles) {
  const value=routines(), active=value.active;
  const card=el('section');card.append(el('h3','Build a routine'));
  const name=el('input');name.placeholder='Routine name';name.setAttribute('aria-label','Routine name');name.maxLength=60;name.value=draftName;name.oninput=()=>{draftName=name.value};
  const ck=el('input');ck.type='checkbox';ck.checked=auto;ck.onchange=()=>{auto=ck.checked};
  const label=el('label');label.append(ck,document.createTextNode(' Auto-advance after each round'));card.append(line(name,label));
  const pick=select(angles.map((a,i)=>[String(i),a.name+' · '+describe(a.cp)]),null,()=>{},'Saved encounter');
  const mode=select([['fixed','Fixed'],['varied','Varied']],null,()=>{},'Retry mode');
  const reps=select([1,2,3,5,10].map(n=>[n,n+' rep'+(n===1?'':'s')]),null,()=>{},'Repetitions');
  const seconds=select([6,12,20,30].map(n=>[n,n+' s checkpoint']),12,()=>{},'Checkpoint time limit');
  card.append(line(el('span','New step'),reps,seconds));
  if(angles.length) card.append(line(pick,mode,button('Add encounter',()=>{const a=angles[Number(pick.value)];if(a.authored)return addDraft({code:a.cp.rep.shareCode,repetitions:Number(reps.value),name:a.name});return addDraft({angleKey:a.angleKey,mode:mode.value,repetitions:Number(reps.value),seconds:Number(seconds.value),name:a.name+' · '+describe(a.cp)})})));
  const drill=select([],null,()=>{},'Lobby drill');
  const preset=(choices,label)=>select([['','Inherit '+label],...choices.split(' ').map(id=>[id,id[0].toUpperCase()+id.slice(1)])],null,()=>{},label);
  const weapon=preset('vandal phantom guardian bulldog classic ghost sheriff operator marshal','weapon');
  const rank=preset('off iron bronze silver gold platinum diamond ascendant immortal radiant','rank');
  const add=button('Add drill',()=>{const item=catalog.find(i=>i.shareCode===drill.value);if(item){if(item.shareCode==='6aa70359381d7bab'&&(weapon.value||rank.value))throw Error('Hush uses authored equipment and timing. Choose Inherit for both settings.');return addDraft({code:item.shareCode,repetitions:Number(reps.value),weapon:weapon.value,rank:rank.value,name:item.name});}});
  add.disabled=true;
  catalogItems().then(items=>{for(const item of items){const o=el('option',item.name);o.value=item.shareCode;drill.append(o)}add.disabled=!items.length;}).catch(e=>message(e.message));
  card.append(line(drill,weapon,rank,add));
  const list=el('ol');
  draft.forEach((step,i)=>{const li=el('li');li.append(line(el('span',step.name+[step.weapon,step.rank].filter(Boolean).map(x=>' · '+x).join('')+' ×'+step.repetitions+(step.mode?' · '+step.mode+' · '+step.seconds+' s':'')),button('Remove',()=>{draft.splice(i,1);return render()})));list.append(li)});
  card.append(list,button('Save routine',()=>{if(!draftName.trim()||!draft.length)throw Error('Enter a name and add a step.');const v=routines();v.items.push({id:crypto.randomUUID(),name:draftName.trim(),auto,steps:draft});saveRoutines(v);draft=[];draftName='';return render();}));box.append(card);
  for(const r of value.items) {
    const section=el('section');section.append(el('h3',r.name),el('p',r.steps.map((s,i)=>(i+1)+'. '+s.name+[s.weapon,s.rank].filter(Boolean).map(x=>' · '+x).join('')+' ×'+(s.repetitions??1)+(s.mode?' ('+s.mode+', '+(s.seconds??12)+' s)':'')).join(' · ')));
    if(active?.id===r.id) {
      section.append(el('p','Step '+(active.index+1)+' of '+r.steps.length+' · rep '+((active.pass??0)+1)+' of '+(r.steps[active.index].repetitions??1)),line(button('Continue / repeat step',()=>currentStep()),button('Skip step',()=>{active.pass=(r.steps[active.index].repetitions??1)-1;active.pending='skip';advanceRoutine(value,'skip');saveRoutines(value);return value.active?currentStep(value):render()}),
        button('End routine',()=>{value.active=null;saveRoutines(value);return render()})));
      if(active.index>0) section.append(button('Repeat previous step',()=>{active.index--;active.pass=0;return currentStep(value)}));
    } else {
      section.append(line(button('Start routine',()=>{value.active={id:r.id,index:0,pending:null};saveRoutines(value);return currentStep(value)}),button('Delete routine',()=>{value.items=value.items.filter(x=>x.id!==r.id);saveRoutines(value);return render()})));
    }
    box.append(section);
  }
}
async function render() {
  const root=panel;
  if(!root) return;
  const angles=await listAngles();
  if(root!==panel) return;
  for(const b of root.querySelectorAll('nav button')) b.setAttribute('aria-current',String(b.dataset.tab===tab));
  const box=root.querySelector('article');box.replaceChildren();
  if(tab==='routines') {routineUI(box,angles);return;}
  let rows=angles;
  if(tab==='round') rows=(latest?.sceneId==='hush-bind-hookah'?hushRound:latest?.sceneId?.startsWith('vault-')?vaultRound:latest?.checkpoints??[]).map(cp=>({...angles.find(x=>x.angleKey===cp.angleKey),angleKey:cp.angleKey,cp,scene:latest.scene,name:latest.name}));
  if(tab==='saved') rows=angles.filter(x=>x.bookmark);
  if(tab==='queue') rows=angles.filter(x=>x.misses||x.retryMisses);
  if(!rows.length) {box.append(el('p',tab==='round'?(latest?.sceneId==='hush-bind-hookah'?'Hush uses its in-round checkpoint. Press Q at feedback to retry its timing, E for the next timing, or X to submit.':'No eligible entry checkpoints in this round.'):tab==='saved'?'Choose a last-round encounter or weak angle and save a bookmark.':'Flagged entries appear here after a completed drill.'));return;}
  if(tab==='round' && latest?.firstError) {
    const error=latest.firstError;
    const closest=rows.filter(x=>x.cp.actorId===error.actorId).sort((a,b)=>Math.abs(a.cp.tick-error.tick)-Math.abs(b.cp.tick-error.tick))[0];
    if(closest) box.append(button('First error · '+error.kind,()=>{selected={angleKey:closest.angleKey,tick:closest.cp.tick};return render()}));
  }
  const index=Math.max(0,rows.findIndex(x=>x.angleKey===selected?.angleKey && (tab!=='round'||(x.cp.tick??x.cp.rep?.rep)===selected?.tick)));
  const a=rows[index];
  box.append(select(rows.map((x,i)=>[String(i),x.name+' · '+describe(x.cp)+(tab==='round'?(x.authored?' · rep '+x.cp.rep.rep:' · tick '+x.cp.tick):'')+(x.bookmark?' · '+x.bookmark:'')]),String(index),v=>{const x=rows[Number(v)];selected={angleKey:x.angleKey,tick:x.cp.tick??x.cp.rep?.rep};render().catch(e=>message(e.message));},'Encounter'),details(a,render));
}
export async function openPractice(focus) {
  await saving.catch(()=>{});
  if(focus) {
    tab='round';const cp=latest?.checkpoints.find(x=>x.actorId===focus.actorId && x.tick===focus.tick);
    selected=cp && {angleKey:cp.angleKey,tick:cp.tick};
  }
  if(!panel) {
    if(!document.getElementById('ep-css')) {
      const css=el('link');css.id='ep-css';css.rel='stylesheet';css.href='/local/practice.css';document.head.append(css);
    }
    panel=el('dialog',null,'ep-dialog');panel.setAttribute('aria-label','Encounter practice');
    panel.append(line(el('h2','Practice'),button('Close',()=>panel.close())));
    const tabs=el('nav');for(const [id,label] of [['round','Last round'],['queue','Weak angles'],['saved','Bookmarks'],['routines','Routines']]) {
      const b=button(label,()=>{tab=id;selected=null;return render()}); b.dataset.tab=id; tabs.append(b);
    }
    const status=el('p');status.setAttribute('role','status');panel.append(tabs,status,el('article'));document.body.append(panel);
    panel.addEventListener('close',()=>{panel.remove();panel=null},{once:true});
    panel.showModal();
  }
  try {await render();} catch(error) {message(error.message);}
}
