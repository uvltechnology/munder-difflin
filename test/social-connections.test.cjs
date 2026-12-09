const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const load = require('./load-ts.cjs');
const mod = fs.existsSync(path.join(__dirname, '../src/main/socialConnections.ts')) ? load('src/main/socialConnections.ts') : {};
function fixture(t, identity = {}) {
  assert.equal(typeof mod.SocialConnectionsService, 'function', 'connection service must exist');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'social-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const secrets = new Map();
  const secretStore = { get: (p, id) => secrets.get(`${p}:${id}`), set: (p, id, v) => secrets.set(`${p}:${id}`, v), remove: (p, id) => secrets.delete(`${p}:${id}`) };
  let now = 100000;
  const service = new mod.SocialConnectionsService({ file: path.join(root, 'connections.json'), secrets: secretStore, now: () => now,
    targets: { facebook: 'https://facebook.com/hint', instagram: 'https://instagram.com/hint', youtube: 'https://youtube.com/@hint', tiktok: 'https://tiktok.com/@hint' },
    verify: async (p) => ({ platformId: 'account-1', name: 'Actual account', accountType: p === 'facebook' ? 'page' : p === 'instagram' ? 'business' : 'channel', scopes: ['publish'], publicPostingEligible: true, ...identity }),
    requiredScopes: () => ['publish'] });
  return { service, secrets, secretStore, root, advance: () => { now += 200000; } };
}
test('four public URL hints never constitute a connection', (t) => {
  const { service } = fixture(t);
  const views = service.list();
  assert.equal(views.length, 4);
  for (const v of views) { assert.equal(v.connectionState, 'not-connected'); assert.equal(v.canPublishPublicly, false); }
});
test('credentials remain unverified until a fresh read-only identity check', async (t) => {
  const { service, secrets } = fixture(t);
  service.storeCredential('youtube', 'account-1', { accessToken: 'SECRET_SENTINEL', expiresAt: 200000 });
  assert.equal(service.list().find(v => v.provider === 'youtube').connectionState, 'unverified');
  const v = await service.test('youtube');
  assert.equal(v.connectionState, 'connected'); assert.equal(v.platformId, 'account-1');
  assert.equal(v.canPublishPublicly, true);
  assert.ok(!JSON.stringify(service.list()).includes('SECRET_SENTINEL'));
  assert.equal(secrets.size, 1);
});
test('missing publish scopes and unsupported account types remain limited', async (t) => {
  const { service } = fixture(t, { scopes: [], accountType: 'personal' });
  service.storeCredential('facebook', 'account-1', { accessToken: 'secret' });
  assert.equal((await service.test('facebook')).connectionState, 'limited');
});
test('wrong provider identity cannot replace the expected account', async (t) => {
  const { service } = fixture(t, { platformId: 'other' });
  service.storeCredential('youtube', 'account-1', { accessToken: 'secret' });
  const v = await service.test('youtube');
  assert.equal(v.platformId, 'account-1'); assert.equal(v.canPublishPublicly, false); assert.equal(v.connectionState, 'limited');
});
test('expired credentials require reconnection and disconnect removes local grant', async (t) => {
  const { service, advance, secrets } = fixture(t);
  service.storeCredential('youtube', 'account-1', { accessToken: 'secret', expiresAt: 200000 });
  advance(); assert.equal((await service.test('youtube')).connectionState, 'needs-reconnection');
  await service.disconnect('youtube'); assert.equal(secrets.size, 0);
  assert.equal(service.list().find(v => v.provider === 'youtube').connectionState, 'not-connected');
});
test('TikTok cannot become publicly publishable from scopes or claimed eligibility', async (t) => {
  const { service } = fixture(t);
  service.storeCredential('tiktok', 'account-1', { accessToken: 'secret' });
  assert.equal((await service.test('tiktok')).canPublishPublicly, false);
});
test('reopening persisted metadata requires a fresh test and errors are sanitized', async (t) => {
  const { service, root, secretStore } = fixture(t);
  service.storeCredential('youtube', 'account-1', { accessToken: 'SECRET_SENTINEL' }); await service.test('youtube');
  const again = new mod.SocialConnectionsService({ file: path.join(root, 'connections.json'), secrets: secretStore, verify: async () => { throw new Error('SECRET_SENTINEL'); } });
  assert.equal(again.list().find(v => v.provider === 'youtube').canPublishPublicly, false);
  const v = await again.test('youtube');
  assert.equal(v.connectionState, 'needs-reconnection'); assert.ok(!JSON.stringify(v).includes('SECRET_SENTINEL'));
});
test('expired Google credentials refresh in main and still require a fresh identity test',async t=>{
  const {root,secretStore}=fixture(t);let verified=0;
  const service=new mod.SocialConnectionsService({file:path.join(root,'refresh.json'),secrets:secretStore,now:()=>3000,
    refresh:async()=>({accessToken:'FRESH_SENTINEL',refreshToken:'REFRESH_SENTINEL',expiresAt:5000}),
    verify:async(p,c)=>{verified++;assert.equal(c.accessToken,'FRESH_SENTINEL');return{platformId:'channel',name:'Actual',accountType:'channel',scopes:[],publicPostingEligible:true};}});
  service.storeCredential('youtube','channel',{accessToken:'EXPIRED_SENTINEL',refreshToken:'REFRESH_SENTINEL',expiresAt:2000});
  const v=await service.test('youtube');assert.equal(v.connectionState,'connected');assert.equal(v.expiresAt,5000);assert.equal(verified,1);assert.ok(!JSON.stringify(v).includes('SENTINEL'));
});
test('refresh failures never disclose provider error payloads',async t=>{
  const {root,secretStore}=fixture(t);const service=new mod.SocialConnectionsService({file:path.join(root,'refresh-fail.json'),secrets:secretStore,now:()=>3000,refresh:async()=>{throw new Error('REFRESH_SENTINEL');},verify:async()=>{throw new Error('must not verify');}});
  service.storeCredential('youtube','channel',{accessToken:'expired',refreshToken:'REFRESH_SENTINEL',expiresAt:2000});
  const v=await service.test('youtube');assert.equal(v.connectionState,'needs-reconnection');assert.ok(!JSON.stringify(v).includes('REFRESH_SENTINEL'));
});
test('an older successful test cannot overwrite a newer failed identity test',async t=>{
  const {root,secretStore}=fixture(t);let firstResolve;let call=0;
  const service=new mod.SocialConnectionsService({file:path.join(root,'concurrent.json'),secrets:secretStore,verify:async()=>{if(++call===1)return await new Promise(r=>{firstResolve=r;});throw new Error('revoked');}});
  service.storeCredential('youtube','channel',{accessToken:'secret'});const earlier=service.test('youtube');await service.test('youtube');
  firstResolve({platformId:'channel',name:'Actual',accountType:'channel',scopes:[],publicPostingEligible:true});await earlier;
  const v=service.list().find(v=>v.provider==='youtube');assert.equal(v.connectionState,'needs-reconnection');assert.equal(v.canPublishPublicly,false);
});
