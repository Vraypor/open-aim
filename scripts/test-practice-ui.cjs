// Run with app/node_modules/electron/dist/electron.exe scripts/test-practice-ui.cjs.
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os'),assert=require('node:assert/strict');
const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'entrylab-practice-test-'));
app.setPath('userData',temporary);
const site=path.resolve(__dirname,'../app/site');
const fixture={meta:{id:'sample',name:'Sample corner',seed:1},rules:{weapon:'vandal'},environment:{map:'bind'},spawners:[],actors:[]};
const point={angleKey:'["sample","spot",2,3,0]',actorId:2,tick:4,revision:'sample',entry:{actorId:2,tick:4,strictOk:false,mode:'clearing',firstShotTick:24,weapon:'vandal',rangeM:9},state:{tick:1,player:{yaw:0}}};
const server=http.createServer((req,res)=>{
  if(/^\/(local|local-api|next|studio|aim-maps|aim-ui|aim-legacy|_assets)\//.test(req.url) && !req.url.includes('..')) {
    let file=req.url.startsWith('/studio/')?path.join(__dirname,'../app',req.url):path.join(site,req.url);
    if(!fs.existsSync(file)) file=path.join(__dirname,'../base',req.url);
    if(!fs.existsSync(file)) {console.error('Missing test resource',req.url);res.writeHead(404);res.end();return;}
    res.writeHead(200,{'Content-Type':file.endsWith('css')?'text/css':'text/javascript'});res.end(fs.readFileSync(file));return;
  }
  if(req.url.includes('/workshop')) {res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({data:[{shareCode:'1111111111111111',name:'Ordinary drill'}]}));return;}
  if(req.url!=='/' && req.url!=='/favicon.ico') console.error('Unknown test route',req.url);
  res.writeHead(200,{'Content-Type':'text/html'});res.end('<html><body><div class="al-result-head-tools"></div></body></html>');
});
async function main() {
  await app.whenReady();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const win=new BrowserWindow({show:false});
  const url='http://127.0.0.1:'+server.address().port;
  await win.loadURL(url);
  const run=code=>win.webContents.executeJavaScript('(async()=>{'+code+'})()');
  await run(`const ui=await import('/local/practice-panel.mjs');const p=${JSON.stringify({version:1,runId:'r1',attempt:'first',scene:fixture,sceneId:'sample',name:'Sample corner',checkpoints:[point]})};
    const now=Date.now;Date.now=()=>now()-86400000;
    ui.reviewPractice({practice:p,precision:{shots:[{tick:24,actorId:2,hitActorId:2}]},tickSeconds:1/128});
    await ui.openPractice({round:true});Date.now=now;
    ui.reviewPractice({practice:{...p,runId:"r2"},precision:{shots:[{tick:24,actorId:2,hitActorId:2}]},tickSeconds:1/128});await ui.openPractice({round:true});`);
  const nativeScene=JSON.parse(fs.readFileSync(path.join(__dirname,'../scenarios/ascent-a-retake-pre-aim-easy.json'))).scene.doc;
  const simulated=await run(`const {c:kernel}=await import('/next/js/CnrSARj_.js');
    const doc=${JSON.stringify(nativeScene)};const input={moveX:0,moveY:0,mouseDx:0,mouseDy:0,fire:false,jump:false,walk:false,crouch:false};
    const sim=kernel(doc,{sensitivity:.5});for(let i=0;i<160;i++)sim.step(input);
    const state=sim.saveState();const target=state.actors.find(a=>a.alive && a.visible);
    if(!target)throw Error('Fixture must have a live target');
    const fixed=kernel(doc,{sensitivity:.5}),varied=kernel(doc,{sensitivity:.5,practiceWait:{actorId:target.id,untilTick:state.tick+5}});
    fixed.restoreState(state);varied.restoreState(state);
    if(varied.snapshot().actors.find(a=>a.id===target.id).visible)throw Error('Variation failed to hide selected opponent');
    for(let i=0;i<6;i++){fixed.step(input);sim.step(input);varied.step(input);}
    return [JSON.stringify(fixed.saveState())===JSON.stringify(sim.saveState()),varied.snapshot().actors.find(a=>a.id===target.id).visible];`);
  assert.deepEqual(simulated,[true,true]);
  const result=await run(`const root=document.querySelector('.ep-dialog');const click=t=>[...root.querySelectorAll('button')].find(b=>b.textContent===t).click();
    if(!root.textContent.includes('1/1 (100%)')||!root.textContent.includes('160 ms'))throw Error(root.textContent);
    click('Save bookmark');await new Promise(r=>setTimeout(r,80));click('Bookmarks');await new Promise(r=>setTimeout(r,40));
    if(!root.textContent.includes('Remove bookmark'))throw Error('Bookmark not retained');
    click('Routines');await new Promise(r=>setTimeout(r,50));
    const name=root.querySelector('[aria-label="Routine name"]');name.value='Warmup';name.dispatchEvent(new Event('input'));click('Add encounter');
    await new Promise(r=>setTimeout(r,50));click('Add drill');await new Promise(r=>setTimeout(r,50));click('Save routine');await new Promise(r=>setTimeout(r,50));
    return [root.textContent.includes('Start routine'),JSON.parse(localStorage.getItem('entrylab.practice.routines.v1')).items[0].steps.length];`);
  assert.deepEqual(result,[true,2]);
  await win.loadURL(url);
  assert.equal(await run(`const [a]=await (await import('/local/practice-store.mjs')).listAngles();return a.bookmark;`),'Late acquisition');
  const history=await run(`const s=await import('/local/practice-store.mjs');const [first]=await s.listAngles();
    const ui=await import('/local/practice-panel.mjs');
    for(const [i,attempt] of ['first','fixed','varied'].entries())window.dispatchEvent(new CustomEvent('aim-hookah-result',{detail:{rep:i+1,attempt,route:'window',variant:'plant',success:i===2,reason:'test',shareCode:'6aa70359381d7bab',seconds:4}}));
    await ui.openPractice();const hush=(await s.listAngles()).find(a=>a.authored);
    return [Object.keys(first.days).length,hush.first,hush.misses,hush.fixed,hush.varied,hush.clears];`);
  assert.deepEqual(history,[2,1,1,1,1,1]);
  const vaultHistory=await run(`const s=await import('/local/practice-store.mjs');
    const rep={shareCode:'0123456789abcdef',agent:'Jett',mapSite:'Ascent A',title:'Top of generator',sentinel:'Cypher',reason:'Covered the crossing',seconds:8};
    for(const [i,attempt] of ['first','fixed'].entries())window.dispatchEvent(new CustomEvent('aim-vault-result',{detail:{...rep,rep:i+1,attempt,success:i===1}}));
    for(let i=0;i<100;i++){
      const row=(await s.listAngles()).find(a=>a.cp?.rep?.shareCode===rep.shareCode);
      if(row?.fixed===1)return [row.name,row.first,row.misses,row.clears];
      await new Promise(r=>setTimeout(r,10));
    }`);
  assert.deepEqual(vaultHistory,['Jett · Ascent A · Top of generator',1,1,1]);

  console.log('PASS native kernel fixed-state continuation, varied opponent gating, two-day history, Hush Q/E rep events, persistent bookmark and mixed saved routine');win.destroy();
}
main().then(()=>{server.close();app.exit(0)},e=>{console.error(e);server.close();app.exit(1)});
