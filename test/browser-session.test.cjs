const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');const load=require('./load-ts.cjs');
const spec=mode=>({command:process.execPath,args:[path.join(__dirname,'fixtures/browser-mcp.cjs')],env:{...process.env,FIXTURE_MODE:mode,FIXTURE_DELAY:'35'},cwd:process.cwd()});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
test('Connected requires a real browser probe and only visible browser tools are exposed',async t=>{
 const {BrowserSession}=load('src/main/browserSession.ts');const session=new BrowserSession({launch:()=>spec('ok')});t.after(()=>session.disconnect());
 const pending=session.connect('Default');assert.notEqual(session.status().state,'connected');await pending;
 assert.equal(session.status().state,'connected');assert.ok(session.status().checkedAt);assert.deepEqual(session.tools().map(x=>x.name).sort(),['browser_click','browser_navigate','browser_snapshot','browser_tabs']);
 await assert.rejects(session.call('browser_evaluate',{}),/not allowed/);await assert.rejects(session.call('browser_navigate',{url:'javascript:alert(1)'}),/https/);
});
test('browser approval errors cannot produce Connected; disconnect invalidates an in-flight probe',async t=>{
 const {BrowserSession}=load('src/main/browserSession.ts');const session=new BrowserSession({launch:()=>spec('waiting')});t.after(()=>session.disconnect());await session.connect('Default');assert.equal(session.status().state,'waiting');
 const next=new BrowserSession({launch:()=>spec('ok')});t.after(()=>next.disconnect());const p=next.connect('Default');await pause(12);next.disconnect();await p;assert.equal(next.status().state,'disconnected');
});
test('shared browser calls are serialized and account verification comes from visible page identity',async t=>{
 const {BrowserSession}=load('src/main/browserSession.ts');const session=new BrowserSession({launch:()=>spec('ok')});t.after(()=>session.disconnect());await session.connect('Default');
 const results=await Promise.all([session.call('browser_snapshot',{}),session.call('browser_snapshot',{}),session.call('browser_snapshot',{})]);assert.ok(results.every(r=>r.maxActive===1));
 const state=await session.checkAccount('tiktok');assert.equal(state.accounts.tiktok.state,'signed-in');assert.equal(state.accounts.tiktok.name,'logicatechnology');
 session.disconnect();assert.notEqual(session.status().state,'connected');assert.equal(session.status().accounts.tiktok.state,'not-checked');
});
test('transport rejects malformed, oversized, exited and timed-out children',async t=>{
 const {McpStdioClient}=load('src/main/mcpStdio.ts');
 for(const mode of ['malformed','oversized','timeout']){const client=new McpStdioClient(spec(mode),{timeoutMs:80,maxBytes:4096});t.after(()=>client.close());await assert.rejects(client.start());}
 const client=new McpStdioClient(spec('exit'),{timeoutMs:1000});t.after(()=>client.close());await client.start();await assert.rejects(client.request('tools/call',{name:'browser_tabs',arguments:{action:'list'}}),/ended|closed/);
});
test('account evidence expires independently of connected transport; missing prerequisites stay not configured',async t=>{
 const {BrowserSession}=load('src/main/browserSession.ts');let now=Date.now();const session=new BrowserSession({launch:()=>spec('ok'),now:()=>now});t.after(()=>session.disconnect());await session.connect('Default');await session.checkAccount('tiktok');now+=65000;assert.equal(session.status().state,'connected');assert.equal(session.status().accounts.tiktok.stale,true);assert.equal(session.status().accounts.tiktok.name,'logicatechnology');assert.equal(session.status().accounts.tiktok.state,'unknown');
 const missing=new BrowserSession({launch:()=>null});await missing.connect('Default');assert.equal(missing.status().state,'not-configured');assert.match(missing.status().detail,/Playwright/);
});
test('account parser does not mistake a known destination or generic page title for a login',()=>{
 const {browserAccount}=load('src/shared/browserSession.ts');
 assert.equal(browserAccount('tiktok','### Page URL: https://www.tiktok.com/tiktokstudio\nTikTok Studio').state,'unknown');
 assert.equal(browserAccount('tiktok','### Page URL: https://www.tiktok.com/login\nLog in').state,'needs-login');
 assert.equal(browserAccount('tiktok','### Page URL: https://evil.example/\nhttps://www.tiktok.com/@logicatechnology').state,'unknown');
});

test('platform writes invalidate readiness while retaining the last successful account as history', async t => {
 const { BrowserSession } = load('src/main/browserSession.ts');
 const { socialIndicator } = load('src/renderer/src/components/socialStatus.ts');
 const now = Date.parse('2026-12-07T00:00:00.000Z');
 const session = new BrowserSession({ launch: () => spec('platforms'), now: () => now });
 t.after(() => session.disconnect());
 await session.connect('Default');
 await session.checkAccount('facebook');
 await session.checkAccount('tiktok');
 const before = session.status();
 await session.callForProvider('facebook', 'browser_click', { element: 'visible control', ref: 'e1' });
 const after = session.status();
 assert.equal(after.state, 'connected');
 assert.equal(after.accounts.facebook.state, 'unknown');
 assert.equal(after.accounts.facebook.stale, true);
 assert.equal(after.accounts.facebook.name, 'Sample Brand');
 assert.equal(after.accounts.facebook.checkedAt, before.accounts.facebook.checkedAt);
 assert.deepEqual(after.accounts.facebook.destination, before.accounts.facebook.destination);
 assert.deepEqual(after.accounts.tiktok, before.accounts.tiktok);
 after.worker = { name: 'Lichty', granted: true, providers: { facebook: { granted: true } } };
 const indicator = socialIndicator(after, 'facebook', now);
 assert.equal(indicator.readyToPost, false);
 assert.equal(indicator.account.historical, true);
 assert.equal(indicator.lastVerified.checkedAt, '2026-12-07T00:00:00.000Z');
 assert.match(indicator.detail, /Last verified account: Sample Brand/);
});

test('generic browser writes preserve all successful histories but never invent history for unchecked accounts', async t => {
 const { BrowserSession } = load('src/main/browserSession.ts');
 const session = new BrowserSession({ launch: () => spec('platforms') });
 t.after(() => session.disconnect());
 await session.connect('Default');
 await session.checkAccount('facebook');
 await session.checkAccount('tiktok');
 const before = session.status();
 await session.call('browser_click', { element: 'visible control', ref: 'e1' });
 const after = session.status();
 for (const provider of ['facebook', 'tiktok']) {
   assert.equal(after.accounts[provider].state, 'unknown');
   assert.equal(after.accounts[provider].stale, true);
   assert.equal(after.accounts[provider].name, before.accounts[provider].name);
   assert.equal(after.accounts[provider].checkedAt, before.accounts[provider].checkedAt);
 }
 assert.deepEqual(after.accounts.instagram, { state: 'not-checked' });
 session.disconnect();
 assert.deepEqual(session.status().accounts.facebook, { state: 'not-checked' });
 assert.deepEqual(session.status().accounts.tiktok, { state: 'not-checked' });
});

test('rechecking retains history while pending then replaces it with a genuinely new account observation', async t => {
 const { BrowserSession } = load('src/main/browserSession.ts');
 const { socialIndicator } = load('src/renderer/src/components/socialStatus.ts');
 let now = Date.parse('2026-12-07T00:00:00.000Z');
 const changes = [];
 const session = new BrowserSession({ launch: () => spec('platforms'), now: () => now, changed: () => changes.push(session.status()) });
 t.after(() => session.disconnect());
 await session.connect('Default');
 await session.checkAccount('facebook');
 changes.length = 0;
 now += 1000;
 const refreshed = await session.checkAccount('facebook');
 const pending = changes.find(value => value.accounts.facebook.state === 'unknown');
 assert.ok(pending, 'account is invalidated during the explicit recheck');
 assert.equal(pending.accounts.facebook.stale, true);
 assert.equal(pending.accounts.facebook.name, 'Sample Brand');
 assert.equal(pending.accounts.facebook.checkedAt, '2026-12-07T00:00:00.000Z');
 assert.equal(refreshed.accounts.facebook.state, 'signed-in');
 assert.equal(refreshed.accounts.facebook.stale, undefined);
 assert.equal(refreshed.accounts.facebook.checkedAt, '2026-12-07T00:00:01.000Z');
 await session.callForProvider('facebook', 'browser_navigate', { url: 'https://www.facebook.com/login' });
 const login = await session.checkAccount('facebook');
 assert.equal(login.accounts.facebook.state, 'needs-login');
 assert.equal(login.accounts.facebook.stale, undefined);
 assert.equal(login.accounts.facebook.name, undefined);
 const indicator = socialIndicator(login, 'facebook', now);
 assert.equal(indicator.readyToPost, false);
 assert.equal(indicator.lastVerified.checkedAt, undefined);
 session.forgetAccount('facebook');
 assert.deepEqual(session.status().accounts.facebook, { state: 'not-checked' });
});
