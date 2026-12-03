const test = require("node:test");
const assert = require("node:assert/strict");
const {createCatalog} = require("../app/vault-catalog.cjs");
const sites=require("../app/vault-routes.json"), locations=require("../app/vault-locations.json");
const library=createCatalog(sites,locations);

test("every vault site has three labeled routes for every duelist",()=>{
  assert.equal(new Set(sites.map(s=>s.map)).size,13);
  assert.equal(sites.length,28);
  assert.equal(library.routes.length,756);
  assert.equal(library.routes.filter(r=>r.evidence==="Tutorial").length,99);
  const agents=["Hush","Iso","Jett","Neon","Phoenix","Raze","Reyna","Waylay","Yoru"];
  for(const {map,site} of sites) for(const agent of agents) {
    const rows=library.routes.filter(r=>r.map===map&&r.site===site&&r.agent===agent);
    assert.deepEqual(rows.map(r=>r.slot),[1,2,3]);
    assert.equal(new Set(rows.map(r=>r.title)).size,3);
    for(const r of rows){
      assert.ok(r.instruction && r.replay && r.fidelity);
      assert.ok(r.cypher && r.killjoy && r.cypherSource && r.killjoySource);
      if(r.evidence==="Tutorial") assert.match(r.source,/^https:\/\//);
    }
  }
});

test("all 2268 choices resolve to stable scenes with native actor spawns and a distinct result identity",()=>{
  const codes=new Set(),hashes=new Set();
  for(const route of library.routes) for(const sentinel of ["None","Cypher","Killjoy"]){
    const selection=library.select(route.id,sentinel);
    assert.ok(selection);
    const {code}=selection;
    assert.equal(library.current().shareCode,code);
    assert.match(code,/^[a-f0-9]{16}$/);
    const {item,scene}=library.sceneFor(code);
    const doc=JSON.parse(scene.doc),v=doc.meta.vaultEntry;
    assert.equal(item.docBytes,Buffer.byteLength(scene.doc));
    assert.equal(v.shareCode,code);
    assert.deepEqual([v.agent,v.title,v.slot,v.sentinel],[route.agent,route.title,route.slot,sentinel]);
    assert.deepEqual(doc.playerSpawn.position,v.start);
    assert.deepEqual(doc.spawners.map(a=>a.actorTemplateId),["guard","trader"]);
    assert.deepEqual(doc.spawners.map(a=>a.position),[v.defender,v.start]);
    for(const point of [v.start,v.landing,v.defender]) assert.ok(["x","y","z"].every(k=>Number.isFinite(point[k])));
    assert.ok(Math.hypot(v.start.x-v.landing.x,v.start.z-v.landing.z)>1);
    if(!item.mapId)assert.ok(doc.blocks.length>0);
    codes.add(code);hashes.add(scene.sceneHash);
  }
  assert.equal(codes.size,2268);assert.equal(hashes.size,2268);
  assert.equal(library.select("missing","Cypher"),null);
  assert.equal(library.select(library.routes[0].id,"bad"),null);
  assert.equal(library.sceneFor("garbage"),null);
  const [first]=codes;
  assert.equal(library.selectCode(first).code,first);
  assert.equal(library.current().shareCode,first);
});
