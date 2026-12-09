const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-ts.cjs');
const { createBrowserStatusStore } = load('src/renderer/src/hooks/browserStatusStore.ts');
const status = (state = 'connected') => ({ state, profile: 'Default', detail: '', accounts: { facebook: { state: 'not-checked' }, instagram: { state: 'not-checked' }, tiktok: { state: 'not-checked' }, youtube: { state: 'not-checked' } } });

test('header, settings and posting subscribers share one cached-status read and stop polling when closed', async () => {
  let reads = 0;
  const connected = status();
  const store = createBrowserStatusStore(async () => { reads++; return connected; }, 10);
  assert.equal(reads, 0);
  let firstUpdates = 0, secondUpdates = 0;
  const first = store.subscribe(() => firstUpdates++);
  const second = store.subscribe(() => secondUpdates++);
  await store.refresh();
  assert.equal(reads, 1);
  assert.equal(store.getSnapshot().status, connected);
  assert.equal(firstUpdates, 1);
  assert.equal(secondUpdates, 1);
  first(); second();
  await new Promise(resolve => setTimeout(resolve, 25));
  assert.equal(reads, 1);
});

test('a completed explicit account action cannot be overwritten by an earlier status poll', async () => {
  let resolveRead;
  const store = createBrowserStatusStore(() => new Promise(resolve => { resolveRead = resolve; }));
  const reading = store.refresh();
  const updated = status();
  updated.accounts.facebook = { state: 'signed-in', name: 'Owner approved page', checkedAt: '2026-12-07T00:00:00.000Z' };
  store.updateStatus(updated);
  resolveRead(status('disconnected'));
  await reading;
  assert.equal(store.getSnapshot().status, updated);
  assert.equal(store.getSnapshot().error, '');
});

test('a failed cached read clears current readiness and a later read recovers it', async () => {
  let failed = false;
  const connected = status();
  const store = createBrowserStatusStore(async () => { if (failed) throw new Error('IPC unavailable'); return connected; });
  await store.refresh();
  assert.equal(store.getSnapshot().status, connected);
  failed = true;
  assert.equal(await store.refresh(), null);
  assert.equal(store.getSnapshot().status, null);
  assert.match(store.getSnapshot().error, /status is unavailable/i);
  failed = false;
  await store.refresh();
  assert.equal(store.getSnapshot().status, connected);
  assert.equal(store.getSnapshot().error, '');
});
