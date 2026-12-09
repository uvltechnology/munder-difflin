const test=require('node:test');const assert=require('node:assert/strict');const load=require('./load-ts.cjs');
test('explicit crash recovery resumes the same identity and clears crashed state only after a successful spawn',async()=>{
  const {restartCrashedAgent}=load('src/renderer/src/hooks/restartCrashedAgent.ts');const agent={id:'sumeragi',name:'Sumeragi',cwd:'D:/Office',ptyId:'pty-sumeragi',terminalGeneration:3,exit:{verdict:'crashed',exitCode:-1}};let patch,options;
  const deps={recipe:async()=>({provider:'claude'}),respawn:async(a,r,o)=>{assert.equal(a.id,agent.id);options=o;return {outcome:'respawned',ptyId:'pty-sumeragi',cwd:agent.cwd};},update:(id,p)=>{assert.equal(id,agent.id);patch=p;}};
  await restartCrashedAgent(agent,deps);assert.equal(options.resume,true);assert.equal(patch.exit,undefined);assert.equal(patch.terminalGeneration,4);assert.equal(patch.ptyId,agent.ptyId);
  patch=null;await assert.rejects(restartCrashedAgent(agent,{...deps,respawn:async()=>({outcome:'failed',error:'CLI missing'})}),/CLI missing/);assert.equal(patch,null);
});
