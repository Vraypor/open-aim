import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createVaultRound} from '../app/site/local/vault-round.mjs';

test('all nine route kits agree with the named ability slots in the picker',()=>{
  const clips=JSON.parse(readFileSync(new URL('../app/site/local/vault-ability-clips.json',import.meta.url)));
  assert.equal(Object.keys(clips).length,9);
  const start={x:0,y:0,z:0},landing={x:0,y:0,z:-4},defender={x:0,y:0,z:-8};
  for(const [agent,items] of Object.entries(clips)){
    const round=createVaultRound({vaultEntry:{agent,start,landing,defender,slot:1,title:'Entry',instruction:'',sentinel:'None'}});
    const mapped=round.snapshot().controls.toLowerCase().split(' · ');
    const active=items.filter(i=>i.slot!=='Passive');
    assert.equal(new Set(active.map(i=>i.slot)).size,4,agent);
    for(const {slot,ability,url} of active){
      assert.ok(mapped.some(label=>label.split(' / ')[0]===(slot+' '+ability).toLowerCase()),agent+' '+slot+' '+ability);
      assert.equal(new URL(url).hostname,'cmsassets.rgpub.io');
    }
  }
});
