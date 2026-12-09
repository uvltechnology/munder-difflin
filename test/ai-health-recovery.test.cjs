const test=require('node:test'),assert=require('node:assert/strict'),load=require('./load-ts.cjs');
test('a successfully restarted process is not blocked by the prior process exit',()=>{
  const {aiExitHealth}=load('src/shared/aiHealth.ts');
  assert.equal(aiExitHealth(-1073740791,true,100),null);
  assert.deepEqual(aiExitHealth(-1073740791,false,100),{state:'error',detail:'The AI process exited with an error. Open its terminal.',checkedAt:100});
  assert.equal(aiExitHealth(0,false,100),null);
  assert.equal(aiExitHealth(undefined,false,100),null);
});
