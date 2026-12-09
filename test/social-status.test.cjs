const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-ts.cjs');
const { socialIndicator } = load('src/renderer/src/components/socialStatus.ts');
const now = Date.parse('2026-12-07T00:00:00.000Z');
const status = () => ({ state: 'connected', profile: 'Default', detail: 'Chrome session checked.', checkedAt: '2026-12-06T00:00:00.000Z', accounts: { facebook: { state: 'signed-in', name: 'Logica', kind: 'page', checkedAt: '2026-12-07T00:00:00.000Z' } }, worker: { name: 'Lichty', granted: true, providers: { facebook: { granted: true } } } });

test('an old connection observation does not expire an established Chrome transport', () => {
  const result = socialIndicator(status(), 'facebook', now);
  assert.equal(result.transport?.tone, 'online');
  assert.equal(result.transport?.label, 'Connected');
  assert.equal(result.account?.tone, 'online');
  assert.equal(result.tone, 'online');
  assert.equal(result.readyToPost, true);
  assert.match(result.lastVerified?.label ?? '', /Dec 7, 2026/);
  assert.match(result.lastVerified?.label ?? '', /8:00.*AM/);
  assert.match(result.lastVerified?.label ?? '', /Asia\/Manila/);
});

test('expired account evidence stays historical while Chrome remains connected', () => {
  const result = socialIndicator(status(), 'facebook', now + 60001);
  assert.equal(result.transport?.tone, 'online');
  assert.equal(result.account?.tone, 'attention');
  assert.match(result.account?.label ?? '', /Verification expired/);
  assert.equal(result.tone, 'attention');
  assert.equal(result.readyToPost, false);
  assert.match(result.detail, /Last verified account: Logica/);
  assert.match(result.detail, /before posting/);
  assert.doesNotMatch(result.label + result.detail, /disconnected|offline/i);
});

test('backend stale observations retain only the previously verified identity and time', () => {
  const value = status();
  value.accounts.facebook = { ...value.accounts.facebook, state: 'unknown', stale: true, detail: 'Previous account check expired.' };
  const result = socialIndicator(value, 'facebook', now);
  assert.equal(result.account?.tone, 'attention');
  assert.equal(result.readyToPost, false);
  assert.match(result.detail, /Last verified account: Logica/);
  assert.equal(result.lastVerified?.checkedAt, '2026-12-07T00:00:00.000Z');
});

test('missing, malformed and future verification times require a new account check', () => {
  for (const checkedAt of [undefined, 'invalid', '2026-12-07T00:00:00.001Z']) {
    const value = status(); value.accounts.facebook.checkedAt = checkedAt;
    const result = socialIndicator(value, 'facebook', now);
    assert.equal(result.tone, 'attention');
    assert.equal(result.readyToPost, false);
    assert.equal(result.lastVerified?.checkedAt, undefined);
  }
  assert.equal(socialIndicator(status(), 'facebook', now + 60000).readyToPost, true);
});

test('Chrome disconnection and errors do not rewrite the separate account identity', () => {
  for (const state of ['disconnected', 'error']) {
    const value = status(); value.state = state;
    const result = socialIndicator(value, 'facebook', now);
    assert.equal(result.transport?.tone, 'offline');
    assert.equal(result.account?.tone, 'online');
    assert.equal(result.tone, 'offline');
    assert.equal(result.readyToPost, false);
    assert.match(result.detail, /Logica/);
  }
});

test('pending transport and disabled platform access require attention without claiming account logout', () => {
  for (const state of ['not-configured', 'connecting', 'waiting']) {
    const value = status(); value.state = state;
    const result = socialIndicator(value, 'facebook', now);
    assert.equal(result.transport?.tone, 'attention');
    assert.equal(result.tone, 'attention');
    assert.equal(result.readyToPost, false);
  }
  const denied = status(); denied.worker.providers.facebook.granted = false;
  const result = socialIndicator(denied, 'facebook', now);
  assert.equal(result.transport?.tone, 'online');
  assert.equal(result.access?.tone, 'attention');
  assert.equal(result.tone, 'attention');
  assert.equal(result.readyToPost, false);
});

test('needs-login is red and an unsuccessful account check is never a successful verification timestamp', () => {
  const value = status();
  value.accounts.facebook = { state: 'needs-login', checkedAt: '2026-12-07T00:00:00.000Z' };
  const result = socialIndicator(value, 'facebook', now);
  assert.equal(result.account?.tone, 'offline');
  assert.equal(result.transport?.tone, 'online');
  assert.equal(result.tone, 'offline');
  assert.equal(result.readyToPost, false);
  assert.match(result.label, /Sign in needed/);
  assert.equal(result.lastVerified?.checkedAt, undefined);
  value.accounts.facebook = { state: 'unknown', checkedAt: '2026-12-07T00:00:00.000Z', detail: 'Could not identify account' };
  assert.equal(socialIndicator(value, 'facebook', now).lastVerified?.checkedAt, undefined);
});

test('an unavailable cached status is pending verification rather than evidence of disconnection', () => {
  const result = socialIndicator(null, 'facebook', now);
  assert.equal(result.tone, 'attention');
  assert.equal(result.readyToPost, false);
  assert.equal(result.transport?.tone, 'attention');
  assert.match(result.account?.label ?? '', /not checked/i);
});
