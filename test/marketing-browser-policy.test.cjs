const test=require('node:test'),assert=require('node:assert/strict'),load=require('./load-ts.cjs');
test('cached Facebook, Instagram and TikTok browser tools cannot bypass server package approval',async()=>{
 const {browserWorkerRequest}=load('src/main/browserWorker.ts');let calls=0;
 const deps={allowed:()=>true,checked(){},session:{status:()=>({state:'connected',mode:'managed',visible:false,accounts:{}}),tools:()=>[{name:'browser_click',inputSchema:{type:'object'}}],callForProvider:async()=>{calls++;return {};}}};
 for(const provider of ['facebook','instagram','tiktok'])for(const tool of ['browser_click','browser_type','browser_file_upload','browser_fill_form'])for(const wrapped of [true,false]){
  const params=wrapped?{name:'browser_action',arguments:{name:tool,arguments:{}}}:{name:tool,arguments:{}};
  const r=await browserWorkerRequest('lichty',{provider,id:1,method:'tools/call',params},deps);
  assert.equal(r.status,403);assert.match(r.body.error,/server.*Meta|md-marketing/i);
 }
 assert.equal(calls,0);
});
test('fresh employee MCP catalogs keep YouTube and omit API publishing platforms',()=>{
 const {workerMcpServers}=load('src/main/workerMcp.ts');
 const servers=workerMcpServers(process.cwd(),{'browser-session':{enabled:true}},[],{command:'node',args:['facade']});
 assert.equal(servers['munder-social-facebook'],undefined);assert.equal(servers['munder-social-instagram'],undefined);
 assert.equal(servers['munder-social-tiktok'],undefined);assert.ok(servers['munder-social-youtube']);
});
