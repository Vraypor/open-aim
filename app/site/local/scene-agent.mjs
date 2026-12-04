// Each running scene owns its agent override, including in the render worker.
export function setSceneAgent(agent) {
  globalThis.__vaultSceneAgent = agent?.toLowerCase();
}
export function sceneAgent() {
  return globalThis.__vaultSceneAgent ?? globalThis.localStorage?.getItem('aim-agent');
}
