const crypto = require('node:crypto');
const enemyRank = require('./enemy-rank.js');
const weapons = new Set(['vandal','phantom','guardian','bulldog','classic','ghost','sheriff','operator','marshal']);

// Temporary lobby entry with its own record identity.
let current = null;
function prepare(doc, mode, key, options={}) {
  if (!doc?.meta || !doc.rules || !Array.isArray(doc.actors) || !Array.isArray(doc.spawners) ||
      !['fixed', 'varied','drill'].includes(mode) || typeof key !== 'string') throw Error('Invalid practice setup.');
  if (mode === 'drill') {
    if (doc.meta.vaultEntry) throw Error('Vault entries use authored equipment. Choose Inherit for weapon and rank.');
    if (doc.meta.id === 'hush-bind-hookah') throw Error('Hush uses authored equipment and timing. Choose Inherit for both settings.');
    if (options.weapon && !weapons.has(options.weapon)) throw Error('Unknown weapon.');
    if (options.rank && (!enemyRank.isRank(options.rank) || !enemyRank.info({doc}).eligible)) throw Error('This drill does not support the selected enemy rank.');
    if (options.rank) doc=enemyRank.sceneWithRank({doc,name:doc.meta.name},options.rank).doc;
    if (options.weapon) doc={...doc,rules:{...doc.rules,weapon:options.weapon}};
  }
  const code = crypto.createHash('sha256').update(JSON.stringify(['entrylab-practice', key, mode, options.weapon,options.rank])).digest('hex').slice(0, 16);
  const sceneId = (mode === 'drill' ? options.weapon ? 'routine-loadout-' : 'routine-' : 'practice-') + code;
  const name = (mode === 'drill' ? 'Routine · ' : mode === 'fixed' ? 'Fixed retry · ' : 'Varied retry · ') + String(doc.meta.name).slice(0, 80);
  const sceneDoc = {...doc, meta: {...doc.meta, id: sceneId, name}};
  const text = JSON.stringify(sceneDoc);
  if (Buffer.byteLength(text) > 2 * 1024 * 1024) throw Error('This scene exceeds the practice size limit.');
  const item = {sceneKey:sceneId, shareCode:code, name, mapId:doc.environment?.map, type:'aim',
    description:'Saved encounter practice', sort:99, status:1, docBytes:Buffer.byteLength(text), createTime:'', updateTime:''};
  current = {item, scene:{...item, schemaVersion:2, sceneHash:crypto.createHash('sha256').update(text).digest('hex').slice(0,16), doc:text}};
  return {sceneId, code};
}
module.exports = {prepare, entry: () => current};
