const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const upstream = require('playwright-core/lib/coreBundle').tools;
const adapterPath = path.resolve('resources/browser-guarded-mcp.cjs');
const install = fs.existsSync(adapterPath) ? require(adapterPath).installGuardedModalAdapter : undefined;

// These tests catch missing guards before a captured modal's write. The only
// doubles are browser I/O and response serialization; schema and adapter are real.
function fixture(kind = 'fileChooser') {
  assert.equal(typeof install, 'function', 'guarded modal adapter must be implemented');
  const writes = [], resolved = [];
  const createState = type => type === 'fileChooser'
    ? { type, fileChooser: { setFiles: async files => { writes.push({ type, files }); } } }
    : { type, dialog: { accept: async value => { writes.push({ type, accept: true, value }); }, dismiss: async () => { writes.push({ type, accept: false }); } } };
  const tab = {
    page: { currentUrl: 'https://www.facebook.com/profile.php?id=123', closed: false, url() { return this.currentUrl; }, isClosed() { return this.closed; } },
    states: [createState(kind)],
    modalStates() { return this.states; },
    clearModalState(state) { this.states = this.states.filter(row => row !== state); },
    setModalState(state) { if (!this.states.includes(state)) this.states.push(state); },
    async waitForCompletion(callback) { await f.beforeWrite?.(); await callback(); }
  };
  const context = { currentTab: () => f.current, ensureTab: async () => f.current };
  const entries = upstream.browserTools.map(tool => ({ ...tool }));
  const response = {
    setIncludeSnapshot() {}, addCode() {}, addError(error) { this.errors.push(error); }, errors: [],
    async resolveClientFilename(filename) { resolved.push(filename); await f.onResolve?.(); return 'resolved:' + filename; }
  };
  class Backend {
    constructor() { this._context = context; }
    async callTool(name, args) {
      if (name === 'browser_snapshot') return { content: [{ type: 'text', text: 'page may contain can be handled by browser_file_upload' }] };
      response.errors = [];
      const tool = entries.find(tool => tool.schema.name === name);
      if (!tool) throw new Error('unknown tool');
      try { await tool.handle(context, tool.schema.inputSchema.parse(args), response); }
      catch (error) { response.errors.push(error.message); }
      return { isError: response.errors.length > 0, content: [{ type: 'text', text: response.errors.join('\n') || 'done' }] };
    }
  }
  const f = { tab, current: tab, createState, writes, resolved, entries, response, backend: new Backend(), beforeWrite: null, onResolve: null };
  install({ BrowserBackend: Backend, Tab: upstream.Tab, browserTools: entries });
  f.status = () => f.backend.callTool('logica_modal_status', {});
  f.clear = async (binding, provider = 'facebook', args = {}) => f.backend.callTool(kind === 'fileChooser' ? 'browser_file_upload' : 'browser_handle_dialog', { ...args, _meta: { logicaModal: { id: binding.id, provider } } });
  return f;
}

test('structured binding is issued from actual state and hidden status never appears in tools', async () => {
  const f = fixture('dialog');
  const result = await f.status();
  assert.equal(result._meta.logicaModalVersion, 1);
  assert.equal(result._meta.logicaModal.tool, 'browser_handle_dialog');
  assert.equal(result._meta.logicaModal.url, 'https://www.facebook.com/profile.php?id=123');
  assert.equal(typeof result._meta.logicaModal.id, 'string');
  assert.equal((await f.status())._meta.logicaModal.id, result._meta.logicaModal.id);
  assert.equal(f.entries.some(tool => tool.schema.name === 'logica_modal_status'), false);
  assert.deepEqual(f.writes, []);
});

test('upload preserves path resolution and exact schema while assigning its original chooser once', async () => {
  const f = fixture();
  const original = upstream.browserTools.find(tool => tool.schema.name === 'browser_file_upload');
  assert.equal(f.entries.find(tool => tool.schema.name === original.schema.name).schema, original.schema);
  const binding = (await f.status())._meta.logicaModal;
  const result = await f.clear(binding, 'facebook', { paths: ['owner-approved.mp4'] });
  assert.equal(result.isError, false);
  assert.deepEqual(f.resolved, ['owner-approved.mp4']);
  assert.deepEqual(f.writes, [{ type: 'fileChooser', files: ['resolved:owner-approved.mp4'] }]);
  assert.equal(result._meta.logicaModal, null);
});

test('dialog passes its original answer once; page wording cannot change its tool', async () => {
  const f = fixture('dialog');
  const result = await f.backend.callTool('browser_snapshot', {});
  assert.equal(result._meta.logicaModal.tool, 'browser_handle_dialog');
  const cleared = await f.clear(result._meta.logicaModal, 'facebook', { accept: true, promptText: 'approved' });
  assert.equal(cleared.isError, false);
  assert.deepEqual(f.writes, [{ type: 'dialog', accept: true, value: 'approved' }]);
});

for (const kind of ['fileChooser', 'dialog']) for (const change of ['closed', 'tab', 'page', 'modal', 'foreign']) {
  test(kind + ' refuses ' + change + ' replacement before a write', async () => {
    const f = fixture(kind);
    const binding = (await f.status())._meta.logicaModal;
    if (change === 'closed') f.tab.page.closed = true;
    if (change === 'tab') f.current = { ...f.tab, page: { ...f.tab.page, currentUrl: 'https://www.instagram.com/' }, states: [f.createState(kind)] };
    if (change === 'page') f.tab.page = { ...f.tab.page };
    if (change === 'modal') f.tab.states = [f.createState(kind)];
    if (change === 'foreign') f.tab.page.currentUrl = 'https://www.instagram.com/';
    const result = await f.clear(binding, 'facebook', kind === 'fileChooser' ? { paths: ['approved'] } : { accept: true });
    assert.equal(result.isError, true);
    assert.equal(result._meta.logicaModalOutcome, 'changed');
    assert.deepEqual(f.writes, []);
    if (change === 'modal' || change === 'tab' || change === 'page') assert.notEqual(result._meta.logicaModal?.id, binding.id);
  });
}

test('a foreign navigation during asynchronous path resolution prevents assignment', async () => {
  const f = fixture();
  const binding = (await f.status())._meta.logicaModal;
  f.onResolve = async () => { f.tab.page.currentUrl = 'https://www.instagram.com/'; };
  const result = await f.clear(binding, 'facebook', { paths: ['approved'] });
  assert.equal(result.isError, true);
  assert.deepEqual(f.resolved, ['approved']);
  assert.deepEqual(f.writes, []);
});

for (const kind of ['fileChooser', 'dialog']) test(kind + ' rechecks ownership inside the delayed completion callback', async () => {
  const f = fixture(kind);
  const binding = (await f.status())._meta.logicaModal;
  f.beforeWrite = async () => { f.tab.page.currentUrl = 'https://www.instagram.com/'; };
  const result = await f.clear(binding, 'facebook', kind === 'fileChooser' ? { paths: ['approved'] } : { accept: false });
  assert.equal(result.isError, true);
  assert.equal(result._meta.logicaModalOutcome, 'changed');
  assert.deepEqual(f.writes, []);
});

test('generic continuation binds the original exact origin and no binding fails closed', async () => {
  const f = fixture();
  const binding = (await f.status())._meta.logicaModal;
  f.tab.page.currentUrl = 'https://m.facebook.com/';
  const changed = await f.clear(binding, null, { paths: ['approved'] });
  assert.equal(changed.isError, true);
  const missing = await f.backend.callTool('browser_file_upload', { paths: ['approved'] });
  assert.equal(missing.isError, true);
  assert.deepEqual(f.writes, []);
});

test('an externally dismissed dialog reports authoritative absence without a duplicate decision', async () => {
  const f = fixture('dialog');
  const binding = (await f.status())._meta.logicaModal;
  f.tab.states = [];
  const result = await f.clear(binding, 'facebook', { accept: false });
  assert.equal(result.isError, true);
  assert.equal(result._meta.logicaModal, null);
  assert.equal(result._meta.logicaModalOutcome, 'absent');
  assert.deepEqual(f.writes, []);
});

test('upload failure retains its chooser while a failed dialog decision reports absence', async () => {
  for (const kind of ['fileChooser', 'dialog']) {
    const f = fixture(kind);
    const binding = (await f.status())._meta.logicaModal;
    if (kind === 'fileChooser') f.tab.states[0].fileChooser.setFiles = async () => { throw new Error('chooser failure'); };
    else f.tab.states[0].dialog.accept = async () => { throw new Error('dialog already closed'); };
    const result = await f.clear(binding, 'facebook', kind === 'fileChooser' ? { paths: ['approved'] } : { accept: true });
    assert.equal(result.isError, true);
    if (kind === 'fileChooser') assert.equal(result._meta.logicaModal.id, binding.id);
    else assert.equal(result._meta.logicaModal, null);
  }
});

test('a failed dialog decision preserves absence evidence for an explicit non-writing recovery attempt', async () => {
  const f = fixture('dialog');
  const binding = (await f.status())._meta.logicaModal;
  f.tab.states[0].dialog.accept = async () => { throw new Error('dialog already closed'); };
  const first = await f.clear(binding, 'facebook', { accept: true });
  assert.equal(first.isError, true);
  assert.equal(first._meta.logicaModal, null);
  const second = await f.clear(binding, 'facebook', { accept: false });
  assert.equal(second.isError, true);
  assert.equal(second._meta.logicaModal, null);
  assert.equal(second._meta.logicaModalOutcome, 'absent');
  assert.deepEqual(f.writes, []);
});

test('omitting upload paths clears the reservation without assigning a file', async () => {
  const f = fixture();
  const result = await f.clear((await f.status())._meta.logicaModal);
  assert.equal(result.isError, false);
  assert.equal(result._meta.logicaModal, null);
  assert.deepEqual(f.writes, []);
});

test('CLI refuses dependency version drift before loading the upstream program', t => {
  assert.equal(typeof install, 'function', 'guarded modal adapter must be implemented');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'logica-modal-adapter-'));
  t.after(() => {
    assert.equal(path.dirname(root), fs.realpathSync(os.tmpdir()));
    fs.rmSync(root, { recursive: true, force: true });
  });
  fs.mkdirSync(path.join(root, 'node_modules/playwright-core'), { recursive: true });
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: '@playwright/mcp', version: '0.0.84', dependencies: { 'playwright-core': '1.65.0-alpha-2026-10-30' } }));
  fs.writeFileSync(path.join(root, 'node_modules/playwright-core/package.json'), JSON.stringify({ version: '9.9.9' }));
  fs.mkdirSync(path.join(root, 'node_modules/playwright-core/lib'));
  fs.writeFileSync(path.join(root, 'node_modules/playwright-core/lib/coreBundle.js'), `module.exports={tools:{BrowserBackend:class {async callTool(){}},browserTools:[{schema:{name:'browser_file_upload'},clearsModalState:'fileChooser'},{schema:{name:'browser_handle_dialog'},clearsModalState:'dialog'}]}};`);
  const cli = path.join(root, 'cli.js');
  fs.writeFileSync(cli, 'process.stdout.write("UNSAFE CLI LOADED");');
  const result = spawnSync(process.execPath, [adapterPath, cli, '--version'], { encoding: 'utf8', timeout: 10000 });
  assert.equal(result.status, 1);
  assert.doesNotMatch(result.stdout, /UNSAFE CLI LOADED/);
  assert.match(result.stderr, /compatible installed/);
});

test('CLI loads the pinned installed MCP and preserves --version without opening a browser', () => {
  assert.equal(typeof install, 'function', 'guarded modal adapter must be implemented');
  const cli = path.join(path.dirname(require.resolve('@playwright/mcp/package.json')), 'cli.js');
  const result = spawnSync(process.execPath, [adapterPath, cli, '--version'], { encoding: 'utf8', timeout: 10000 });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /0\.0\.84/);
});
