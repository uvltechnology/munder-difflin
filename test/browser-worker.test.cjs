const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');const load=require('./load-ts.cjs');
test('browser broker resolves capability identity and never trusts a supplied actor',async t=>{
 const {IntegrationBroker}=load('src/main/integrationBroker.ts');const seen=[];
 const b=new IntegrationBroker({getRecord:()=>undefined,getSecret:()=>undefined,browser:async(worker,body)=>{seen.push(worker);return {status:worker==='lichty'?200:403,body:{worker}};}});await b.start();t.after(()=>b.stop());
 const send=token=>fetch(b.url()+'/browser/mcp',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({actorId:'lichty',method:'tools/list',id:1})});
 assert.equal((await send('fake')).status,401);assert.equal((await send(b.grant('other',[]))).status,403);assert.equal((await send(b.grant('lichty',[]))).status,200);assert.deepEqual(seen,['other','lichty']);
 assert.equal((await fetch(b.url()+'/social/publish',{method:'POST',headers:{authorization:'Bearer '+b.grant('lichty',[])}})).status,404);
});
test('selected MCP assembly keeps write consent explicit and shared browser needs its bundled facade',()=>{
 const {workerMcpServers,geminiMcpSettings}=load('src/main/workerMcp.ts');
 const no=workerMcpServers(process.cwd(),{},[],undefined);assert.equal(no['munder-browser-session'],undefined);
 const facade={command:process.execPath,args:[path.resolve('resources/browser-mcp.cjs')]};
 const yes=workerMcpServers(process.cwd(),{'browser-session':{enabled:true}},[],facade);assert.equal(yes['munder-browser-session'],undefined);assert.deepEqual(yes['munder-social-youtube'],{...facade,args:[...facade.args,'--provider','youtube']});
 const settings={hooks:{AfterAgent:['keep']},security:{auth:{selectedType:'api-key'}},mcpServers:{existing:{command:'existing'}}};
 const next=geminiMcpSettings(settings,yes);assert.deepEqual(next.hooks,settings.hooks);assert.deepEqual(next.security,settings.security);assert.equal(next.mcpServers.existing.command,'existing');assert.equal(next.mcpServers['munder-social-youtube'].command,process.execPath);assert.equal(settings.mcpServers['munder-social-youtube'],undefined);
});
test('worker facade denies ungranted calls and exposes no code or network tool',async()=>{
 const {browserWorkerRequest}=load('src/main/browserWorker.ts');const calls=[];const s={status:()=>({state:'connected',accounts:{youtube:{state:'not-checked'}}}),tools:()=>[{name:'browser_tabs',inputSchema:{type:'object',properties:{action:{type:'string'}},required:['action']}}],callForProvider:async(p,n,a,allowed)=>{assert.equal(p,'youtube');assert.equal(allowed(),true);calls.push(n);return {content:[{type:'text',text:'page'}]};}};
 const deps={session:s,allowed:id=>id==='lichty',checked:()=>{}};
 assert.equal((await browserWorkerRequest('other',{id:1,provider:'youtube',method:'tools/list'},deps)).status,403);
 const denied=await browserWorkerRequest('lichty',{id:1,provider:'youtube',method:'tools/call',params:{name:'browser_action',arguments:{name:'browser_evaluate',arguments:{}}}},deps);assert.equal(denied.body.error.code,-32602);
 const ok=await browserWorkerRequest('lichty',{id:1,provider:'youtube',method:'tools/call',params:{name:'browser_action',arguments:{name:'browser_tabs',arguments:{action:'list'}}}},deps);assert.equal(ok.status,200);assert.deepEqual(calls,['browser_tabs']);
});

function directFixture() {
 const { browserWorkerRequest } = load('src/main/browserWorker.ts');
 const inputSchema = { type: 'object', properties: { target: { type: 'string', description: 'Bare snapshot target' }, modifiers: { type: 'array', items: { enum: ['Alt', 'Control'] } } }, required: ['target'], additionalProperties: false };
 const state = {
  connected: true, granted: true, calls: [], checked: 0,
  catalog: [
   { name: 'browser_click', description: 'Click a visible control.', inputSchema },
   { name: 'browser_file_upload', description: 'Upload through an open chooser.', inputSchema: { type: 'object', properties: { chooser: { type: 'string' }, files: { type: 'array', items: { type: 'string' } } }, required: ['chooser', 'files'], additionalProperties: false } },
   { name: 'browser_fill_form', description: 'Fill visible fields.', inputSchema: { type: 'object', properties: { fields: { type: 'array', items: { type: 'object', properties: { target: { type: 'string' }, value: { type: 'string' } }, required: ['target', 'value'], additionalProperties: false } } }, required: ['fields'] } },
   { name: 'browser_wait_for', description: 'Wait for visible text.', inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'], additionalProperties: false } },
   { name: 'browser_tabs', description: 'Manage tabs.', inputSchema: { type: 'object', properties: { action: { enum: ['list', 'select', 'close'] }, index: { type: 'number' } }, required: ['action'] } },
   { name: 'browser_evaluate', inputSchema: { type: 'object' } },
   { name: 'browser_network_requests', inputSchema: { type: 'object' } }
  ]
 };
 const deps = {
  session: {
   status: () => ({ state: state.connected ? 'connected' : 'disconnected', profile: 'Default', detail: '', accounts: { youtube: { state: 'not-checked' }, instagram: { state: 'not-checked' }, youtube: { state: 'not-checked' }, youtube: { state: 'not-checked' } } }),
   tools: () => state.catalog,
   callForProvider: async (provider, name, args, allowed) => {
    state.calls.push({ provider, name, args, allowed: allowed() });
    state.onCall?.();
    return { content: [{ type: 'text', text: `${provider}:${name}:visible page` }] };
   },
   checkAccount: async () => deps.session.status()
  },
  allowed: (worker, provider) => state.granted && worker === 'lichty' && provider === 'youtube',
  checked: () => { state.checked++; }
 };
 return { state, request: (method, params) => browserWorkerRequest('lichty', { id: 7, provider: 'youtube', method, params }, deps) };
}

test('connected workers advertise exact upstream schemas while keeping tabs list-only and hidden tools absent', async () => {
 const { state, request } = directFixture();
 const listed = (await request('tools/list')).body.result.tools;
 assert.deepEqual(listed.slice(0, 3).map(tool => tool.name), ['browser_session_status', 'social_account_check', 'browser_action']);
 for (const name of ['browser_click', 'browser_file_upload', 'browser_fill_form', 'browser_wait_for']) {
  const exposed = listed.find(tool => tool.name === name);
  assert.ok(exposed, `${name} should be a directly callable MCP tool`);
  assert.deepEqual(exposed.inputSchema, state.catalog.find(tool => tool.name === name).inputSchema);
 }
 assert.deepEqual(listed.find(tool => tool.name === 'browser_tabs').inputSchema, { type: 'object', properties: { action: { const: 'list' } }, required: ['action'], additionalProperties: false });
 assert.equal(listed.some(tool => tool.name === 'browser_evaluate' || tool.name === 'browser_network_requests'), false);
 assert.match(listed.find(tool => tool.name === 'browser_click').description, /fresh.*snapshot/i);
 assert.match(listed.find(tool => tool.name === 'browser_click').description, /bare/i);
 const available = JSON.parse((await request('tools/call', { name: 'browser_session_status', arguments: {} })).body.result.content[0].text).availableTools;
 assert.deepEqual(available, listed.slice(3));
});

test('direct upstream calls preserve exact arguments and use the existing provider-scoped authorization route', async () => {
 const { state, request } = directFixture();
 for (const [name, args] of [
  ['browser_click', { target: 'e83', modifiers: ['Control'] }],
  ['browser_file_upload', { chooser: 'upload-1', files: ['C:/approved/video.mp4'] }],
  ['browser_fill_form', { fields: [{ target: 'e84', value: 'Approved caption' }] }],
  ['browser_wait_for', { text: 'Upload complete' }]
 ]) {
  const response = await request('tools/call', { name, arguments: args });
  assert.equal(response.body.result?.content[0].text, `youtube:${name}:visible page`);
  const call = state.calls.at(-1);
  assert.deepEqual(call, { provider: 'youtube', name, args, allowed: true });
  assert.equal(call.args, args, 'the facade must not rename, wrap or synthesize arguments');
 }
 assert.equal(state.checked, 4);
});

test('direct and legacy tab calls cannot select tabs or accept extra index arguments', async () => {
 const { state, request } = directFixture();
 for (const args of [{ action: 'select', index: 1 }, { action: 'list', index: 1 }]) {
  for (const params of [{ name: 'browser_tabs', arguments: args }, { name: 'browser_action', arguments: { name: 'browser_tabs', arguments: args } }]) {
   const response = await request('tools/call', params);
   assert.equal(response.body.error?.code, -32602);
  }
 }
 assert.equal(state.calls.length, 0);
 const response = await request('tools/call', { name: 'browser_tabs', arguments: { action: 'list' } });
 assert.equal(response.body.result?.content[0].text, 'youtube:browser_tabs:visible page');
 assert.deepEqual(state.calls[0].args, { action: 'list' });
});

test('current catalog membership and connected transport gate both direct tools and the compatible wrapper', async () => {
 const { state, request } = directFixture();
 await request('tools/list');
 state.catalog = state.catalog.filter(tool => tool.name !== 'browser_click');
 for (const name of ['browser_click', 'browser_type', 'browser_evaluate']) {
  assert.equal((await request('tools/call', { name, arguments: { target: 'e83' } })).body.error?.code, -32602);
  assert.equal((await request('tools/call', { name: 'browser_action', arguments: { name, arguments: { target: 'e83' } } })).body.error?.code, -32602);
 }
 state.connected = false;
 assert.deepEqual((await request('tools/list')).body.result.tools.map(tool => tool.name), ['browser_session_status', 'social_account_check', 'browser_action']);
 assert.equal((await request('tools/call', { name: 'browser_wait_for', arguments: { text: 'Ready' } })).body.error?.code, -32602);
 state.connected = true; state.catalog = [];
 assert.equal((await request('tools/list')).body.result.tools.length, 3);
 assert.equal(state.calls.length, 0);
});

test('withdrawn grants reject direct calls and cannot disclose a result completed after withdrawal', async () => {
 const { state, request } = directFixture();
 await request('tools/list');
 state.granted = false;
 assert.equal((await request('tools/call', { name: 'browser_click', arguments: { target: 'e83' } })).status, 403);
 assert.equal(state.calls.length, 0);
 state.granted = true;
 state.onCall = () => { state.granted = false; };
 const response = await request('tools/call', { name: 'browser_click', arguments: { target: 'e83' } });
 assert.equal(response.status, 403);
 assert.equal(JSON.stringify(response).includes('visible page'), false);
 assert.equal(state.checked, 0);
});
