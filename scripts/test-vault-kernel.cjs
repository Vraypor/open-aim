// Native simulation smoke test. Run with app/node_modules/electron/dist/electron.exe scripts/test-vault-kernel.cjs.
const {app,BrowserWindow}=require('electron');
const assert=require('node:assert/strict');
const http=require('node:http'), fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {createCatalog}=require('../app/vault-catalog.cjs');
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'vault-kernel-')));
const sources=path.resolve(__dirname,'../app/site');
const server=http.createServer((req,res)=>{
  if(req.url==='/'){res.end('<div class="al-hud" style="width:500px;height:500px"></div>');return;}
  let file=path.join(req.url.startsWith('/studio/')?path.resolve(__dirname,'../app'):sources,req.url.split('?')[0]);
  if(!fs.existsSync(file))file=path.join(__dirname,'../base',req.url.split('?')[0]); if(!fs.existsSync(file)){console.error('Missing module',req.url);res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type','text/javascript');fs.createReadStream(file).pipe(res);
});
async function main(){
  await app.whenReady();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const win=new BrowserWindow({show:false});
  await win.loadURL('http://127.0.0.1:'+server.address().port);
  const pathSpec={name:'Test',start:{x:0,y:0,z:0},landing:{x:0,y:0,z:-4},defender:{x:0,y:0,z:-9},
    blocks:[{id:'floor',shape:'plane',position:{x:0,y:0,z:0},rotationY:0,size:{x:100,y:.4,z:100},color:'#cccccc',collidable:true}]};
  const agents=['Hush','Iso','Jett','Neon','Phoenix','Raze','Reyna','Waylay','Yoru'];
  const site={map:'Test',site:'A',defense:{Cypher:{},Killjoy:{}},routes:agents.map(agent=>({agent,slot:1,title:'Approach',instruction:'Reach the landing'}))};
  const catalog=createCatalog([site],{'Test A':[pathSpec,pathSpec,pathSpec]});
  const fixture=(agent,sentinel)=>JSON.parse(catalog.sceneFor(catalog.select('test-a-'+agent.toLowerCase()+'-1',sentinel).code).scene.doc);
  const docs=agents.map(agent=>fixture(agent,'None'));
  const hazards=['Cypher','Killjoy'].map(sentinel=>fixture('Iso',sentinel));
  const maps=createCatalog(require('../app/vault-routes.json'),require('../app/vault-locations.json'));
  const ascent=JSON.parse(maps.sceneFor(maps.select('ascent-a-jett-2','None').code).scene.doc);
  const results=await win.webContents.executeJavaScript('('+async function(docs,hazards,ascent){
    const {c:kernel}=await import('/next/js/CnrSARj_.js');
    const {createHookahHud}=await import('/local/hookah-hud.mjs');
    const input={forward:0,strafe:0,mouseDx:0,mouseDy:0,fire:false,jump:false,walk:false,crouch:false};
    const results=[],hud=createHookahHud(),events=[];
    window.addEventListener('aim-vault-result',e=>events.push(e.detail));
    for(const doc of docs){
      const sim=kernel(doc,{sensitivity:.5}),v=doc.meta.vaultEntry,agent=v.agent;
      const step=(n,forward=0)=>{for(let i=0;i<n;i++)sim.step({...input,forward});};
      step(2);
      if(agent==='Iso'||agent==='Jett'||agent==='Neon'||agent==='Raze'||agent==='Yoru')sim.requestTailwind();
      else sim.requestUpdraft();
      step(1);
      if(agent==='Yoru'){step(70);sim.requestTailwind();step(1);}
      let view=sim.snapshot();
      for(let i=0;i<1200&&!view.hookah.result;i++){
        const pos=view.player.position;
        sim.step({...input,forward:pos.z>v.landing.z+.1?1:pos.z<v.landing.z-.15?-1:0});
        view=sim.snapshot();
      }
      hud.update(view.hookah);
      if(!view.hookah.result?.success)throw Error(agent+' '+JSON.stringify({v:view.hookah,p:view.player.position}));
      if(agent==='Iso'){
        sim.requestUpdraft();step(1);
        if(sim.snapshot().hookah.result||sim.snapshot().hookah.progress!==0)throw Error('Fixed retry did not reset.');
        sim.requestTailwind();step(1);
        for(let i=0;i<1000&&!sim.snapshot().hookah.result;i++)step(1,sim.snapshot().player.position.z>-3.9?1:0);
        hud.update({...sim.snapshot().hookah,result:null});
        hud.update(sim.snapshot().hookah);
        if(events.at(-1).attempt!=='fixed')throw Error('Fixed retry did not emit result');
      }
      hud.update({...view.hookah,result:null});
      results.push(agent);
    }
    const doc=structuredClone(docs[2]);
    doc.blocks.push({id:'wall',shape:'box',position:{x:0,y:2.5,z:-1.8},rotationY:0,size:{x:8,y:5,z:.4},color:'#222222',collidable:true});
    const sim=kernel(doc,{sensitivity:.5});sim.step(input);sim.requestTailwind();
    for(let i=0;i<256;i++)sim.step(input);
    if(sim.snapshot().player.position.z < -1.7 || sim.snapshot().hookah.result?.success)throw Error('Dash crossed wall');
    for(const doc of hazards){
      const sim=kernel(doc,{sensitivity:.5}), tick=(forward=0)=>sim.step({...input,forward});
      tick();sim.requestTailwind();tick();
      const trip=doc.meta.vaultEntry.sentinel==='Cypher';
      if(trip){
        sim.requestUse();tick();
        if(sim.snapshot().hookah.wire)throw Error('Cypher anchor still armed');
      }
      let timed=false;
      for(let i=0;i<1500&&!sim.snapshot().hookah.result;i++){
        const snapshot=sim.snapshot();
        if(snapshot.hookah.hazard)timed=true;
        tick(snapshot.hookah.hazard?0:snapshot.player.position.z>-3.9?1:0);
      }
      if(!sim.snapshot().hookah.result?.success||(!trip&&!timed))throw Error('Sentinel round: '+JSON.stringify(sim.snapshot().hookah));
    }
    const kj=structuredClone(hazards[1]);
    kj.meta.vaultEntry.agent='Yoru';
    const deferred=kernel(kj,{sensitivity:.5});deferred.step(input);deferred.pressSmoke();deferred.step(input);
    const killed=deferred.saveState();killed.actors.find(a=>a.templateId==='guard').alive=false;deferred.restoreState(killed);
    for(let i=0;i<130;i++)deferred.step(input);
    if(deferred.snapshot().hookah.hazard)throw Error('Defeated Killjoy activated a swarm on Fakeout');
    const active=kernel(kj,{sensitivity:.5});active.step(input);active.pressSmoke();
    for(let i=0;i<100;i++)active.step(input);
    if(!active.snapshot().hookah.hazard)throw Error('Live Killjoy did not trigger on Fakeout');
    const spent=active.saveState();spent.actors.find(a=>a.templateId==='guard').alive=false;active.restoreState(spent);active.step(input);
    if(!active.snapshot().hookah.hazard)throw Error('Active swarm ended on Killjoy elimination');
    const collision=await (await fetch('/aim-maps/ascent.collision.json')).json();
    collision.sets.projectile??={count:0,tris:0,prim:[],m:[]};
    const terrain=await new Promise((resolve,reject)=>{
      const worker=new Worker('/assets/C-Ox_Jol.js',{type:'module'});
      worker.onerror=error=>{worker.terminate();reject(Error(error.message));};
      worker.onmessage=({data})=>{
        if(data.kind==='ready')worker.postMessage({doc:collision});
        else {worker.terminate();data.kind==='done'?resolve(data.terrain):reject(Error(data.error));}
      };
    });
    const simulator=kernel(ascent,{sensitivity:.5,terrain});
    const entry=ascent.meta.vaultEntry;
    let top=entry.start.y;
    simulator.step(input);simulator.requestUpdraft();
    for(let i=0;i<180;i++){simulator.step(input);top=Math.max(top,simulator.snapshot().player.position.y);}
    if(top<entry.landing.y+.5)throw Error('Updraft apex '+top+' lower than generator '+entry.landing.y);
    const run=kernel(ascent,{sensitivity:.5,terrain});
    let fired=false,dashed=false,landed=false;
    const trail=[];
    for(let i=0;i<2000&&!landed;i++){
      const p=run.snapshot().player, dx=entry.landing.x-p.position.x,dz=entry.landing.z-p.position.z,d=Math.hypot(dx,dz);
      if(d<8&&!fired){run.requestUpdraft();fired=true;}
      if(fired && p.position.y>entry.landing.y+.3 && d>3 && !dashed){run.requestTailwind();dashed=true;}
      const f=(-Math.sin(p.yaw)*dx-Math.cos(p.yaw)*dz)/(d||1),s=(Math.cos(p.yaw)*dx-Math.sin(p.yaw)*dz)/(d||1);
      run.step({...input,forward:d>.3?f:0,strafe:d>.3?s:0});
      if(i%100===0)trail.push([i,Math.round(p.position.x),Math.round(p.position.y),Math.round(p.position.z),Math.round(d)]);
      landed=run.snapshot().hookah.cue.startsWith('Landing reached');
    }
    if(!landed)throw Error('Generator route '+JSON.stringify(trail));
    const saved=run.saveState(),p=saved.player;
    p.yaw=Math.atan2(p.position.x-entry.defender.x,p.position.z-entry.defender.z);
    p.pitch=Math.atan2(entry.defender.y-p.position.y,Math.hypot(p.position.x-entry.defender.x,p.position.z-entry.defender.z));
    run.restoreState(saved);
    for(let i=0;i<1000&&!run.snapshot().hookah.result;i++)run.step(input);
    if(!run.snapshot().hookah.result?.success)throw Error('Generator trade '+JSON.stringify({view:run.snapshot().hookah,ally:run.snapshot().actors.find(a=>a.templateId==='trader').position}));
    return {results,events:events.length,top};
  }+')('+JSON.stringify(docs)+','+JSON.stringify(hazards)+','+JSON.stringify(ascent)+')');
  assert.deepEqual(results.results,agents);assert.equal(results.events,10);
  console.log('Ascent generator Updraft apex', results.top);
  console.log('PASS native kernel landing and trade for nine agents, fixed retry, HUD events and wall collision, Cypher disarm and delayed Killjoy crossing');
  win.destroy();
}
main().then(()=>{server.close();app.exit(0);},error=>{console.error(error);server.close();app.exit(1);});
