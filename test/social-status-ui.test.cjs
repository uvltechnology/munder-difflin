const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const load = require('./load-ts.cjs');

// Render the actual components against a read-only cached IPC snapshot. No
// browser page, account check, or AI runs while inspecting this UI.
function renderComponent(name, status) {
  const cache = new Map();
  const root = path.resolve(__dirname, '..');
  function component(relative) {
    if (cache.has(relative)) return cache.get(relative);
    const filename = path.join(root, relative);
    const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      fileName: filename,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true }
    }).outputText;
    const mod = { exports: {} };
    const localRequire = request => {
      if (request.endsWith('.css')) return {};
      if (request === '@/hooks/useBrowserStatus') return { useBrowserStatus: () => ({ status, error: '', refresh: async () => status, updateStatus: () => {} }) };
      if (request === './SocialStatusIcons') return component('src/renderer/src/components/SocialStatusIcons.tsx');
      if (request === './socialStatus') return load('src/renderer/src/components/socialStatus.ts');
      if (request.endsWith('useSalesInbox')) return {useSalesInbox:()=>({connected:true,status:{meta:{state:'unavailable',checkedAt:null,facebook:null,instagram:null}}}),refreshSalesInbox:async()=>{}};
      if (request === './metaServerStatus') return load('src/renderer/src/components/metaServerStatus.ts');
      if (request === './MetaServerAccountCard') return component('src/renderer/src/components/MetaServerAccountCard.tsx');
      if (request.startsWith('@shared/')) return load('src/shared/' + request.slice(8) + '.ts');
      return require(request);
    };
    new Function('module', 'exports', 'require', output)(mod, mod.exports, localRequire);
    cache.set(relative, mod.exports);
    return mod.exports;
  }
  const Component = component(`src/renderer/src/components/${name}.tsx`)[name];
  return renderToStaticMarkup(React.createElement(Component));
}

function status() {
  const providers = ['facebook', 'instagram', 'tiktok', 'youtube'];
  return { state: 'connected', profile: 'Default', detail: 'Chrome connected.', accounts: Object.fromEntries(providers.map(provider => [provider, { state: 'not-checked' }])), worker: { name: 'Lichty', granted: true, providers: Object.fromEntries(providers.map(provider => [provider, { granted: true }])) } };
}

test('rendered header keeps four platform controls and exposes independent Chrome and expired account facts', () => {
  const value = status();
  value.accounts.youtube = { state: 'unknown', stale: true, name: 'Logica page', kind: 'page', checkedAt: '2026-12-06T00:00:00.000Z' };
  const html = renderComponent('SocialStatusIcons', value);
  assert.equal((html.match(/data-social-icon=/g) ?? []).length, 4);
  assert.equal((html.match(/<button/g) ?? []).length, 4);
  assert.match(html, /social-transport-label online/);
  assert.match(html, /aria-label="Chrome transport: Connected"/);
  assert.match(html, /data-social-icon="youtube" data-connection="attention"/);
  assert.match(html, /Account: Verification expired/);
  assert.match(html, /Last verified account: Logica page/);
  assert.match(html, /Last verified: .*Asia\/Manila/);
  assert.doesNotMatch(html, /Disconnected|Offline/);
});

test('managed browser header names the Logica transport without treating stale accounts as disconnected', () => {
  const value = status();
  value.mode = 'managed'; value.visible = false;
  value.accounts.youtube = { state: 'unknown', stale: true, name: 'Logica', kind: 'page', checkedAt: '2026-12-06T00:00:00.000Z' };
  const html = renderComponent('SocialStatusIcons', value);
  assert.match(html, /aria-label="Logica browser transport: Connected"/);
  assert.match(html, /<dt>Logica browser<\/dt>/);
  assert.match(html, /Account: Verification expired/);
  assert.match(html, /data-social-icon="youtube" data-connection="attention"/);
  assert.doesNotMatch(html, /Chrome transport|Disconnected|Offline/);
});

test('managed visible login session cannot appear ready to post, even with a recent account check', () => {
  const value = status();
  value.mode = 'managed'; value.visible = true;
  value.accounts.youtube = { state: 'signed-in', name: 'Logica', kind: 'page', checkedAt: new Date().toISOString() };
  const indicator = load('src/renderer/src/components/socialStatus.ts').socialIndicator(value, 'youtube');
  assert.equal(indicator.transport.tone, 'online');
  assert.equal(indicator.account.tone, 'online');
  assert.equal(indicator.readyToPost, false);
  assert.equal(indicator.tone, 'attention');
});

test('settings renders stale identity as history and retains a usable explicit account recheck without checking during render', () => {
  const previous = global.window;
  let accountChecks = 0;
  const value = status();
  value.accounts.youtube = { state: 'signed-in', name: 'Logica page', kind: 'page', checkedAt: '2026-12-06T00:00:00.000Z' };
  global.window = { cth: { browserProviderConnect() {}, browserProviderDisconnect() {}, browserAccount() { accountChecks++; }, browserConnect() {}, browserRememberConnection() {} } };
  try {
    const html = renderComponent('BrowserSessionCard', value);
    const facebook = /<section aria-label="YouTube connection"[\s\S]*?<\/section>/.exec(html)?.[0];
    assert.ok(facebook);
    assert.match(facebook, /social-state-badge attention/);
    assert.match(facebook, /Verification expired/);
    assert.match(facebook, /<dt>Last verified account<\/dt><dd>Logica page/);
    assert.match(facebook, /Last verified<\/dt>.*Asia\/Manila/);
    assert.match(facebook, /<button type="button">Check YouTube account<\/button>/);
    assert.doesNotMatch(facebook, /Verified account/);
    assert.match(html, /social-chrome-heading online/);
    assert.equal((html.match(/Connect Chrome<\/button>/g) ?? []).length, 1);
    assert.equal(accountChecks, 0);
  } finally { global.window = previous; }
});

test('a disconnected Chrome disables the explicit account recheck without calling the account disconnected', () => {
  const previous = global.window;
  const value = status(); value.state = 'disconnected';
  value.accounts.youtube = { state: 'unknown', stale: true, name: 'Logica page', kind: 'page', checkedAt: '2026-12-06T00:00:00.000Z' };
  global.window = { cth: { browserProviderConnect() {}, browserProviderDisconnect() {}, browserConnect() {}, browserRememberConnection() {} } };
  try {
    const html = renderComponent('BrowserSessionCard', value);
    const facebook = /<section aria-label="YouTube connection"[\s\S]*?<\/section>/.exec(html)?.[0];
    assert.match(html, /social-chrome-heading offline/);
    assert.match(facebook, /<button type="button" disabled="">Check YouTube account<\/button>/);
    assert.match(facebook, /Last verified account/);
    assert.doesNotMatch(facebook, /Disconnected|Offline/);
  } finally { global.window = previous; }
});
