"use strict";
const { createHash } = require("node:crypto");

function validate(value) {
  const out = {};
  for (const [key, low, high] of [["reactionMin", 0, 5000], ["reactionMax", 0, 5000], ["aimError", 0, 45]]) {
    if (value[key] == null) continue;
    if (!Number.isFinite(value[key]) || value[key] < low || value[key] > high) throw Error("Invalid " + key);
    out[key] = value[key];
  }
  if ((out.reactionMin == null) !== (out.reactionMax == null) || out.reactionMin > out.reactionMax)
    throw Error("Enter both reaction times, fastest first.");
  for (const [key, choices] of Object.entries({heal:["on","off"], engage:["stop","move"], death:["endRound","continue"]})) {
    if (!value[key]) continue;
    if (!choices.includes(value[key])) throw Error("Invalid " + key);
    out[key] = value[key];
  }
  return out;
}

function tune(scene, tuning) {
  if (!Object.keys(tuning).length) return scene;
  const doc = typeof scene.doc === "string" ? JSON.parse(scene.doc) : structuredClone(scene.doc);
  if (!doc?.actors?.some(a => a?.body?.shape === "humanoid")) return scene;
  for (const actor of doc.actors) for (const b of actor.behaviors || []) {
    if (b.kind !== "shooter") continue;
    if (tuning.reactionMin != null) b.reaction = [tuning.reactionMin / 1000, tuning.reactionMax / 1000];
    if (tuning.aimError != null) b.aimErrorDeg = tuning.aimError;
    if (tuning.engage) b.engage = tuning.engage;
  }
  doc.rules ||= {};
  if (tuning.heal) {
    doc.rules.healOnKill = tuning.heal === "on";
    delete doc.rules.healAmount;
  }
  if (tuning.death === "endRound") doc.rules.playerDeath = "endRound";
  if (tuning.death === "continue") delete doc.rules.playerDeath;
  const text = JSON.stringify(doc);
  const hash = createHash("sha256").update(JSON.stringify(tuning)).digest("hex").slice(0, 16);
  return {...scene, doc: typeof scene.doc === "string" ? text : doc, docBytes: Buffer.byteLength(text), sceneHash: (scene.sceneHash || "scene") + "-practice-" + hash};
}
module.exports = {validate, tune};
