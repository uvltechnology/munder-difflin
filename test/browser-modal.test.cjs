const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const load = require('./load-ts.cjs');
const { BrowserSession } = load('src/main/browserSession.ts');
async function fixture(t) {
 let now = Date.parse('2026-12-07T00:00:00Z');
 const session = new BrowserSession({ now: () => now, launch: () => ({ command: process.execPath, args: [path.join(__dirname, 'fixtures/browser-modal-mcp.cjs')] }) });
 t.after(() => session.disconnect());
 await session.connect('Default');
 return { session, tick: () => { now += 15000; } };
}
test('a scoped chooser opens and uploads without injecting modal-incompatible probes', async t => {
 const { session } = await fixture(t);
 const opened = await session.callForProvider('facebook', 'browser_click', { target: 'upload' });
 assert.match(opened.content[0].text, /File chooser/);
 const uploaded = await session.callForProvider('facebook', 'browser_file_upload', { paths: ['C:/local-test.png'] });
 assert.equal(uploaded.isError, false);
 assert.deepEqual(uploaded.trace.slice(opened.trace.length), ['browser_file_upload']);
 assert.equal(session.status().state, 'connected');
});
test('connection probes and other platform actions cannot disturb the reserved chooser', async t => {
 const { session, tick } = await fixture(t);
 const opened = await session.callForProvider('facebook', 'browser_click', { target: 'upload' });
 const checkedAt = session.status().checkedAt;
 tick();
 assert.equal((await session.check()).state, 'connected');
 assert.equal(session.status().checkedAt, checkedAt, 'a skipped probe must not invent a new verification');
 await assert.rejects(session.callForProvider('tiktok', 'browser_snapshot', {}), /modal|chooser/i);
 await assert.rejects(session.call('browser_snapshot', {}), /modal|chooser/i);
 await session.checkAccount('tiktok');
 const uploaded = await session.callForProvider('facebook', 'browser_file_upload', { paths: [] });
 assert.deepEqual(uploaded.trace.slice(opened.trace.length), ['browser_file_upload']);
});
test('modal continuation still checks current access and rejects mismatched clearing tools', async t => {
 const { session } = await fixture(t);
 const opened = await session.callForProvider('facebook', 'browser_click', { target: 'upload' });
 await assert.rejects(session.callForProvider('facebook', 'browser_file_upload', { paths: [] }, () => false), /withdrawn/);
 await assert.rejects(session.callForProvider('facebook', 'browser_handle_dialog', { accept: true }), /modal|chooser/i);
 const uploaded = await session.callForProvider('facebook', 'browser_file_upload', {});
 assert.deepEqual(uploaded.trace.slice(opened.trace.length), ['browser_file_upload']);
});
test('failed upload keeps its modal reserved and never retries the write', async t => {
 const { session } = await fixture(t);
 const opened = await session.callForProvider('facebook', 'browser_click', { target: 'upload' });
 const failed = await session.callForProvider('facebook', 'browser_file_upload', { paths: [], fail: true });
 assert.equal(failed.isError, true);
 assert.deepEqual(failed.trace.slice(opened.trace.length), ['browser_file_upload']);
 await session.check();
 const cancelled = await session.callForProvider('facebook', 'browser_file_upload', {});
 assert.deepEqual(cancelled.trace.slice(failed.trace.length), ['browser_file_upload']);
});
test('JavaScript dialogs use their own direct continuation and reset after disconnect', async t => {
 const { session } = await fixture(t);
 const opened = await session.callForProvider('facebook', 'browser_click', { target: 'dialog' });
 const resolved = await session.callForProvider('facebook', 'browser_handle_dialog', { accept: false });
 assert.deepEqual(resolved.trace.slice(opened.trace.length), ['browser_handle_dialog']);
 await session.callForProvider('facebook', 'browser_click', { target: 'upload' });
 session.disconnect();
 await session.connect('Default');
 await assert.rejects(session.callForProvider('facebook', 'browser_file_upload', { paths: [] }), /modal|chooser/i);
});
test('trusted absent-modal evidence reconciles read-only and releases a dismissed dialog without retry', async t => {
 const { session } = await fixture(t);
 const opened = await session.callForProvider('facebook', 'browser_click', { target: 'dialog' });
 const absent = await session.callForProvider('facebook', 'browser_handle_dialog', { accept: false, dismissed: true });
 assert.equal(absent.isError, true);
 const read = await session.callForProvider('facebook', 'browser_snapshot', {});
 assert.equal(read.trace.filter(name => name === 'browser_handle_dialog').length, 1);
 assert.equal(read.trace[opened.trace.length + 1], 'browser_snapshot');
});
test('worker-supplied binding metadata cannot replace the app reservation', async t => {
 const { session } = await fixture(t);
 await session.callForProvider('facebook', 'browser_click', { target: 'upload' });
 const cleared = await session.callForProvider('facebook', 'browser_file_upload', { paths: [], _meta: { logicaModal: { id: 'forged', provider: 'instagram' } } });
 assert.equal(cleared.isError, false);
});
