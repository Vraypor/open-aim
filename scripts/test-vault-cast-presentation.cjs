// Run with app/node_modules/electron/dist/electron.exe scripts/test-vault-cast-presentation.cjs
const {app,BrowserWindow}=require('electron');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const repo=path.resolve(__dirname,'..'),profile=fs.mkdtempSync(path.join(os.tmpdir(),'vault-fx-test-'));
app.setPath('userData',profile);
const roots=['app/site','base','app'].map(name=>path.join(repo,name));
const server=http.createServer((req,res)=>{
  if(req.url==='/'){res.end('<div class="al-hud" style="position:relative;width:800px;height:450px"></div>');return;}
  const file=roots.map(root=>path.join(root,req.url)).find(f=>fs.existsSync(f)&&fs.statSync(f).isFile());
  if(!file){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',({'.png':'image/png','.wav':'audio/wav','.ogg':'audio/ogg'})[path.extname(file)]||'text/javascript');
  fs.createReadStream(file).pipe(res);
});
async function exercise(){
  const {createVaultCastPresentation}=await import('/local/vault-cast-presentation.mjs');
  const {createHookahHud}=await import('/local/hookah-hud.mjs');
  const {createVaultFlashTrack}=await import('/local/vault-flash-track.mjs');
  const {createVaultWorld}=await import('/local/vault-cast-world.mjs');
  const {Group}=await import('/studio/vendor/three.module.js');
  const ensure=(ok,label)=>{if(!ok)throw Error(label);};
  const {otherKits}=await import('/local/vault-other-kits.mjs');
  const abilities={...otherKits,Hush:['Flashbulb','Displacement','Flow','Suspension'],Neon:['Relay Bolt','Fast Lane','Overdrive']};
  const extra={Raze:['Blast Pack detonate'],Phoenix:['Run It Back return'],Waylay:['Refract recall'],Yoru:['Gatecrash arrival','Dimensional Drift exit']};
  const ctx=new AudioContext(),master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);
  let muted=false,connections=0;
  const bus={settings:()=>({enabled:!muted,volume:1}),ensure:()=>{connections++;return {context:ctx,master};}};
  const frames=new Map();let id=0;
  window.requestAnimationFrame=callback=>{frames.set(++id,callback);return id;};
  window.cancelAnimationFrame=key=>frames.delete(key);
  function paint(){for(const [key,callback] of [...frames]){frames.delete(key);callback(performance.now()+60);}}
  const host=document.querySelector('.al-hud'),fx=createVaultCastPresentation(bus),wait=ms=>new Promise(r=>setTimeout(r,ms));
  let count=0;
  for(const [agent,kit] of Object.entries(abilities)){
    fx.warm(agent);
    for(const kind of [...kit,...extra[agent]??[]]){
      const before=connections;fx.show(host,agent,kind,'cast');paint();await wait(2);
      const canvas=host.querySelector('canvas');
      ensure(canvas,kind+' did not create a canvas');
      const rgba=canvas.getContext('2d').getImageData(0,0,800,450).data;
      ensure(rgba.some((v,i)=>i%4===3&&v>0),kind+' did not draw');
      ensure(connections>before,kind+' skipped audio');
      fx.clear();count++;
    }
  }
  muted=true;const before=connections;
  fx.show(host,'Iso','Undercut','cast');ensure(before===connections,'mute opened game bus');
  fx.selfFlash(host,true);ensure(host.querySelector('div[aria-hidden]'),'self flash missing');
  fx.clear();ensure(!host.children.length,'effects survived teardown');

  muted=false;const hud=createHookahHud(bus);
  const view={agent:'Iso',vault:true,title:'test',rep:1,castId:1,casts:[{id:1,effect:'Double Tap'}],instruction:'test',cue:'test',controls:'Q Undercut'};
  hud.update(view);const once=connections;hud.update(view);ensure(connections===once,'replayed cast');
  hud.update({...view,rep:2});ensure(connections>once,'retry lost first cast');
  hud.update(null);ensure(!host.children.length,'HUD teardown leaked');
  const native=createVaultFlashTrack(),output=[],pack={hasPack:()=>true},visible=()=>true;
  const snapshot={hookah:{vault:true,rep:1,utilityWorld:[]},player:{position:{x:1,y:0,z:0},yaw:.3}};
  for(const [kind,key] of [['Curveball','phx.proj'],['Blindside','yru.light'],['Leer','rey.proj']]){
    output.length=0;snapshot.hookah.utilityWorld=[{kind,stage:'projectile',position:{x:1,y:1,z:1},age:.2}];
    native.append(snapshot,1,pack,output,visible);ensure(output[0]?.sys===key,'wrong flash pack '+kind);
    snapshot.hookah.utilityWorld=[];output.length=0;native.append(snapshot,1.2,pack,output,visible);
    ensure(output[0]?.sys.endsWith(key.startsWith('rey')?'death':'boom'),'missing flash impact');
    native.clear();
  }
  const parent=new Group(),world=createVaultWorld(parent),p={x:0,y:0,z:0};
  const worldState={utilityWorld:[{kind:'Boom Bot',stage:'device',position:p},{kind:'Fakeout',stage:'device',position:p}],
    neonBolt:p,neonPulses:[{position:p,radius:2}],neonWalls:[{start:p,end:{...p,z:10},height:3}],
    overdrive:{active:true,firing:true,beamEnd:{x:1,y:1,z:-9},hit:'head'}};
  world.update(worldState,{...snapshot,tick:24});ensure(parent.children.filter(c=>c.visible).length===7,'missing world objects');
  world.update({},snapshot);ensure(parent.children.every(c=>!c.visible),'world effects survived reset');
  world.dispose();ensure(!parent.children.length,'world mesh leak');
  const {createVaultNeonPose}=await import('/local/vault-cast-viewmodel.mjs');
  const pose=createVaultNeonPose(),neon={highGear:false},n={neon,hookah:{agent:'Neon',rep:1,castId:1,casts:[{effect:'Relay Bolt'}]}};
  ensure(pose(n,5).highGear&&pose(n,5.14).equipAt===5,'Neon failed to raise hands for Relay Bolt');
  ensure(pose(n,6)===neon,'Relay Bolt covered rifle after recovery');
  n.hookah.overdrive={active:true,firing:true};ensure(pose(n,7).equipAt===7,'Overdrive did not equip hands');
  ensure(pose(n,14).equipAt===7,'Overdrive restarted animation during fire');
  n.hookah.overdrive.active=false;ensure(pose(n,19)===neon,'Overdrive did not return rifle');
  await ctx.close();return count;
}
async function main(){
  await app.whenReady();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const win=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false}});
  await win.loadURL('http://127.0.0.1:'+server.address().port);
  const count=await win.webContents.executeJavaScript('('+exercise+')()');
  console.log('PASS '+count+' cast animations and audio routes, retries, mute, teardown, native flash tracks and Neon world geometry');
  win.destroy();
}
main().then(()=>{server.close();app.exit(0);},e=>{console.error(e);server.close();app.exit(1);});
