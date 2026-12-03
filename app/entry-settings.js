(() => {
  if (window.__entrySettings) return;
  window.__entrySettings = true;
  const read = key => {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  };
  const limits = () => read("entry-frame-limits") || {};
  let lobby = false;
  let focused = document.hasFocus();
  function background() { return document.hidden || !focused; }
  function cap() {
    return (background() ? current.background : lobby ? current.lobby : 0) || 0;
  }
  let current = limits();
  // Only delay page animation requests made while the user has selected a cap.
  // Negative tickets keep delayed requests distinct from native cancellation IDs.
  const raf = window.requestAnimationFrame.bind(window);
  const cancel = window.cancelAnimationFrame.bind(window);
  const pending = new Map();
  let ticket = 0, wake = 0, frame = 0, last = -Infinity;
  function flush(at) {
    frame = 0; last = at;
    for (const id of [...pending.keys()]) {
      const fn = pending.get(id);
      if (!fn) continue;
      pending.delete(id);
      try { fn(at); } catch (error) { reportError(error); }
    }
    schedule();
  }
  function schedule() {
    if (!pending.size || wake || frame) return;
    const fps = cap();
    const delay = fps ? last + 1000 / fps - performance.now() : 0;
    if (delay > 1) wake = setTimeout(() => { wake = 0; frame = raf(flush); }, delay);
    else frame = raf(flush);
  }
  function refresh() {
    clearTimeout(wake); wake = 0;
    schedule();
    window.dispatchEvent(new CustomEvent("entry-frame-cap", {detail: background() ? current.background || 0 : 0}));
  }
  window.requestAnimationFrame = fn => {
    if (!cap()) return raf(fn);
    pending.set(--ticket, fn); schedule(); return ticket;
  };
  window.cancelAnimationFrame = id => id < 0 ? pending.delete(id) : cancel(id);
  window.addEventListener("focus", () => { focused = true; refresh(); });
  window.addEventListener("blur", () => { focused = false; refresh(); });
  document.addEventListener("visibilitychange", refresh);

  function add(parent, tag, text) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    parent.append(el);
    return el;
  }
  let calibration=false, previous=0, samples=[];
  function resetCalibration() { samples=[]; previous=0; }
  window.addEventListener("entry-calibration-scene",e=>{calibration=e.detail===true;resetCalibration();});
  window.__entryCalibrationFrame=(at,running)=>{
    if (!calibration) return;
    if (!running) {
      if (samples.length && samples.reduce((a,b)=>a+b,0)>15000) {
        const sorted=samples.slice().sort((a,b)=>a-b);
        const video=window.__aimVideoSettings?.read?.() || {};
        const result={when:new Date().toLocaleString(),median:sorted[Math.floor(sorted.length/2)],p99:sorted[Math.floor(sorted.length*.99)],frames:sorted.length,mode:video.frameMode,fps:video.maxFps,scale:video.renderScale};
        const history=read("entry-calibration-history") || [];
        localStorage.setItem("entry-calibration-history",JSON.stringify([...history.slice(-5),result]));
      }
      resetCalibration(); return;
    }
    if (previous>0 && at>previous) samples.push(at-previous);
    previous=at;
  };
  async function open(button) {
    if (document.querySelector("#entry-settings")) return;
    const dialog = add(document.body, "dialog");
    dialog.id = "entry-settings";
    Object.assign(dialog.style, {background:"#14202a", color:"#edf4f5", border:"1px solid #526471", borderRadius:"10px", padding:"24px", width:"min(620px,90vw)", maxHeight:"85vh", overflowY:"auto", font:"15px system-ui"});
    dialog.addEventListener("close", () => { dialog.remove(); button.focus(); }, {once:true});
    const close = add(dialog, "button", "Close"); close.style.float = "right"; close.onclick = () => dialog.close();
    add(dialog, "h2", "Practice settings");
    dialog.showModal();
    const display = window.__aimVideoSettings?.read?.() || {};
    const saved = read("al-display-settings-v1") || {};
    const monitors = window.aimDesktop?.displays || [];
    const monitor = monitors.find(m => m.current) || monitors.find(m => m.primary);
    const sens = Number(localStorage.getItem("al-sensitivity-v1")) || 0.4;
    const dpi = Number(localStorage.getItem("es-mouse-dpi"));
    const table = add(dialog,"dl"); Object.assign(table.style,{display:"grid",gridTemplateColumns:"1fr 2fr",gap:"6px"});
    function row(name,value) { add(table,"dt",name); add(table,"dd",String(value)).style.margin = "0"; }
    row("Sensitivity",sens);
    row("cm per 360°",dpi > 0 ? (360 * 2.54 / (dpi * sens * .07)).toFixed(2) + " at " + dpi + " DPI" : "Enter mouse DPI in Sens tools");
    row("ADS / scope", (saved.adsSensitivity ?? display.adsSensitivity ?? 1) + " / " + (saved.scopedSensitivity ?? display.scopedSensitivity ?? 1));
    row("Resolution / aspect", (saved.resolution || display.resolution || "Display default") + " / " + (saved.aspectMethod || display.aspectMethod || "Trainer default"));
    row("Frame mode", display.frameMode === "refresh" ? "Match display" : display.maxFps ? display.maxFps + " FPS" : display.frameMode || "Trainer default");
    row("Display refresh",monitor?.hz ? monitor.hz + " Hz" : "Unavailable");
    row("Smooth aim",localStorage.getItem("aim-smooth-aim-v1") === "on" ? "On" : "Off");
    row("Crosshair",localStorage.getItem("al-crosshair-v1") || "Trainer default");
    const bindings = read("al-keybinds-v1") || {};
    for (const [action, defaults] of Object.entries({fire:["Mouse0"], ads:["Mouse2"], jump:["Space"], walk:["ShiftLeft","ShiftRight"], crouch:["ControlLeft","ControlRight"]})) row(action,(bindings[action] || defaults).filter(Boolean).join(" / ") || "Unbound");
    const history = read("entry-last-import");
    const info = add(dialog,"details"); add(info,"summary","Last settings import");
    if (history) {
      add(info,"p","Imported: " + history.imported.join(", "));
      add(info,"p","Other fields retained their trainer values. Skipped entries: " + history.skipped);
      for (const warning of history.warnings) add(info,"p",warning);
    } else add(info,"p","No import report saved yet.");
    const bench=add(dialog,"details");add(bench,"summary","Calibration and frame comparisons");
    add(bench,"p","Play Ascent calibration and frame comparison. Measure one full mouse turn against a wall detail. For frame comparisons, repeat the 20-second drill with the same view and one setting changed.");
    for(const r of (read("entry-calibration-history") || []).slice().reverse()){
      add(bench,"p",r.when+" · median "+r.median.toFixed(2)+" ms · 99th percentile "+r.p99.toFixed(2)+" ms · "+r.frames+" frames · "+(r.mode || "default")+" / "+(r.fps || "display")+" / scale "+(r.scale || 1));
    }
    const form = add(dialog,"form");
    add(form,"h3","Frame limits");
    const fields = {};
    function field(key,label,choices,initial,min,max,step) {
      const line=add(form,"label",label+" ");Object.assign(line.style,{display:"flex",alignItems:"center",justifyContent:"space-between",margin:"6px 0"});
      const input=add(line,choices ? "select" : "input"); fields[key]=input;
      if (choices) for(const [value,name] of choices) add(input,"option",name).value=value;
      else { input.type="number"; input.min=min; input.max=max; input.step=step; input.placeholder="Use preset"; }
      input.value=initial ?? ""; return input;
    }
    const options=[["0","Uncapped"],["15","15 FPS"],["30","30 FPS"],["60","60 FPS"]];
    field("lobby","Lobby",options,current.lobby || 0);field("background","Background",options,current.background || 0);
    field("frames","Capture first-person shot frames",[["off","Off"],["on","On · first 48 available frames"]],localStorage.getItem("entry-shot-frames") || "off");
    add(form,"h3","Bot overrides");
    add(form,"p","Applies to the next local drill. Blank fields use the drill or rank preset.");
    const status=add(dialog,"p");status.setAttribute("role","status");
    let challenge;
    try { challenge=await (await fetch("/api/local/challenge")).json(); } catch { status.textContent="Could not load bot settings."; return; }
    if(!dialog.isConnected) return;
    for(const [key,label,max,step] of [["reactionMin","Fastest reaction (ms)",5000,1],["reactionMax","Slowest reaction (ms)",5000,1],["aimError","Aim error (degrees)",45,.01]]) field(key,label,null,challenge[key],0,max,step);
    const preset=["","Use preset"];
    field("engage","While firing",[preset,["stop","Stop"],["move","Keep moving"]],challenge.engage);
    field("heal","HP refill on kill",[preset,["on","Full refill"],["off","Off"]],challenge.heal);
    field("death","Player death",[preset,["endRound","End round"],["continue","Continue"]],challenge.death);
    const save=add(form,"button","Save");save.type="submit";
    form.onsubmit=async e=>{
      e.preventDefault();save.disabled=true;
      try {
        const values={};
        for(const key of ["reactionMin","reactionMax","aimError","engage","heal","death"]){
          const input=fields[key]; if(input.value!=="") values[key]=input.type==="number"?input.valueAsNumber:input.value;
        }
        const response=await fetch("/api/local/challenge?"+new URLSearchParams({options:JSON.stringify(values)}),{method:"POST",headers:{"X-Aim-Local":"1"}});
        const result=await response.json(); if(!response.ok||result.error) throw Error(result.error || "Save failed");
        localStorage.setItem("entry-shot-frames",fields.frames.value);
        window.__aimWorkerStorageEvent?.("entry-shot-frames");
        current={lobby:Number(fields.lobby.value),background:Number(fields.background.value)};
        localStorage.setItem("entry-frame-limits",JSON.stringify(current)); refresh();status.textContent="Settings saved.";
      } catch(error){status.textContent=error.message;} finally {save.disabled=false;}
    };
  }
  function mount() {
    const nextLobby = !!document.querySelector(".hall-root") && !document.querySelector(".al-aimlab-root");
    if (nextLobby !== lobby) {lobby = nextLobby; refresh();}
    for (const bar of document.querySelectorAll(".st-searchrow,.sd-searchrow")) {
      if (bar.querySelector(".entry-settings-button")) continue;
      const b=add(bar,"button","Practice settings"); b.className="hall-dialog-btn entry-settings-button"; b.onclick=()=>open(b);
    }
  }
  let queued=false;
  function changed(){if(queued)return;queued=true;setTimeout(()=>{queued=false;mount();},80);}
  (window.__aimWatchPage || ((fn,options)=>new MutationObserver(fn).observe(document.body,options)))(changed,{subtree:true,childList:true});
  document.addEventListener("pointerlockchange",()=>{ if(document.pointerLockElement){lobby=false;refresh();}else changed(); });
  mount();
})();
