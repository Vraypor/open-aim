const test = require('node:test');
const assert = require('node:assert/strict');
const {validate, tune} = require('../app/challenge-settings');
const scene = {sceneHash:'original',doc:JSON.stringify({actors:[{body:{shape:'humanoid'},behaviors:[{kind:'shooter',reaction:[1,2],engage:'stop'}]}],rules:{healOnKill:true}})};
test('separate bot overrides keep records and source scene isolated',()=>{
  const config = validate({reactionMin:150,reactionMax:220,aimError:0,heal:'off',engage:'move'});
  const actual = tune(scene, config);
  const doc=JSON.parse(actual.doc);
  assert.deepEqual(doc.actors[0].behaviors[0],{kind:'shooter',reaction:[.15,.22],engage:'move',aimErrorDeg:0});
  assert.equal(doc.rules.healOnKill,false);
  assert.equal(JSON.parse(scene.doc).rules.healOnKill,true);
  assert.notEqual(actual.sceneHash,scene.sceneHash);
  assert.equal(tune(scene,{}),scene);
  assert.notEqual(tune(scene,{aimError:3}).sceneHash,actual.sceneHash);
});
test('reaction bounds and unsupported behavior values are rejected',()=>{
  for(const bad of [{reactionMin:200},{reactionMin:400,reactionMax:300},{aimError:Infinity},{engage:'unknown'}])assert.throws(()=>validate(bad));
});
