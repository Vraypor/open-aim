"use strict";

const {createHash} = require("node:crypto");
const hash = value => createHash("sha256").update(value).digest("hex").slice(0, 16);
const sentinels = ["None", "Cypher", "Killjoy"];

function spawn(id, position) {
  return {id:"spawn-"+id, kind:"area", actorTemplateId:id, position, size:{x:0,y:0,z:0},
    rotationY:0, faceTarget:true, groundSnap:false, maxAlive:1, spawnDelay:[0,0]};
}

function actor(id, name, look, color) {
  return {id, name, body:{shape:"humanoid", headSize:1, bodyWidth:.44, bodyHeight:0, weapon:"vandal", look},
    color, health:150, behaviors:[{kind:"respawn", delay:[.4,.9], mode:"never"}]};
}

function createCatalog(sites, locations) {
  const routes = [], variants = new Map(), codes = new Map();
  let selected = null;
  for (const {map, site, defense, routes:entries} of sites) {
    const paths = locations[map+" "+site];
    if (!paths || paths.length!==3) throw Error("Missing vault geometry for "+map+" "+site);
    for (const entry of entries) {
      const id = [map,site,entry.agent,entry.slot].join("-").toLowerCase();
      const base = paths[entry.slot-1];
      const override = base.overrides?.[entry.title];
      const path = override ? {...base,...override} : base;
      const route = {...entry,id,map,site,approach:path.name,fidelity:path.fidelity,
        cypher:[defense.Cypher.setup,defense.Cypher.response,defense.Cypher.alternate].filter(Boolean).join(" "),
        killjoy:[defense.Killjoy.setup,defense.Killjoy.response].join(" "),
        cypherSource:defense.Cypher.source,killjoySource:defense.Killjoy.source};
      routes.push(route);
      const choices = new Map();
      for (const sentinel of sentinels) {
        const code = hash("entry-lab/vault/"+id+"/"+sentinel);
        if (codes.has(code)) throw Error("Duplicate vault entry "+id);
        choices.set(sentinel,code);
        codes.set(code,{route,path,sentinel,code});
      }
      variants.set(id,choices);
    }
  }

  function sceneFor(code) {
    const spec = codes.get(code);
    if (!spec) return null;
    const {route,path,sentinel} = spec;
    const {start,landing,defender,mapId} = path;
    const name = [route.agent, route.map+" "+route.site, route.title, sentinel==="None"?"Open site":sentinel].join(" · ");
    const doc = {
      schemaVersion:2,
      meta:{id:"vault-"+code, name, seed:parseInt(code.slice(0,8),16)>>>0, createdAt:0,
        vaultEntry:{shareCode:code, mapSite:route.map+" "+route.site, agent:route.agent, title:route.title, instruction:route.instruction,
          start, landing, defender, sentinel, slot:route.slot, replay:route.replay, approach:path.name,
          defense:sentinel==="None"?"":route[sentinel.toLowerCase()]}},
      environment:{...(mapId?{map:mapId}:{}),skyColor:"#253443",fogNear:14,fogFar:100,fogEnabled:false,ambientIntensity:2,keyLightIntensity:3},
      blocks:path.blocks || [],
      playerSpawn:{position:start,yaw:Math.atan2(start.x-landing.x,start.z-landing.z)},
      spawners:[spawn("guard",defender)],
      actors:[actor("guard",sentinel==="None"?"Site defender":sentinel,sentinel==="None"?"jett":sentinel.toLowerCase(),"#ed846c")],
      rules:{duration:180,scoring:"clicking",weapon:"vandal",playerMovable:true,fireMode:"hold",moment:{parSeconds:18}}
    };
    const text=JSON.stringify(doc);
    const item={sceneKey:doc.meta.id,shareCode:code,name,mapId,type:"aim",description:route.instruction,
      sort:-1,status:1,featured:true,docBytes:Buffer.byteLength(text),playCount:0,createTime:"",updateTime:""};
    return {item,scene:{...item,authorNickname:"Entry Lab",blockCount:doc.blocks.length,schemaVersion:2,sceneHash:hash(text),doc:text}};
  }

  return {routes, sceneFor, hasCode:code=>codes.has(code), current:()=>selected,
    selectCode(code) {
      const spec = codes.get(code);
      return spec ? this.select(spec.route.id,spec.sentinel) : null;
    },
    select(id,sentinel) {
      const code=variants.get(id)?.get(sentinel);
      if (!code) return null;
      selected=sceneFor(code).item;
      const {route}=codes.get(code);
      return {code,name:selected.name,agent:route.agent,mapSite:route.map+" "+route.site,slot:route.slot,sentinel};
    }};
}
module.exports = {createCatalog};
