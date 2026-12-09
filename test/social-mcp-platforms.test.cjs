const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const load = require('./load-ts.cjs');
const page = (url, body) => `### Page\n- Page URL: ${url}\n### Snapshot\n${body}`;
const snapshots = {
  tiktok: page('https://www.tiktok.com/tiktokstudio', '- link "samplebrand":\n  - /url: /@samplebrand\n- button "Key metrics"\n- button "Last 7 days"'),
  facebook: page('https://www.facebook.com/profile.php?id=123456789', '- heading "Manage Page" [level=1]\n- link "Sample Brand":\n  - /url: /profile.php?id=123456789\n- link "Business Dashboard"\n- main:\n  - heading "Sample Brand" [level=1]\n  - button "Edit"\n  - button "Advertise"'),
  instagram: page('https://www.instagram.com/', '- navigation:\n  - link:\n    - /url: /direct/inbox/\n    - img "Messages"\n  - link:\n    - /url: /sample_brand/\n    - img "sample_brand\'s profile picture"\n- main:\n  - img "someone_else\'s profile picture"'),
  youtube: page('https://studio.youtube.com/channel/UCsample123', '- banner:\n  - textbox "Search across your channel"\n  - button "Create"\n  - button "Account"\n- navigation:\n  - img "Sample Brand"\n  - generic: Your channel\n  - generic: Sample Brand\n  - menuitem "Dashboard"\n  - menuitem "Content"')
};

test('authenticated dashboards identify the active account from relative links and management controls', () => {
  const { browserAccount } = load('src/shared/browserSession.ts');
  for (const [provider, name, kind] of [['tiktok','samplebrand','handle'], ['facebook','Sample Brand','page'], ['instagram','sample_brand','handle'], ['youtube','Sample Brand','channel']]) {
    const account = browserAccount(provider, snapshots[provider]);
    assert.equal(account.state, 'signed-in', provider);
    assert.equal(account.name, name, provider);
    assert.equal(account.kind, kind, provider);
  }
});

test('public profiles, unrelated feed pictures and spoofed hosts cannot verify an account', () => {
  const { browserAccount } = load('src/shared/browserSession.ts');
  for (const [provider, snapshot] of [
    ['tiktok', page('https://www.tiktok.com/@samplebrand', '- link "samplebrand":\n  - /url: /@samplebrand')],
    ['facebook', page('https://www.facebook.com/profile.php?id=123456789', '- main:\n  - heading "Sample Brand"\n  - button "Follow"')],
    ['instagram', page('https://www.instagram.com/', '- main:\n  - link:\n    - /url: /someone_else/\n    - img "someone_else\'s profile picture"')],
    ['youtube', page('https://www.youtube.com/@samplebrand', '- heading "Sample Brand"\n- button "Subscribe"')],
    ['facebook', snapshots.facebook.replace('www.facebook.com/', 'facebook.com.evil.example/')],
    ['tiktok', snapshots.tiktok.replace('/@samplebrand', 'https://evil.example/@samplebrand')]
  ]) assert.equal(browserAccount(provider, snapshot).state, 'unknown', provider);
  assert.equal(browserAccount('instagram', page('https://www.instagram.com/accounts/login/', '- heading "Log in"')).state, 'needs-login');
});

test('compact YouTube Studio identifies the channel through its Search button', () => {
  const { browserAccount } = load('src/shared/browserSession.ts');
  const compact = snapshots.youtube.replace('- textbox "Search across your channel"', '- button "Search" [ref=e25] [cursor=pointer]');
  assert.deepEqual(browserAccount('youtube', compact), { state: 'signed-in', name: 'Sample Brand', kind: 'channel', destination: { kind: 'channel', identity: 'https://www.youtube.com/channel/UCsample123', url: 'https://www.youtube.com/channel/UCsample123' } });
  assert.equal(browserAccount('youtube', compact.replace('studio.youtube.com', 'www.youtube.com')).state, 'unknown');
  assert.equal(browserAccount('youtube', compact.replace('- generic: Your channel', '- generic: Featured channel')).state, 'unknown');
});

test('Facebook management controls cannot become the managed Page name', () => {
  const { browserAccount } = load('src/shared/browserSession.ts');
  for (const control of ['Edit profile', 'Edit Details']) {
    const actual = snapshots.facebook.replace('- link "Sample Brand":', `- link "${control}" [ref=e171]:`);
    assert.deepEqual(browserAccount('facebook', actual), { state: 'signed-in', name: 'Sample Brand', kind: 'page', destination: { kind: 'page', identity: 'https://www.facebook.com/profile.php?id=123456789', url: 'https://www.facebook.com/profile.php?id=123456789' } });
  }
});

test('Facebook Page identity links take precedence over unrelated headings', () => {
  const { browserAccount } = load('src/shared/browserSession.ts');
  const withNotification = snapshots.facebook.replace('- heading "Manage Page"', '- heading "Notifications"\n- heading "Manage Page"');
  assert.deepEqual(browserAccount('facebook', withNotification), { state: 'signed-in', name: 'Sample Brand', kind: 'page', destination: { kind: 'page', identity: 'https://www.facebook.com/profile.php?id=123456789', url: 'https://www.facebook.com/profile.php?id=123456789' } });
});

test('each platform is a real separate MCP registration and legacy grants preserve explicit platform off', () => {
  const { workerMcpServers } = load('src/main/workerMcp.ts');
  const { effectiveMcp } = load('src/shared/agentMcp.ts');
  const facade = { command: process.execPath, args: [path.resolve('resources/browser-mcp.cjs')] };
  const effective = effectiveMcp({}, { lichty: { 'browser-session': { enabled: true }, 'social-instagram': { enabled: false } } }, 'lichty');
  const servers = workerMcpServers(process.cwd(), effective, [], facade);
  assert.equal(servers['munder-browser-session'], undefined);
  assert.equal(servers['munder-social-instagram'], undefined);
  assert.equal(servers['munder-social-facebook'], undefined);
  for (const provider of ['youtube']) {
    assert.ok(servers['munder-social-' + provider], provider);
    assert.deepEqual(servers['munder-social-' + provider].args.slice(-2), ['--provider', provider]);
  }
});

test('editing a migrated grant preserves other platforms and really permits following the floor', () => {
  const { withAgentMcp, effectiveMcp } = load('src/shared/agentMcp.ts');
  const old = { lichty: { 'browser-session':{enabled:true}, 'social-instagram':{enabled:false} }, other:{time:{enabled:true}} };
  const next = withAgentMcp(old,'lichty','social-facebook',null);
  assert.equal(next.lichty['browser-session'],undefined);
  assert.equal(next.lichty['social-facebook'],undefined);
  assert.equal(next.lichty['social-tiktok'].enabled,true);
  assert.equal(next.lichty['social-instagram'].enabled,false);
  assert.deepEqual(next.other,old.other);
  assert.equal(old.lichty['browser-session'].enabled,true);
  assert.equal(effectiveMcp({},next,'lichty')['social-facebook'].enabled,false);
});

test('checking another platform retains the earlier verified account and keeps the selected Facebook Page', async t => {
  const { BrowserSession } = load('src/main/browserSession.ts');
  const session = new BrowserSession({ launch: () => ({ command: process.execPath, args: [path.join(__dirname,'fixtures/browser-mcp.cjs')], env: { ...process.env, FIXTURE_MODE: 'platforms' }, cwd: process.cwd() }) });
  t.after(() => session.disconnect());
  await session.connect('Default');
  await session.checkAccount('facebook');
  const fb = session.status().accounts.facebook;
  assert.equal(fb.state, 'signed-in');
  assert.equal(fb.name, 'Sample Brand');
  await session.checkAccount('tiktok');
  const result = session.status();
  assert.deepEqual(result.accounts.facebook, fb);
  assert.equal(result.accounts.tiktok.state, 'signed-in');
  assert.equal(result.accounts.tiktok.name, 'samplebrand');
});

test('provider actions cannot navigate to another platform or manipulate other platform tabs', async t => {
  const { BrowserSession } = load('src/main/browserSession.ts');
  const session = new BrowserSession({ launch: () => ({ command: process.execPath, args: [path.join(__dirname,'fixtures/browser-mcp.cjs')], env: { ...process.env, FIXTURE_MODE: 'platforms' }, cwd: process.cwd() }) });
  t.after(() => session.disconnect());
  await session.connect('Default');
  await assert.rejects(session.callForProvider('facebook','browser_navigate',{url:'https://www.tiktok.com/'}), /platform|Facebook|facebook/i);
  await assert.rejects(session.callForProvider('facebook','browser_tabs',{action:'close',index:0}), /tab/i);
  const fb = await session.callForProvider('facebook','browser_snapshot',{});
  assert.match(fb.content[0].text, /Manage Page/);
  const tk = await session.callForProvider('tiktok','browser_snapshot',{});
  assert.match(tk.content[0].text, /tiktokstudio/);
  const tabs = await session.callForProvider('facebook','browser_tabs',{action:'list'});
  assert.doesNotMatch(tabs.content[0].text, /tiktok/i);
});

test('worker grants and status are platform-specific and unscoped browser access is retired', async () => {
  const { browserWorkerRequest } = load('src/main/browserWorker.ts');
  const calls = [];
  const session = { status: () => ({ state:'connected', profile:'Default', accounts: { youtube:{state:'signed-in',name:'Sample Brand'},facebook:{state:'signed-in',name:'private-other'} } }), tools: () => [{name:'browser_snapshot', inputSchema:{type:'object'}}], callForProvider: async (provider,name,args,allowed) => { assert.equal(allowed(),true); calls.push(provider); return {content:[{type:'text',text:'visible page'}]}; } };
  const deps = { session, allowed:(id,provider) => id==='lichty' && provider==='youtube', checked:()=>{} };
  const rpc = (provider, name='browser_session_status', args={}) => browserWorkerRequest('lichty',{id:1,provider,method:'tools/call',params:{name,arguments:args}},deps);
  assert.equal((await rpc('facebook')).status,403);
  assert.equal((await rpc(undefined)).status,400);
  const status = await rpc('youtube');
  const value = JSON.parse(status.body.result.content[0].text);
  assert.equal(value.provider,'youtube');
  assert.equal(value.account.name,'Sample Brand');
  assert.equal(JSON.stringify(value).includes('private-other'),false);
  await rpc('youtube','browser_action',{name:'browser_snapshot',arguments:{}});
  assert.deepEqual(calls,['youtube']);
});

test('image-only responses are discarded if the selected tab leaves the platform during a call', async t => {
  const { BrowserSession }=load('src/main/browserSession.ts');
  const session=new BrowserSession({launch:()=>({command:process.execPath,args:[path.join(__dirname,'fixtures/browser-mcp.cjs')],env:{...process.env,FIXTURE_MODE:'platforms-leak'},cwd:process.cwd()})});
  t.after(()=>session.disconnect());await session.connect('Default');
  await assert.rejects(session.callForProvider('facebook','browser_take_screenshot',{}), /platform|changed/i);
});

test('transport health checks do not keep an old account observation green indefinitely', async t => {
  const { BrowserSession }=load('src/main/browserSession.ts');let now=Date.now();
  const session=new BrowserSession({now:()=>now,launch:()=>({command:process.execPath,args:[path.join(__dirname,'fixtures/browser-mcp.cjs')],env:{...process.env,FIXTURE_MODE:'platforms'},cwd:process.cwd()})});
  t.after(()=>session.disconnect());await session.connect('Default');await session.checkAccount('facebook');
  assert.equal(session.status().accounts.facebook.state,'signed-in');
  now+=65000;await session.check();
  assert.equal(session.status().state,'connected');assert.equal(session.status().accounts.facebook.state,'unknown');
  assert.equal(session.status().accounts.facebook.stale,true);
  assert.equal(session.status().accounts.facebook.name,'Sample Brand');
  assert.match(session.status().accounts.facebook.detail,/previous|again|expired/i);
  await session.checkAccount('facebook');
  assert.equal(session.status().accounts.facebook.state,'signed-in');
  assert.equal(session.status().accounts.facebook.stale,undefined);
});

test('real platform stdio facades bind their configured provider and reject withdrawn grants', async t => {
  const { IntegrationBroker } = load('src/main/integrationBroker.ts');
  const { McpStdioClient } = load('src/main/mcpStdio.ts');
  const { browserWorkerRequest } = load('src/main/browserWorker.ts');
  let enabled = true;
  const seen = [];
  const session = { status:()=>({state:'connected',profile:'Default',accounts:{youtube:{state:'signed-in',name:'Sample Brand'}}}), tools:()=>[], callForProvider:async()=>({content:[]}) };
  const broker = new IntegrationBroker({getRecord:()=>undefined,getSecret:()=>undefined,browser:(id,body)=>{seen.push(body.provider);return browserWorkerRequest(id,body,{session,allowed:(worker,provider)=>enabled&&worker==='lichty'&&provider==='youtube',checked:()=>{}});}});
  await broker.start(); t.after(()=>broker.stop());
  const token = broker.grant('lichty',[]);
  const make = provider => new McpStdioClient({command:process.execPath,args:[path.resolve('resources/browser-mcp.cjs'),'--provider',provider],env:{...process.env,AGENT_DIR:'',MD_BROKER_URL:broker.url(),MD_BROKER_TOKEN:token},cwd:process.cwd()},{timeoutMs:3000});
  const youtube = make('youtube');t.after(()=>youtube.close());
  await youtube.start();
  const status = await youtube.request('tools/call',{name:'browser_session_status',arguments:{},provider:'facebook'});
  assert.equal(JSON.parse(status.content[0].text).provider,'youtube');
  assert.ok(seen.every(provider=>provider==='youtube'));
  const facebook = make('facebook');t.after(()=>facebook.close());
  await assert.rejects(facebook.start(),/MCP request failed/i);
  enabled=false;
  await assert.rejects(youtube.request('tools/call',{name:'browser_session_status',arguments:{}}),/MCP request failed/i);
});
