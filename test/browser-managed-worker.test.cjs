const test = require('node:test');
const assert = require('node:assert/strict');
const { browserWorkerRequest } = require('./load-ts.cjs')('src/main/browserWorker.ts');

function fixture() {
 const state = { visible: true, phase: 'connected', calls: 0 };
 const deps = { allowed: () => true, checked: () => {}, session: {
  status: () => ({ state: state.phase, mode: 'managed', visible: state.visible, accounts: {youtube:{state:'not-checked'}} }),
  tools: () => [{name:'browser_click',inputSchema:{type:'object'}}],
  checkAccount: async () => { state.calls++; },
  callForProvider: async (_provider,_name,_args,allowed) => { assert.equal(allowed(),true); state.calls++; return {content:[{type:'text',text:'ok'}]}; }
 }};
 return {state, request: params => browserWorkerRequest('lichty',{id:1,provider:'youtube',method:'tools/call',params},deps)};
}
test('owner sign-in pauses all employee browser actions and checks while keeping status readable',async()=>{
 const {state,request}=fixture();
 for(const params of [{name:'social_account_check',arguments:{}},{name:'browser_click',arguments:{target:'e1'}},{name:'browser_action',arguments:{name:'browser_click',arguments:{target:'e1'}}}]) {
  const reply=await request(params); assert.equal(reply.body.result.isError,true); assert.match(reply.body.result.content[0].text,/Use in background/);
 }
 assert.equal(state.calls,0);
 const status=await request({name:'browser_session_status',arguments:{}}); assert.equal(JSON.parse(status.body.result.content[0].text).visible,true);
 state.visible=false;
 assert.equal((await request({name:'browser_click',arguments:{target:'e1'}})).body.result.isError,undefined);
 assert.equal(state.calls,1);
});
test('managed transitions pause actions even before the new sign-in window is visible',async()=>{
 const {state,request}=fixture(); state.visible=false; state.phase='connecting';
 const reply=await request({name:'social_account_check',arguments:{}});
 assert.equal(reply.body.result.isError,true); assert.equal(state.calls,0);
});

test('all-staff discovery distinguishes owner sign-in mode without exposing saved browser storage',()=>{
 const {socialMcpDiscovery}=require('./load-ts.cjs')('src/shared/socialDiscovery.ts');
 const result=socialMcpDiscovery({state:'connected',mode:'managed',visible:true,profile:'private-path',accounts:{}},[],()=>false);
 assert.deepEqual(result.transport,{state:'connected',mode:'managed',visible:true});
 assert.doesNotMatch(JSON.stringify(result),/private-path/);
});
