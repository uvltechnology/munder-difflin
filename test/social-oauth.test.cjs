const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path'); const load = require('./load-ts.cjs');
const mod = fs.existsSync(path.join(__dirname, '../src/main/socialOAuth.ts')) ? load('src/main/socialOAuth.ts') : {};
function fixture() {
  assert.equal(typeof mod.SocialOAuth, 'function', 'official OAuth transactions must exist');
  let now = 1000, saves = [], exchanges = [];
  const flow = new mod.SocialOAuth({ now: () => now, callbackReady: p => p === 'youtube',
    exchange: async (p, code, setup, verifier) => { exchanges.push({ p, code, setup, verifier }); return { accessToken: 'SECRET_SENTINEL' }; },
    verify: async () => ({ platformId: 'channel-1' }), save: async (p, id, c) => { saves.push({ p, id, c }); return { provider: p, platformId: id }; } });
  const setup = { clientId: 'desktop-client', expectedAccountId: 'channel-1', redirectUri: 'http://127.0.0.1:32123/callback' };
  return { flow, setup, saves, exchanges, expire: () => { now += 300001; } };
}
function callback(start, extra = '') { const u = new URL(start.authorizationUrl); return `${u.searchParams.get('redirect_uri')}?state=${u.searchParams.get('state')}&code=code${extra}`; }
test('missing app setup never creates a synthetic login URL', async () => {
  const { flow } = fixture(); const r = await flow.start('youtube', {});
  assert.ok(r.setupRequired.includes('Desktop OAuth client ID')); assert.equal(r.authorizationUrl, undefined);
});
test('official Google login uses unpredictable state and S256 PKCE with one-time exchange', async () => {
  const { flow, setup, saves, exchanges } = fixture();
  const a = await flow.start('youtube', setup), b = await flow.start('youtube', setup);
  const u = new URL(b.authorizationUrl); assert.equal(u.origin, 'https://accounts.google.com');
  assert.equal(u.searchParams.get('code_challenge_method'), 'S256'); assert.ok(u.searchParams.get('state').length >= 43);
  assert.notEqual(new URL(a.authorizationUrl).searchParams.get('state'), u.searchParams.get('state'));
  await flow.complete(b.transactionId, 'youtube', callback(b)); assert.equal(saves.length, 1); assert.ok(exchanges[0].verifier.length >= 43);
  await assert.rejects(flow.complete(b.transactionId, 'youtube', callback(b)), /Authorization/); assert.equal(saves.length, 1);
  await assert.rejects(flow.complete(a.transactionId, 'youtube', callback(a)), /Authorization/);
});
for (const [name, mutate] of [
  ['cross-provider', (s,u) => ['facebook', u]], ['wrong redirect', (s,u) => ['youtube', u.replace('32123','32124')]],
  ['wrong state', (s,u) => ['youtube', u.replace('state=', 'state=wrong')]], ['denied', (s,u) => ['youtube', u.replace('code=code','error=access_denied')]],
  ['oversized', (s,u) => ['youtube', u + 'x'.repeat(9000)]], ['duplicate code', (s,u) => ['youtube', u + '&code=other']]
]) test(`${name} callback saves no credentials`, async () => {
  const { flow, setup, saves } = fixture(); const s = await flow.start('youtube', setup); const [p,u] = mutate(s,callback(s));
  await assert.rejects(flow.complete(s.transactionId,p,u)); assert.equal(saves.length,0);
});
test('expired or cancelled transactions cannot save a credential', async () => {
  const { flow, setup, expire, saves } = fixture(); const s = await flow.start('youtube',setup); expire();
  await assert.rejects(flow.complete(s.transactionId,'youtube',callback(s))); assert.equal(saves.length,0);
  const next = await flow.start('youtube',setup); flow.cancel('youtube'); await assert.rejects(flow.complete(next.transactionId,'youtube',callback(next)));
});
test('Meta needs an actual registered HTTPS callback receiver and TikTok is blocked', async () => {
  const { flow } = fixture();
  const r = await flow.start('facebook', { clientId: 'app', expectedAccountId: '123', redirectUri: 'https://example.org/callback', graphVersion: 'v27.0' });
  assert.ok(r.setupRequired.some(x => x.includes('callback receiver'))); assert.equal(r.authorizationUrl, undefined);
  assert.ok((await flow.start('tiktok', {})).setupRequired.some(x => x.includes('eligible')));
});
test('identity mismatch after exchange never persists tokens', async () => {
  const { flow, setup, saves } = fixture(); const s = await flow.start('youtube',{...setup,expectedAccountId:'wrong'});
  await assert.rejects(flow.complete(s.transactionId,'youtube',callback(s))); assert.equal(saves.length,0);
});
