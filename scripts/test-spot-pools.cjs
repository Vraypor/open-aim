const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const pools=require('../app/spot-pools');
const {scene}=require('../scenarios/abyss-mid-to-b-pre-aim-easy.json');
test('default retains authored scene identity and fixed records use authored centers',()=>{
 const config=pools.configuration(scene), info=pools.describe(scene,{mode:'fixed'}), fixed=pools.apply(scene,{mode:'fixed'});
 assert.strictEqual(pools.apply(scene,{mode:'default'}),scene);assert.ok(info.layoutId);
 assert.equal(fixed.doc.spawners.length,scene.doc.spawners.length-(config.ids.length-config.count));
 assert.equal(fixed.doc.rules.spawnerPick,undefined);
 for (const s of fixed.doc.spawners) {assert.deepEqual(s.position,scene.doc.spawners.find(v=>v.id===s.id).position);assert.equal(s.kind,'fixed');}
 assert.notEqual(fixed.sceneHash,scene.sceneHash);assert.deepEqual(pools.apply(scene,{mode:'fixed'}),fixed);
});
test('draw, repeat, reset and reopen preserve the last saved layout per drill',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'spot-pool-test-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const file=path.join(dir,'choices.json'),code='0123456789abcdef';const db=pools.store(file);
 const a=db.set(code,scene,'draw');assert.equal(a.mode,'repeat');assert.ok(a.hasSaved);const original=pools.apply(scene,db.get(code));
 assert.equal(db.set(code,scene,'default').layoutId,null);
 const reopened=pools.store(file);assert.equal(reopened.set(code,scene,'repeat').layoutId,a.layoutId);
 assert.deepEqual(pools.apply(scene,reopened.get(code)),original);
 assert.notEqual(reopened.set(code,scene,'draw').layoutId,a.layoutId);
 assert.equal(reopened.get('fedcba9876543210'),undefined);
 assert.throws(()=>reopened.set('bad',scene,'fixed'));
});
test('all eligible bundled drills preserve their non-pooled actors and usable single-spawn routes',()=>{
 let eligible=0;
 for(const name of fs.readdirSync(path.join(__dirname,'../scenarios')).filter(n=>n.endsWith('.json'))){
   const s=require('../scenarios/'+name).scene,c=pools.configuration(s);if(!c)continue;
   eligible++;const state=pools.select(c,{},'draw'), result=pools.apply(s,state);
   const kept=new Set(result.doc.spawners.map(x=>x.id));
   for(const sp of s.doc.spawners)assert.equal(kept.has(sp.id),!c.ids.includes(sp.id)||state.saved.spots.includes(sp.id));
   for(const r of c.routes){const d=result.doc.dispatchers.find(v=>v.id===r.id);assert.equal(d.routes.length,1);assert.ok(d.routes[0].at);}
   assert.ok(result.sceneHash.includes('-layout-'));assert.equal(pools.apply({...s,doc:JSON.stringify(s.doc)},state).doc,JSON.stringify(result.doc));
 }
 assert.ok(eligible>=52);
});
test('repeat refuses stale layouts and new draw changes even if RNG repeats',()=>{
 const c=pools.configuration(scene), first=pools.select(c,{},'draw',()=>0);
 assert.throws(()=>pools.select(c,{saved:{spots:['deleted'],routes:{}}},'repeat'));
 assert.notDeepEqual(pools.select(c,first,'draw',()=>0).saved,first.saved);
});
