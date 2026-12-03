export const ACTIVE_SETUP = 'entrylab.practice.active.v1';
export const encodeSetup = setup => JSON.stringify(setup, (_, v) =>
  typeof v === 'number' && !Number.isFinite(v) ? { practiceNumber: String(v) } : v);
export const decodeSetup = text => JSON.parse(text, (_, v) =>
  v && typeof v === 'object' && Object.keys(v).length === 1 && 'practiceNumber' in v ? Number(v.practiceNumber) : v);

export function makeVariation(cp, random = Math.random) {
  const delayTicks = 24 + Math.floor(random() * 73);
  return {actorId:cp.actorId, untilTick:cp.tick + delayTicks, delayTicks};
}

// Suppress the selected opponent's behavior, hit geometry and draw visibility
// for the additional wait. Preserve its authored location and other actors.
export function createOpponentWait(spec) {
  if (!spec) return null;
  let hidden = false;
  function gate(actor, tick) {
    if (actor.id !== spec.actorId) return false;
    if (tick >= spec.untilTick) {
      if (hidden) { actor.visible = true; hidden = false; }
      return false;
    }
    if (actor.visible) { actor.visible = false; hidden = true; }
    return hidden;
  }
  return {gate, reset(actors,tick) { hidden=false; for (const actor of actors) gate(actor,tick); }};
}

export function createPracticeCapture() {
  let scene, active, previous, checkpoints, runId, outcome, revision;
  function setup(doc) {
    scene = doc;
    // Exclude the per-round seed and cosmetic model selection from the comparison key.
    let hash=2166136261;
    const basis=JSON.stringify([doc.schemaVersion,doc.environment,doc.blocks,doc.spawners,doc.rules,
      doc.actors.map(a=>[a.id,a.body?.shape,a.body?.headSize,a.body?.bodyWidth,a.behaviors])]);
    for(let i=0;i<basis.length;i++) hash=Math.imul(hash^basis.charCodeAt(i),16777619);
    revision=(hash>>>0).toString(16).padStart(8,'0');
    active = null;
    if (doc.meta.id.startsWith('practice-')) {
      const pending = decodeSetup(localStorage.getItem(ACTIVE_SETUP));
      if (!pending || pending.sceneId !== doc.meta.id) throw Error('Practice checkpoint expired. Open Practice to launch it again.');
      active = pending;
    }
    previous = null;
    checkpoints = [];
    runId = crypto.randomUUID();
    outcome = null;
    return active;
  }

  function observe(snapshot, events, entries, sim) {
    if (active) {
      if (events.some(e => e.kind === 'kill' && e.actorId === active.actorId)) outcome = 'cleared';
      else if (events.some(e => e.kind === 'playerDead')) outcome = 'downed';
      else if (snapshot.tick - active.state.tick >= 128 * (active.seconds ?? 12)) outcome = 'time';
      return;
    }
    // Wave scheduling is external to the kernel save state. Bound custom scene capture costs.
    if (scene.meta.id === 'hush-bind-hookah' || scene.meta.vaultEntry || snapshot.waves || snapshot.actors.length > 64 || checkpoints.length >= 24) return;
    if (previous && entries) {
      for (const entry of entries) {
        const actor = snapshot.actors.find(a => a.id === entry.actorId);
        if (!actor || checkpoints.length >= 24) continue;
        const at = actor.home ?? actor.position;
        const approach = Math.round(Math.atan2(snapshot.player.position.z - at.z, snapshot.player.position.x - at.x) / (Math.PI / 4));
        const angleKey = JSON.stringify([scene.meta.id, actor.spawnerId ?? actor.templateId, Math.round(at.x), Math.round(at.z), (approach + 8) % 8, revision, entry.weapon, entry.mode, entry.rangeBand]);
        checkpoints.push({ angleKey, actorId: actor.id, tick: entry.tick, state: previous, entry, revision });
      }
    }
    if (!previous || snapshot.tick - previous.tick >= 32) previous = structuredClone(sim.saveState());
  }

  return {setup, observe, get outcome() { return outcome; },
    finish() {
      return { version: 1, runId, scene: checkpoints.length ? scene : null, checkpoints,
        sceneId: scene?.meta.id, name: scene?.meta.name, attempt: active?.mode ?? 'first', angleKey: active?.angleKey,
        routineToken: active?.routineToken, outcome: active ? outcome ?? 'ended' : null };
    }};
}
