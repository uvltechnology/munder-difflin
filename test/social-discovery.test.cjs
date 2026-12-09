const test = require('node:test'), assert = require('node:assert/strict');
const load = require('./load-ts.cjs');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');

test('all staff discover social MCP independently of empty legacy integrations without acquiring browser grants', async t => {
  const { IntegrationBroker } = load('src/main/integrationBroker.ts');
  const directory = { transport: { state: 'connected' }, platforms: [{ provider: 'facebook', workers: [{ id: 'lichty', name: 'Lichty' }] }] };
  const broker = new IntegrationBroker({ getRecord: () => undefined, getSecret: () => undefined, socialStatus: () => directory,
    browser: async () => ({ status: 403, body: { error: 'not granted' } }) });
  await broker.start(); t.after(() => broker.stop());
  const headers = { authorization: 'Bearer ' + broker.grant('ceo', []) };
  const list = await (await fetch(broker.url() + '/integrations', { headers })).json();
  assert.deepEqual(list.integrations, []);
  assert.deepEqual(list.socialMcp, directory);
  const reply = await fetch(broker.url() + '/social/status', { headers });
  assert.equal(reply.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await reply.json(), { ...directory, selection: { state: 'needs-destination', providers: [] } });
  assert.equal((await fetch(broker.url() + '/social/status')).status, 401);
  assert.equal((await fetch(broker.url() + '/social/status', { method: 'POST', headers })).status, 405);
  assert.equal((await fetch(broker.url() + '/browser/mcp', { method: 'POST', headers, body: '{}' })).status, 403);
});

test('destination selection never broadens explicit platforms or silently drops part of all', () => {
  const { socialDestinations } = load('src/shared/socialDiscovery.ts');
  assert.deepEqual(socialDestinations(), { state: 'needs-destination', providers: [] });
  assert.deepEqual(socialDestinations('FB'), { state: 'selected', providers: ['facebook'] });
  assert.deepEqual(socialDestinations('IG, TikTok'), { state: 'selected', providers: ['instagram', 'tiktok'] });
  assert.deepEqual(socialDestinations('lahat'), { state: 'selected', providers: ['facebook', 'instagram', 'tiktok', 'youtube'] });
  for (const value of ['all except fb', 'not facebook', 'fb,bluesky', 'all,fb', 'constructor', '__proto__', 'fb,constructor', 'ig,__proto__']) {
    assert.equal(socialDestinations(value).state, 'needs-destination', value);
    assert.deepEqual(socialDestinations(value).providers, []);
  }
});

test('discovery projects fresh evidence and real assignees without secrets or archived workers', () => {
  const { socialMcpDiscovery } = load('src/shared/socialDiscovery.ts');
  const status = { state: 'connected', profile: 'Default', checkedAt: '2026-12-07T00:00:00Z', token: 'NEVER', detail: 'NEVER', accounts: {
    facebook: { state: 'signed-in', name: 'Logica', kind: 'page', checkedAt: '2026-12-07T00:00:00Z', token: 'NEVER' },
    youtube: { state: 'unknown', stale: true, name: 'Old channel', checkedAt: '2026-12-06T23:58:00Z', kind: 'channel' }
  } };
  const members = [{ id: 'actual-lichty', name: 'Lichty' }, { id: 'archived', name: 'Old', archived: true }];
  const result = socialMcpDiscovery(status, members, () => true, id => id === 'actual-lichty');
  const fb = result.platforms.find(p => p.provider === 'facebook');
  assert.deepEqual(fb.workers, [{ id: 'actual-lichty', name: 'Lichty' }]);
  assert.equal(fb.browserEvidence.state, 'signed-in');
  assert.equal(result.platforms.find(p => p.provider === 'youtube').account.stale, true);
  const yt = result.platforms.find(p => p.provider === 'youtube');
  assert.equal(yt.account.state, 'unknown', 'historical success must not paint current status green');
  assert.deepEqual(yt.lastVerification, { state: 'signed-in', name: 'Old channel', kind: 'channel', checkedAt: '2026-12-06T23:58:00Z' });
  assert.equal(socialMcpDiscovery({ ...status, accounts: { ...status.accounts, youtube: { state: 'unknown', checkedAt: '2026-12-07T00:00:00Z' } } }, members, () => true).platforms.find(p => p.provider === 'youtube').lastVerification, undefined, 'failed checks must not become historical successes');
  assert.doesNotMatch(JSON.stringify(result), /NEVER|archived/);
  assert.equal(socialMcpDiscovery({ ...status, state: 'disconnected' }, members, () => true).platforms[0].browserEvidence.state, 'not-checked');
});

test('API destinations cannot advertise retired browser tools despite retained grants', () => {
  const { socialMcpDiscovery } = load('src/shared/socialDiscovery.ts');
  const workers=[{id:'lichty',name:'Lichty'},{id:'other',name:'Other'}];
  const result=socialMcpDiscovery({state:'connected',accounts:{}},workers,()=>true,id=>id==='lichty');
  for(const p of result.platforms.filter(p=>p.provider!=='youtube')){
    assert.equal(p.route,'server-api');assert.equal(p.server,null);assert.equal(p.tool,'md-marketing');assert.deepEqual(p.workers.map(w=>w.id),['lichty']);assert.doesNotMatch(p.nextStep,/browser_session_status|social_account_check/);
  }
  const yt=result.platforms.find(p=>p.provider==='youtube');assert.equal(yt.route,'browser-mcp');assert.equal(yt.server,'munder-social-youtube');assert.equal(yt.workers.length,2);
  assert.equal(socialMcpDiscovery({state:'disconnected'},workers,()=>true).platforms[2].workers.length,0,'retained browser grants cannot create API publishing authority');
  const {OFFICE_WORKFLOW_MD}=load('src/shared/officeRoles.ts');assert.doesNotMatch(OFFICE_WORKFLOW_MD,/selected TikTok\/YouTube browser/);assert.match(OFFICE_WORKFLOW_MD,/For Facebook\/Instagram\/TikTok, Lichty uses md-marketing/);
});

test('every office role learns discovery, delegation and exact destination scope', () => {
  const { officeRoleBrief, OFFICE_ROLES, OFFICE_WORKFLOW_MD } = load('src/shared/officeRoles.ts');
  for (const role of OFFICE_ROLES) assert.match(officeRoleBrief({ name: role.name }), /md-social/, role.name);
  assert.match(OFFICE_WORKFLOW_MD, /all.*Facebook.*Instagram.*TikTok.*YouTube/);
  assert.match(OFFICE_WORKFLOW_MD, /FB.*only Facebook/);
  assert.match(OFFICE_WORKFLOW_MD, /humanQA/);
});

test('actual session expiry preserves a dated successful observation without treating it as current readiness', async t => {
  const { BrowserSession } = load('src/main/browserSession.ts');
  const { socialMcpDiscovery } = load('src/shared/socialDiscovery.ts');
  let now = Date.now();
  const session = new BrowserSession({ now: () => now, launch: () => ({ command: process.execPath, args: [path.join(__dirname, 'fixtures/browser-mcp.cjs')], cwd: process.cwd(), env: { ...process.env, FIXTURE_MODE: 'platforms' } }) });
  t.after(() => session.disconnect());
  await session.connect('Default'); await session.checkAccount('facebook');
  const observed = session.status().accounts.facebook;
  assert.equal(observed.state, 'signed-in');
  now += 61000; await session.check();
  const result = socialMcpDiscovery(session.status(), [{ id: 'lichty', name: 'Lichty' }], () => true).platforms.find(p => p.provider === 'facebook');
  assert.equal(result.browserEvidence.state, 'unknown'); assert.equal(result.browserEvidence.stale, true);
  assert.equal(result.lastVerification.checkedAt, observed.checkedAt);
  assert.equal(result.lastVerification.name, observed.name);
  session.disconnect();
  assert.equal(socialMcpDiscovery(session.status(), [], () => false).platforms.find(p => p.provider === 'facebook').lastVerification, undefined);
});

test('actual md-social script uses the current worker file after a broker restart and never prints its capability', async t => {
  const { IntegrationBroker } = load('src/main/integrationBroker.ts');
  const { MD_SOCIAL_SCRIPT } = load('src/shared/mdSocialScript.ts');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'logica-social-directory-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const script = path.join(folder, 'md-social.cjs'); fs.writeFileSync(script, MD_SOCIAL_SCRIPT);
  const {socialMcpDiscovery}=load('src/shared/socialDiscovery.ts');let paired=true;
  const b = new IntegrationBroker({ getRecord: () => undefined, getSecret: () => undefined, socialStatus: () => socialMcpDiscovery({state:'connected',accounts:{}},[{id:'lichty',name:'Lichty'}],()=>true,id=>id==='lichty'),marketing:async()=>paired?({source:'Logica server - Meta and TikTok APIs',meta:{state:'verified',facebook:{id:'999',name:'Logica',postingPermission:true}},tiktok:{state:'authorized',postingReady:true},scopes:['marketing:execute']}):({source:'Logica server - Meta and TikTok APIs',scopes:[],postingTool:'Pair Marketing separately; Sales read-only cannot publish.'}) });
  await b.start(); t.after(() => b.stop());
  const token = b.grant('regular-worker', []);
  fs.writeFileSync(path.join(folder, '.broker'), JSON.stringify({ url: b.url(), token }));
  const run = extra => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...extra], { env: { ...process.env, AGENT_DIR: folder, MD_BROKER_URL: 'http://127.0.0.1:1', MD_BROKER_TOKEN: 'OLD' }, windowsHide: true });
    let out = '', err = ''; child.stdout.on('data', c => out += c); child.stderr.on('data', c => err += c);
    child.on('error', reject); child.on('close', code => resolve({ code, out, err }));
  });
  const result = await run(['--destination', 'fb']);
  assert.equal(result.code, 0, result.err);
  assert.deepEqual(JSON.parse(result.out).selection, { state: 'selected', providers: ['facebook'] });
  assert.equal(JSON.parse(result.out).metaApi.meta.facebook.name,'Logica','the discovery command must show the server API alongside browser evidence');
  assert.equal(JSON.parse(result.out).platforms.find(p=>p.provider==='tiktok').route,'server-api');
  assert.equal(JSON.parse(result.out).metaApi.tiktok.postingReady,true);
  paired=false;const unpaired=JSON.parse((await run(['--destination','tiktok'])).out);assert.equal(unpaired.platforms.find(p=>p.provider==='tiktok').server,null);assert.match(unpaired.metaApi.postingTool,/Pair Marketing/);assert.deepEqual(unpaired.metaApi.scopes,[]);
  assert.ok(!result.out.includes(token)); assert.ok(!result.err.includes(token));
  const invalid = await run(['--destination']); assert.equal(invalid.code, 1);
});
