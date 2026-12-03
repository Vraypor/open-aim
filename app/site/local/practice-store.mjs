const DB = 'entrylab-encounters-v1';
let opened;
function database() {
  return opened ??= new Promise((resolve,reject) => {
    const request = indexedDB.open(DB,1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('angles',{keyPath:'angleKey'});
      request.result.createObjectStore('rounds');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { opened = null; reject(request.error); };
  });
}
function done(tx) {
  return new Promise((resolve,reject) => { tx.oncomplete = resolve; tx.onabort = () => reject(tx.error ?? Error('Practice storage unavailable')); });
}
export const REASONS = ['Late acquisition','Over-flick','Under-flick','Crosshair height','Movement timing','Target order','Revisit'];
export function reasonsFor(entry) {
  const reasons = [];
  if (entry.mode === 'clearing' && entry.onHead === false) reasons.push('Crosshair placement');
  if (entry.strictOk === false) reasons.push(entry.mode === 'holding' ? 'First-shot precision' : 'Entry precision');
  return reasons;
}
export function weakScore(angle) {
  return angle.first ? angle.misses / angle.first : 0;
}
export function compareWeak(a,b) {
  return weakScore(b) - weakScore(a) || b.misses-a.misses || b.updated-a.updated;
}
export async function listAngles() {
  const db = await database();
  const req = db.transaction('angles').objectStore('angles').getAll();
  return new Promise((resolve,reject) => { req.onsuccess=()=>resolve(req.result.sort(compareWeak));req.onerror=()=>reject(req.error); });
}
export async function bookmark(angleKey, note, selected) {
  const db=await database(), tx=db.transaction('angles','readwrite'), table=tx.objectStore('angles');
  const req=table.get(angleKey);
  req.onsuccess=()=>{ if(req.result) table.put({...req.result,...(note && selected ? {cp:selected.cp,scene:selected.scene,name:selected.name}:{}),bookmark:note}); };
  await done(tx);
}
function localDay(at) {
  const d=new Date(at);
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
}
export function countOriginal(day, entry, shots, dt) {
  day.entries++;
  if(entry.strictOk!=null) { day.judged++; if(entry.strictOk) day.passed++; }
  if(!Number.isFinite(entry.firstShotTick)) return;
  const shot=shots.find(s=>s.tick===entry.firstShotTick && s.actorId===entry.actorId);
  if(!shot) return;
  day.shots++;
  if(shot.hitActorId===entry.actorId) day.hits++;
  const ms=Math.max(0,Math.round((entry.firstShotTick-entry.tick)*dt*100)*10);
  day.times[ms]=(day.times[ms]??0)+1;
}
export function percentileTime(day, percentile) {
  const times=Object.entries(day.times).sort((a,b)=>Number(a[0])-Number(b[0]));
  const count=times.reduce((sum,[,n])=>sum+n,0);
  if(!count) return null;
  let rank=Math.max(1,Math.ceil(count*percentile));
  for(const [ms,total] of times) {rank-=total;if(rank<=0)return Number(ms);}
}
export function freshDay() {return {entries:0,judged:0,passed:0,shots:0,hits:0,times:{}};}
export async function recordHookah(rep) {
  return recordAuthoredRep(rep, JSON.stringify(['hush-bind-hookah','authored-v1',rep.route,rep.variant]),'Hush · Bind B Hookah');
}
export async function recordVaultEntry(rep) {
  return recordAuthoredRep(rep, JSON.stringify(['vault',rep.shareCode,rep.revision || 'v1']),rep.agent+' · '+(rep.mapSite ? rep.mapSite+' · ' : '')+rep.title);
}
async function recordAuthoredRep(rep,angleKey,name) {
  const db=await database(), tx=db.transaction('angles','readwrite'), table=tx.objectStore('angles');
  const req=table.get(angleKey);
  req.onsuccess=()=>{
    const a=req.result??{angleKey,first:0,misses:0,fixed:0,varied:0,clears:0,retryMisses:0,bookmark:'',days:{}};
    a.authored=true;a.name=name;a.updated=Date.now();
    const day=a.days[localDay(a.updated)]??=freshDay();
    if(rep.attempt==='first') {
      a.first++; if(!rep.success)a.misses++;
      day.entries++;day.judged++;if(rep.success)day.passed++;
      const ms=Math.round(rep.seconds*100)*10;day.times[ms]=(day.times[ms]??0)+1;
    } else {
      a[rep.attempt]++; if(rep.success)a.clears++;else a.retryMisses++;
    }
    a.cp={authored:true,angleKey,rep};
    table.put(a);
  };
  await done(tx);return angleKey;
}
export async function recordRound(data) {
  const p=data.practice;
  if(!p?.runId) return;
  const db=await database(),tx=db.transaction(['angles','rounds'],'readwrite');
  const angles=tx.objectStore('angles'), rounds=tx.objectStore('rounds');
  const check=rounds.getKey(p.runId);
  check.onsuccess=()=>{
    if(check.result) return;
    rounds.put(true,p.runId);
    if(p.attempt !== 'first') {
      const req=angles.get(p.angleKey);
      req.onsuccess=()=>{ const a=req.result; if(a) {
        a[p.attempt]=(a[p.attempt]??0)+1;
        if(p.outcome==='cleared') a.clears=(a.clears??0)+1;
        angles.put(a);
      }};
      return;
    }
    const grouped = new Map();
    for(const cp of p.checkpoints) {
      const group=grouped.get(cp.angleKey)??[]; group.push(cp); grouped.set(cp.angleKey,group);
    }
    for(const [angleKey,encounters] of grouped) {
      const req=angles.get(angleKey);
      req.onsuccess=()=>{
        const a=req.result??{angleKey,first:0,misses:0,fixed:0,varied:0,clears:0,bookmark:''};
        const cp=encounters.find(e=>reasonsFor(e.entry).length)??encounters[0];
        a.first+=encounters.length;
        a.misses+=encounters.filter(e=>reasonsFor(e.entry).length).length;
        a.updated=Date.now();
        a.days??={};
        const day=a.days[localDay(a.updated)]??=freshDay();
        for(const e of encounters) countOriginal(day,e.entry,data.precision?.shots??[],data.tickSeconds);
        // Bookmarks retain the exact captured setup they refer to.
        if(!a.bookmark || !a.cp) Object.assign(a,{cp,scene:p.scene,name:p.name});
        angles.put(a);
      };
    }
  };
  await done(tx);
}

const ROUTINES = 'entrylab.practice.routines.v1';
export function routines() {
  try {
    const value=JSON.parse(localStorage.getItem(ROUTINES));
    if(Array.isArray(value?.items)) return value;
  } catch {}
  return {items:[],active:null};
}
export function saveRoutines(value) { localStorage.setItem(ROUTINES,JSON.stringify(value)); }
export function advanceRoutine(value, token) {
  const active=value.active;
  if(!active || !token || token!==active.pending) return false;
  active.pending=null;
  const routine=value.items.find(item=>item.id===active.id);
  const required=routine?.steps[active.index]?.repetitions??1;
  active.pass=(active.pass??0)+1;
  if(active.pass<required) return true;
  active.index++; active.pass=0;
  if(!routine || active.index>=routine.steps.length) value.active=null;
  return true;
}
