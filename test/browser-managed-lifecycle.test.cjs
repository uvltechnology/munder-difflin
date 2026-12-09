const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const load = require('./load-ts.cjs');
const { BrowserSession } = load('src/main/browserSession.ts');
const { McpStdioClient } = load('src/main/mcpStdio.ts');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

// Real stdio child, with controllable completion and a durable event log. The
// assertions catch lost writes, premature shutdown and overlapping profile use.
const fixtureSource = String.raw`
const fs = require('node:fs');
const log = name => fs.appendFileSync(process.env.EVENTS, name + '\n');
const url = 'https://www.facebook.com/profile.php?id=123456789';
let modal = null, modalNumber = 0;
log('start');
const input = require('node:readline').createInterface({ input: process.stdin });
input.on('line', async line => {
 const m = JSON.parse(line);
 if (m.id === undefined) return;
 const send = result => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }) + '\n');
 if (m.method === 'initialize') return send({ protocolVersion: '2024-11-05', capabilities: {}, serverInfo: { name: 'lifecycle', version: '1' } });
 if (m.method === 'tools/list') {
   if (process.env.CATALOG_HOLD === '1') { log('catalog-pending'); while (!fs.existsSync(process.env.RELEASE)) await new Promise(resolve => setTimeout(resolve, 10)); }
   return send({ tools: ['browser_tabs', 'browser_snapshot', 'browser_click', 'browser_file_upload', 'browser_handle_dialog', 'browser_close'].map(name => ({ name, inputSchema: { type: 'object' } })) });
 }
 const { name, arguments: args } = m.params;
 log(name);
 if (args?.protocolFail) return process.stdout.write('not-json\n');
 const result = (text, isError = false) => send({ content: [{ type: 'text', text }], isError, _meta: { logicaModalVersion: 1, logicaModal: modal } });
 if (name === 'browser_close') {
   if (fs.existsSync(process.env.MODAL_RELEASE)) modal = null;
   if (modal || process.env.CLOSE_FAIL === '1' && !fs.existsSync(process.env.RELEASE)) return result('Browser close refused', true);
   return result('Closed');
 }
 if (name === 'browser_tabs') return result('- 0: (current) Fixture (' + url + ')');
 if (name === 'browser_file_upload' || name === 'browser_handle_dialog') {
   if (args.hold) { log('clear-pending'); while (!fs.existsSync(process.env.RELEASE)) await new Promise(resolve => setTimeout(resolve, 10)); }
   if (modal && fs.existsSync(process.env.REPLACE_MODAL)) { fs.unlinkSync(process.env.REPLACE_MODAL); modal = { ...modal, id: 'replacement-' + (++modalNumber) }; }
   if (!modal || modal.tool !== name || args._meta?.logicaModal?.id !== modal.id) return result('Reserved modal changed', true);
   log('clear:' + JSON.stringify(args));
   modal = null;
 }
 if (name === 'browser_click') {
   if (args.hold) { log('write-start'); while (!fs.existsSync(process.env.RELEASE)) await new Promise(resolve => setTimeout(resolve, 10)); log('write-end'); }
   if (args.modal) modal = { id: 'modal-' + (++modalNumber), tool: args.dialog ? 'browser_handle_dialog' : 'browser_file_upload', url };
 }
 return result(modal ? '### Modal state\n- [File chooser]' : '### Page URL: ' + url);
});
input.on('close', () => { log('eof'); setTimeout(() => { log('exit'); process.exit(0); }, 50); });
`;

async function fixture(t, options = {}) {
 const root = fs.mkdtempSync(path.join(os.tmpdir(), 'logica-lifecycle-'));
 const script = path.join(root, 'fixture.cjs'), events = path.join(root, 'events'), release = path.join(root, 'release'), modalRelease = path.join(root, 'modal-release'), replaceModal = path.join(root, 'replace-modal');
 fs.writeFileSync(script, fixtureSource);
 const spec = { command: process.execPath, args: [script], env: { ...process.env, EVENTS: events, RELEASE: release, MODAL_RELEASE: modalRelease, REPLACE_MODAL: replaceModal, CLOSE_FAIL: options.closeFail ? '1' : '0', CATALOG_HOLD: options.catalogHold ? '1' : '0' } };
 const session = new BrowserSession({ owned: options.owned !== false, launch: options.launch ? () => options.launch(spec) : () => spec });
 t.after(async () => {
   fs.writeFileSync(release, 'release'); fs.writeFileSync(modalRelease, 'owner resolved modal');
   if (typeof session.dispose === 'function') await session.dispose();
   else {
     for (;;) {
       try { await session.shutdown(); break; }
       catch (error) {
         if (/operation.*progress/i.test(String(error))) { await pause(25); continue; }
         if (/chooser|dialog/i.test(String(error))) { await session.call('browser_file_upload', {}); continue; }
         throw error;
       }
     }
   }
   fs.rmSync(root, { recursive: true, force: true });
 });
 return { session, spec, events: () => fs.existsSync(events) ? fs.readFileSync(events, 'utf8').trim().split('\n') : [], release: () => fs.writeFileSync(release, 'release'), replaceModal: () => fs.writeFileSync(replaceModal, 'replace') };
}

async function waitFor(predicate) {
 const deadline = Date.now() + 3000;
 while (!predicate()) { if (Date.now() > deadline) throw new Error('Fixture event did not arrive'); await pause(10); }
}
async function refusesTransition(promise, pattern) {
 let timer;
 try { await assert.rejects(Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Transition waited instead of refusing')), 300); })]), pattern); }
 finally { clearTimeout(timer); }
}

test('owned shutdown refuses an unresolved write and invalidates immediately after it settles', async t => {
 const f = await fixture(t);
 await f.session.connect('Default');
 const write = f.session.call('browser_click', { hold: true });
 void write.catch(() => {});
 await waitFor(() => f.events().includes('write-start'));
 await refusesTransition(f.session.shutdown(), /action|operation|progress/i);
 assert.equal(f.session.status().state, 'connected');
 assert.equal(f.events().includes('browser_close'), false);
 f.release();
 await write;
 const stopped = f.session.shutdown();
 assert.equal(f.session.status().state, 'disconnected');
 await assert.rejects(f.session.call('browser_click', {}), /not allowed|disconnected/);
 await stopped;
 const events = f.events();
 assert.equal(events.filter(name => name === 'browser_click').length, 1, 'the write is never retried');
 assert.deepEqual(events.slice(events.indexOf('write-end')), ['write-end', 'browser_close', 'eof', 'exit']);
});

test('a pending click that opens a chooser survives refused shutdown and can be cleared by its owner', async t => {
 const f = await fixture(t);
 await f.session.connect('Default');
 const click = f.session.call('browser_click', { hold: true, modal: true });
 void click.catch(() => {});
 await waitFor(() => f.events().includes('write-start'));
 await refusesTransition(f.session.shutdown(), /action|operation|progress/i);
 await refusesTransition(f.session.connect('Default'), /action|operation|progress/i);
 f.release();
 await click;
 await assert.rejects(f.session.shutdown(), /chooser|dialog|modal/i);
 assert.equal(f.events().includes('browser_close'), false);
 await f.session.call('browser_file_upload', {});
 await f.session.shutdown();
 assert.equal(f.events().filter(name => name === 'start').length, 1);
 assert.equal(f.events().filter(name => name === 'browser_click').length, 1);
 assert.equal(f.events().filter(name => name === 'browser_file_upload').length, 1);
});

test('extension or legacy shutdown never sends browser_close to personal Chrome', async t => {
 const f = await fixture(t, { owned: false });
 await f.session.connect('Default');
 await f.session.shutdown();
 assert.equal(f.events().includes('browser_close'), false);
 assert.deepEqual(f.events().slice(-2), ['eof', 'exit']);
});

test('concurrent owned reconnects wait for old browser and transport exit before launching one replacement', async t => {
 const f = await fixture(t);
 await f.session.connect('Default');
 const first = f.session.connect('Default');
 const second = f.session.connect('Default');
 await Promise.all([first, second]);
 assert.equal(f.session.status().state, 'connected');
 const events = f.events();
 assert.equal(events.filter(name => name === 'start').length, 2);
 assert.deepEqual(events.slice(events.indexOf('browser_close'), events.lastIndexOf('start') + 1), ['browser_close', 'eof', 'exit', 'start']);
});

test('shutdown cancels a pending launch before it can create a competing browser', async t => {
 let release, launches = 0;
 const pending = new Promise(resolve => { release = resolve; });
 const f = await fixture(t, { launch: async spec => { if (++launches === 1) await pending; return spec; } });
 const connection = f.session.connect('Default');
 await waitFor(() => launches === 1);
 const stopped = f.session.shutdown();
 assert.equal(f.session.status().state, 'disconnected');
 release();
 await Promise.all([connection, stopped]);
 assert.deepEqual(f.events(), []);
 await f.session.connect('Default');
 assert.equal(f.events().filter(name => name === 'start').length, 1);
});

test('shutdown during catalog initialization never resurrects access or probes the retired browser', async t => {
 const f = await fixture(t, { catalogHold: true });
 const connection = f.session.connect('Default');
 await waitFor(() => f.events().includes('catalog-pending'));
 const stopped = f.session.shutdown();
 f.release();
 await Promise.all([connection, stopped]);
 assert.equal(f.session.status().state, 'disconnected');
 assert.deepEqual(f.session.tools(), []);
 assert.equal(f.events().includes('browser_tabs'), false);
 assert.deepEqual(f.events().slice(-3), ['browser_close', 'eof', 'exit']);
});

test('a reserved chooser refuses transitions and remains available to its original clearing action', async t => {
 const f = await fixture(t);
 await f.session.connect('Default');
 await f.session.call('browser_click', { modal: true });
 await assert.rejects(f.session.shutdown(), /chooser|dialog|modal/i);
 await assert.rejects(f.session.connect('Default'), /chooser|dialog|modal/i);
 assert.equal(f.session.status().state, 'connected');
 assert.equal(f.events().includes('browser_close'), false);
 await f.session.call('browser_file_upload', {});
 await f.session.connect('Default');
 assert.equal(f.events().filter(name => name === 'start').length, 2);
});

test('a refused owned-browser close blocks replacement until the close succeeds', async t => {
 const f = await fixture(t, { closeFail: true });
 await f.session.connect('Default');
 await assert.rejects(f.session.shutdown(), /close|shutdown/i);
 await assert.rejects(f.session.connect('Default'), /close|shutdown/i);
 assert.equal(f.events().filter(name => name === 'start').length, 1);
 assert.equal(f.events().includes('eof'), false);
 f.release();
 await f.session.shutdown();
 await f.session.connect('Default');
 assert.equal(f.events().filter(name => name === 'start').length, 2);
});

test('transport graceful close delivers EOF and waits for actual child exit', async t => {
 const f = await fixture(t);
 const client = new McpStdioClient(f.spec);
 t.after(() => client.close());
 await client.start();
 await client.closeGracefully();
 assert.deepEqual(f.events().slice(-2), ['eof', 'exit']);
 await assert.rejects(client.request('tools/list'), /closed/);
});

test('a transport protocol failure still delivers EOF so its owned browser can clean up before child exit', async t => {
 const f = await fixture(t);
 const client = new McpStdioClient(f.spec);
 t.after(() => client.close());
 await client.start();
 await assert.rejects(client.request('tools/call', { name: 'browser_click', arguments: { protocolFail: true } }), /Invalid MCP response/);
 await client.closeGracefully();
 assert.deepEqual(f.events().slice(-2), ['eof', 'exit']);
});

test('a failed owned transport allows reconnect only after its confirmed EOF cleanup and exit', async t => {
 const f = await fixture(t);
 await f.session.connect('Default');
 await assert.rejects(f.session.call('browser_click', { protocolFail: true }), /Invalid MCP response/);
 await f.session.connect('Default');
 assert.equal(f.session.status().state, 'connected');
 const events = f.events();
 assert.equal(events.filter(name => name === 'start').length, 2);
 assert.deepEqual(events.slice(events.indexOf('eof'), events.lastIndexOf('start') + 1), ['eof', 'exit', 'start']);
 assert.equal(events.includes('browser_close'), false, 'a dead transport gets no duplicate close request');
});

test('terminal disposal closes an unresolved chooser through EOF without making a dialog decision', async t => {
 const f = await fixture(t);
 await f.session.connect('Default');
 await f.session.call('browser_click', { modal: true });
 const disposed = f.session.dispose();
 assert.equal(f.session.status().state, 'disconnected');
 await disposed;
 assert.equal(f.events().includes('browser_close'), false);
 assert.equal(f.events().includes('browser_file_upload'), false);
 assert.deepEqual(f.events().slice(-2), ['eof', 'exit']);
 await assert.rejects(f.session.connect('Default'), /disposed|closed/);
});

test('terminal disposal bounds a stalled action, closes its transport and never repeats the write', async t => {
 const f = await fixture(t);
 await f.session.connect('Default');
 const write = f.session.call('browser_click', { hold: true });
 const stoppedWrite = assert.rejects(write, /closed|session|access changed/i);
 await waitFor(() => f.events().includes('write-start'));
 const started = Date.now();
 await f.session.dispose();
 await stoppedWrite;
 assert.ok(Date.now() - started < 7500, 'terminal teardown is bounded');
 assert.equal(f.events().filter(name => name === 'browser_click').length, 1);
 assert.equal(f.events().includes('browser_close'), false);
 assert.deepEqual(f.events().slice(-2), ['eof', 'exit']);
 await assert.rejects(f.session.call('browser_click', {}), /not allowed|disconnected/);
});

test('terminal disposal of an extension session never closes personal Chrome', async t => {
 const f = await fixture(t, { owned: false });
 await f.session.connect('Default');
 await f.session.dispose();
 assert.equal(f.events().includes('browser_close'), false);
 assert.deepEqual(f.events().slice(-2), ['eof', 'exit']);
});

test('owner explicitly cancels only the current scoped chooser or dismisses its dialog, then can reconnect', async t => {
 for (const dialog of [false, true]) {
   const f = await fixture(t);
   await f.session.connect('Default');
   await f.session.callForProvider('facebook', 'browser_click', { modal: true, dialog });
   const pending = f.session.status().pendingModal;
   assert.deepEqual(pending, { kind: dialog ? 'dialog' : 'file-chooser', provider: 'facebook', revision: pending.revision });
   assert.match(pending.revision, /^[a-f0-9-]{36}$/i);
   await assert.rejects(f.session.shutdown(), /chooser|dialog/);
   assert.equal(f.events().some(name => name.startsWith('clear:')), false);
   const status = await f.session.cancelPendingModal(pending.revision);
   assert.equal(status.pendingModal, undefined);
   const clearing = f.events().filter(name => name.startsWith('clear:')).map(name => JSON.parse(name.slice(6)));
   assert.equal(clearing.length, 1);
   assert.equal(clearing[0]._meta.logicaModal.provider, 'facebook');
   if (dialog) assert.deepEqual(Object.keys(clearing[0]).sort(), ['_meta', 'accept']);
   else assert.deepEqual(Object.keys(clearing[0]), ['_meta']);
   assert.notEqual(clearing[0].accept, true);
   assert.equal(clearing[0].paths, undefined);
   await assert.rejects(f.session.cancelPendingModal(pending.revision), /prompt.*changed|modal|chooser|dialog/i);
   await f.session.connect('Default');
   assert.equal(f.session.status().state, 'connected');
 }
});

test('two owner cancellations cannot clear the same modal twice or fall through to a new modal', async t => {
 const f = await fixture(t);
 await f.session.connect('Default');
 await f.session.call('browser_click', { modal: true });
 const pending = f.session.status().pendingModal;
 assert.deepEqual(pending, { kind: 'file-chooser', revision: pending.revision });
 const results = await Promise.allSettled([f.session.cancelPendingModal(pending.revision), f.session.cancelPendingModal(pending.revision)]);
 assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
 assert.equal(f.events().filter(name => name.startsWith('clear:')).length, 1);
});

test('a queued owner cancellation refuses a replacement reservation opened by another completed action', async t => {
 const f = await fixture(t);
 await f.session.connect('Default');
 await f.session.call('browser_click', { modal: true });
 const pending = f.session.status().pendingModal;
 const clearing = f.session.call('browser_file_upload', { hold: true });
 await waitFor(() => f.events().includes('clear-pending'));
 const replacement = f.session.call('browser_click', { modal: true });
 const cancellation = assert.rejects(f.session.cancelPendingModal(pending.revision), /changed|withdrawn|access/i);
 f.release();
 await Promise.all([clearing, replacement, cancellation]);
 assert.equal(f.session.status().pendingModal.kind, 'file-chooser');
 assert.equal(f.events().filter(name => name.startsWith('clear:')).length, 1);
 await f.session.cancelPendingModal(f.session.status().pendingModal.revision);
 assert.equal(f.events().filter(name => name.startsWith('clear:')).length, 2);
});

test('the adapter guard refuses an externally replaced chooser without canceling it', async t => {
 const f = await fixture(t);
 await f.session.connect('Default');
 await f.session.call('browser_click', { modal: true });
 f.replaceModal();
 await assert.rejects(f.session.cancelPendingModal(f.session.status().pendingModal.revision), /cancel|changed|modal/i);
 assert.equal(f.events().filter(name => name.startsWith('clear:')).length, 0);
 await assert.rejects(f.session.shutdown(), /chooser|dialog/);
});

test('owner cancellation refuses extension sessions and cannot outlive a disposed epoch', async t => {
 const personal = await fixture(t, { owned: false });
 await personal.session.connect('Default');
 await personal.session.call('browser_click', { modal: true });
 assert.equal(personal.session.status().pendingModal, undefined);
 await assert.rejects(personal.session.cancelPendingModal('not-owned'), /owned|Logica/i);
 assert.equal(personal.events().some(name => name.startsWith('clear:')), false);
 const owned = await fixture(t);
 await owned.session.connect('Default');
 await owned.session.call('browser_click', { modal: true });
 const canceled = assert.rejects(owned.session.cancelPendingModal(owned.session.status().pendingModal.revision), /session|disconnected|access/i);
 await owned.session.dispose();
 await canceled;
 assert.equal(owned.events().some(name => name.startsWith('clear:')), false);
});

test('an owner token for chooser A cannot cancel a later dialog or same-platform chooser B', async t => {
 for (const dialog of [true, false]) {
   const f = await fixture(t);
   await f.session.connect('Default');
   await f.session.callForProvider('facebook', 'browser_click', { modal: true });
   const displayed = f.session.status().pendingModal;
   await f.session.callForProvider('facebook', 'browser_file_upload', {});
   await f.session.callForProvider('facebook', 'browser_click', { modal: true, dialog });
   const current = f.session.status().pendingModal;
   await assert.rejects(f.session.cancelPendingModal(displayed.revision), /revision|changed|stale/i);
   assert.equal(f.events().filter(name => name.startsWith('clear:')).length, 1, 'the stale owner intent clears nothing');
   assert.notEqual(current.revision, displayed.revision);
   assert.deepEqual(f.session.status().pendingModal, current);
   await f.session.cancelPendingModal(current.revision);
   assert.equal(f.events().filter(name => name.startsWith('clear:')).length, 2);
 }
});

test('owner cancellation requires the displayed nonsecret revision and repeated status reads retain it', async t => {
 const f = await fixture(t);
 await f.session.connect('Default');
 await f.session.callForProvider('facebook', 'browser_click', { modal: true });
 const displayed = f.session.status().pendingModal;
 await f.session.check();
 assert.deepEqual(f.session.status().pendingModal, displayed);
 for (const invalid of [undefined, null, '', {}, 'stale']) await assert.rejects(f.session.cancelPendingModal(invalid), /revision|changed|stale/i);
 assert.equal(f.events().some(name => name.startsWith('clear:')), false);
 await f.session.cancelPendingModal(displayed.revision);
 const clearing = JSON.parse(f.events().find(name => name.startsWith('clear:')).slice(6));
 assert.notEqual(displayed.revision, clearing._meta.logicaModal.id, 'the UI revision is not the upstream reservation ID');
});
