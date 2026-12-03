"use strict";
const fs=require("node:fs");
const {createHash}=require("node:crypto");
const hash=value=>createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0,12);
const getDoc=scene=>typeof scene?.doc==="string"?JSON.parse(scene.doc):scene?.doc;

function configuration(scene) {
  const doc=getDoc(scene);
  if (!doc || doc.waves) return null;
  const pick=doc.rules?.spawnerPick, available=new Set(doc.spawners?.map(s=>s.id));
  const ids=[...new Set(pick?.pool??[])].filter(id=>available.has(id));
  const count=Number.isInteger(pick?.count) && pick.count>0 && pick.count<ids.length?pick.count:0;
  const routes=(doc.dispatchers??[]).filter(d=>d.total===1 && d.routes?.length>1 && d.routes.every(r=>r.at && r.point===true))
    .map(d=>({id:d.id,count:d.routes.length}));
  if (!count && !routes.length) return null;
  return {ids:count?ids:[],count,routes};
}

function layout(config,rnd) {
  const ids=config.ids.slice();
  if (rnd) for(let n=0;n<config.count;n++) {
    const j=n+Math.floor(rnd()*(ids.length-n));
    [ids[n],ids[j]]=[ids[j],ids[n]];
  }
  return {spots:ids.slice(0,config.count).sort(),routes:Object.fromEntries(config.routes.map(r=>
    [r.id,rnd?Math.floor(rnd()*r.count):0]))};
}

function valid(config,value) {
  return value && Array.isArray(value.spots) && value.spots.length===config.count &&
    new Set(value.spots).size===config.count && value.spots.every(id=>config.ids.includes(id)) &&
    value.routes && Object.keys(value.routes).length===config.routes.length &&
    config.routes.every(r=>Number.isInteger(value.routes[r.id]) && value.routes[r.id]>=0 && value.routes[r.id]<r.count);
}

function select(config,state,action,rnd=Math.random) {
  if (!['default','fixed','draw','repeat'].includes(action)) throw Error('Unknown spot pool choice.');
  if (action==='repeat' && !valid(config,state.saved)) throw Error('Draw a layout for this drill first.');
  if (action!=='draw') return {...state,mode:action};
  const saved=layout(config,rnd);
  if (valid(config,state.saved) && hash(saved)===hash(state.saved)) {
    if (config.count) {
      const replacement=config.ids.find(id=>!saved.spots.includes(id));
      saved.spots[0]=replacement; saved.spots.sort();
    } else {
      const r=config.routes[0]; saved.routes[r.id]=(saved.routes[r.id]+1)%r.count;
    }
  }
  return {mode:'repeat',saved};
}

function describe(scene,state={}) {
  const config=configuration(scene);
  if (!config) return null;
  const hasSaved=!!valid(config,state.saved),mode=state.mode==='fixed'?'fixed':state.mode==='repeat'&&hasSaved?'repeat':'default';
  const selected=mode==='fixed'?layout(config):mode==='repeat'?state.saved:null;
  return {mode,hasSaved,layoutId:selected?hash(selected):null,spotCount:config.count,routeCount:config.routes.length};
}

function apply(scene,state) {
  if (!state || state.mode==='default') return scene;
  const config=configuration(scene), info=describe(scene,state);
  if (!info?.layoutId) return scene;
  const selected=info.mode==='fixed'?layout(config):state.saved;
  const doc=structuredClone(getDoc(scene)), chosen=new Set(selected.spots);
  if (config.count) {
    const pooled=new Set(config.ids);
    doc.spawners=doc.spawners.filter(s=>!pooled.has(s.id)||chosen.has(s.id));
    delete doc.rules.spawnerPick;
  }
  // Pin authored area centers too, so the spawn sampler cannot jitter saved spots.
  for(const s of doc.spawners??[]) if(s.kind==='area') { s.kind='fixed'; s.size={x:0,y:0,z:0}; }
  for(const d of doc.dispatchers??[]) if(Object.hasOwn(selected.routes,d.id)) d.routes=[d.routes[selected.routes[d.id]]];
  const text=JSON.stringify(doc);
  return {...scene,doc:typeof scene.doc==='string'?text:doc,docBytes:Buffer.byteLength(text),
    sceneHash:(scene.sceneHash||'scene')+'-layout-'+info.layoutId};
}

function store(file) {
  let values={};
  try {const saved=JSON.parse(fs.readFileSync(file,'utf8'));if(saved && typeof saved==='object' && !Array.isArray(saved))values=saved;} catch {}
  return {get:code=>values[code],set(code,scene,action){
    if(!/^[a-f0-9]{16}$/i.test(code))throw Error('Unknown drill.');
    const config=configuration(scene);if(!config)throw Error('This drill has no authored alternatives.');
    const next={...values,[code]:select(config,values[code]??{},action)};
    fs.writeFileSync(file+'.tmp',JSON.stringify(next));fs.renameSync(file+'.tmp',file);
    values=next;return describe(scene,values[code]);
  }};
}
module.exports={configuration,layout,valid,select,describe,apply,store};
