const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { BrowserSession } = require('./load-ts.cjs')('src/main/browserSession.ts');
async function fixture(t, mode) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'account-dialog-'));
  const trace = path.join(dir, 'trace.jsonl');
  const session = new BrowserSession({ owned: true, launch: () => ({ command: process.execPath, args: [path.join(__dirname, 'fixtures/browser-account-dialog-mcp.cjs')], env: { ...process.env, ACCOUNT_DIALOG_MODE: mode, ACCOUNT_DIALOG_TRACE: trace } }) });
  t.after(async () => { await session.dispose(); fs.rmSync(dir, { recursive: true, force: true }); });
  await session.connect('Default');
  return { session, calls: () => fs.existsSync(trace) ? fs.readFileSync(trace, 'utf8').trim().split('\n').map(JSON.parse) : [] };
}
test('account recheck preserves an open composer instead of navigating away from the draft', async t => {
  const f = await fixture(t, 'composer');
  const state = await f.session.checkAccount('facebook');
  assert.deepEqual(f.calls().filter(x => x.name === 'browser_navigate'), []);
  assert.equal(state.accounts.facebook.state, 'unknown');
  assert.match(state.accounts.facebook.detail, /composer|dialog/i);
  const draft = await f.session.callForProvider('facebook', 'browser_snapshot', {});
  assert.match(draft.content[0].text, /Approved draft/);
});
for (const mode of ['existing-modal', 'navigation-modal']) test('account check retains trusted modal binding: ' + mode, async t => {
  const f = await fixture(t, mode);
  const state = await f.session.checkAccount('facebook');
  assert.equal(state.accounts.facebook.state, 'unknown');
  assert.equal(state.pendingModal?.kind, 'dialog');
  assert.equal(state.pendingModal?.provider, 'facebook');
  const count = f.calls().length;
  await f.session.check();
  assert.equal(f.calls().length, count, 'transport check must leave the pending modal alone');
  await f.session.callForProvider('facebook', 'browser_handle_dialog', { accept: false });
  assert.equal(f.session.status().pendingModal, undefined);
  assert.equal(f.calls().filter(x => x.name === 'browser_handle_dialog').length, 1);
});
test('worker status explains its own modal without exposing owner cancellation authority or other-platform state', async () => {
  const { browserWorkerRequest } = require('./load-ts.cjs')('src/main/browserWorker.ts');
  let provider = 'youtube';
  const deps = { allowed: () => true, checked: () => {}, session: { tools: () => [], status: () => ({ state: 'connected', mode: 'managed', visible: false, accounts: { youtube: { state: 'unknown' } }, pendingModal: { kind: 'dialog', provider, revision: 'owner-only-revision' } }) } };
  const call = async () => {
    const response = await browserWorkerRequest('worker', { id: 1, provider: 'youtube', method: 'tools/call', params: { name: 'browser_session_status' } }, deps);
    return JSON.parse(response.body.result.content[0].text);
  };
  assert.deepEqual((await call()).pendingModal, { kind: 'dialog', provider: 'youtube' });
  assert.doesNotMatch(JSON.stringify(await call()), /owner-only-revision/);
  provider = 'instagram';
  assert.equal((await call()).pendingModal, undefined);
});
test('revocation during account navigation retains owner recovery without letting the worker act', async t => {
  const f = await fixture(t, 'navigation-modal');
  const allowed = () => !f.calls().some(x => x.name === 'browser_navigate');
  const state = await f.session.checkAccount('facebook', allowed);
  assert.equal(state.accounts.facebook.state, 'unknown');
  assert.equal(state.pendingModal?.kind, 'dialog');
  assert.equal(state.pendingModal?.provider, 'facebook');
  assert.ok(state.pendingModal?.revision);
  await assert.rejects(f.session.callForProvider('facebook', 'browser_handle_dialog', { accept: false }, allowed), /withdrawn|access changed/i);
  assert.equal(f.calls().filter(x => x.name === 'browser_handle_dialog').length, 0);
  await f.session.cancelPendingModal(state.pendingModal.revision);
  assert.equal(f.calls().filter(x => x.name === 'browser_handle_dialog').length, 1);
  assert.equal(f.session.status().pendingModal, undefined);
});
