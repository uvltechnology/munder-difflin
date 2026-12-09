const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const load = require('./load-ts.cjs');

const providers = ['facebook', 'instagram', 'tiktok', 'youtube'];
function snapshot(overrides = {}) {
  return {
    mode: 'managed', visible: false, state: 'connected', profile: 'Logica', detail: 'Logica browser running.',
    accounts: Object.fromEntries(providers.map(provider => [provider, { state: 'not-checked' }])),
    worker: { name: 'Lichty', granted: false, providers: Object.fromEntries(providers.map(provider => [provider, { granted: false }])) },
    ...overrides
  };
}

// Exercise the actual controls without opening a browser or making IPC calls.
function fixture(status) {
  const calls = [], cache = new Map();
  const previous = global.window;
  global.window = { cth: Object.fromEntries([
    'browserOpen', 'browserBackground', 'browserAccount', 'browserProviderConnect',
    'browserProviderDisconnect', 'browserCheck', 'browserDisconnect', 'browserConnect', 'browserRememberConnection', 'browserCancelPending'
  ].map(name => [name, async (...args) => { calls.push([name, ...args]); return status; }])) };
  function component(relative) {
    if (cache.has(relative)) return cache.get(relative);
    const filename = path.resolve(__dirname, '..', relative);
    const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      fileName: filename,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true }
    }).outputText;
    const mod = { exports: {} };
    const localRequire = request => {
      if (request === 'react') return { ...React, useState: value => [value, () => {}], useRef: value => ({ current: value }), useEffect() {} };
      if (request.endsWith('.css')) return {};
      if (request === '@/hooks/useBrowserStatus') return { useBrowserStatus: () => ({ status, error: '', refresh: async () => status, updateStatus() {} }) };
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
  const Component = component('src/renderer/src/components/BrowserSessionCard.tsx').BrowserSessionCard;
  const tree = Component();
  const buttons = [];
  const content = value => Array.isArray(value) ? value.map(content).join('') : React.isValidElement(value) ? content(value.props.children) : value == null || typeof value === 'boolean' ? '' : String(value);
  function walk(value) {
    if (Array.isArray(value)) return value.forEach(walk);
    if (!React.isValidElement(value)) return;
    if (value.type === 'button') buttons.push({ label: content(value.props.children), ...value.props });
    walk(value.props.children);
  }
  walk(tree);
  return { calls, html: renderToStaticMarkup(tree), button: label => buttons.find(button => button.label === label), restore: () => { global.window = previous; } };
}

test('managed setup explains the separate saved login and has no personal profile or extension token controls', () => {
  const value = fixture(snapshot());
  try {
    assert.match(value.html, /Saved logins belong to Logica and are separate from your personal Chrome/);
    assert.match(value.html, /1\. Open the platform and sign in\. 2\. Choose Use in background\. 3\. Check the account/);
    assert.match(value.html, /Logica to remain open, the Logica browser to be running in background, and the computer awake/);
    assert.match(value.html, /approval of the exact video, caption, destination and posting time \(Asia\/Manila\)/);
    assert.doesNotMatch(value.html, /<select|Chrome profile|copied Chrome connection key|Manage clients|Logica and Chrome to remain open/);
    assert.ok(value.button('Open Logica browser'));
    assert.equal(value.button('Use in background'), undefined);
    for (const name of ['TikTok', 'YouTube']) {
      assert.equal(value.button('Open ' + name).disabled, false);
      assert.equal(value.button('Check ' + name + ' account').disabled, false);
      assert.equal(value.button('Enable ' + name).disabled, false);
    }
    assert.deepEqual(value.calls, []);
  } finally { value.restore(); }
});

test('visible login window directs the owner into background before account checks', async () => {
  const value = fixture(snapshot({ visible: true }));
  try {
    assert.match(value.html, /Sign-in window open/);
    assert.match(value.html, /choose Use in background before checking this account/);
    assert.equal(value.button('Check YouTube account').disabled, true);
    assert.equal(value.button('Use in background').disabled, false);
    assert.deepEqual(value.calls, []);
    value.button('Use in background').onClick();
    await new Promise(setImmediate);
    assert.deepEqual(value.calls, [['browserBackground']]);
  } finally { value.restore(); }
});

test('opening one platform does not grant employee access or verify the account', async () => {
  const value = fixture(snapshot({ state: 'disconnected' }));
  try {
    assert.equal(value.button('Check YouTube account').disabled, true);
    value.button('Open YouTube').onClick();
    await new Promise(setImmediate);
    assert.deepEqual(value.calls, [['browserOpen', 'youtube']]);
  } finally { value.restore(); }
});

test('a disconnected visible login window can be reopened without assuming it is still open', async () => {
  const value = fixture(snapshot({ state: 'disconnected', visible: true }));
  try {
    assert.match(value.html, /Open the Logica browser to sign in or reconnect/);
    assert.doesNotMatch(value.html, /Sign-in window open/);
    assert.equal(value.button('Open Logica browser').disabled, false);
    value.button('Open Logica browser').onClick();
    await new Promise(setImmediate);
    assert.deepEqual(value.calls, [['browserOpen']]);
  } finally { value.restore(); }
});

test('known browser lifecycle refusals give safe next actions without exposing arbitrary exception text', () => {
  const { browserActionError } = load('src/renderer/src/components/socialStatus.ts');
  for (const message of ['The browser prompt changed. Refresh its current status before cancelling.', 'Stale browser prompt; a reserved chooser/dialog replaced it.']) {
    assert.equal(browserActionError(new Error(message), true), 'This browser prompt changed. Review the current prompt before cancelling.');
  }
  for (const message of ['A browser operation is pending', 'Browser action is in flight', 'There is an in-flight browser operation']) {
    assert.match(browserActionError(new Error(message), true), /still running\. Wait for it to finish/);
  }
  assert.match(browserActionError(new Error('Resolve the reserved browser chooser/dialog before changing browser sessions.'), true), /Use Cancel file selection or Dismiss browser dialog in these settings/);
  assert.match(browserActionError(new Error('Resolve the reserved browser chooser/dialog before changing browser sessions.'), true, true), /Finish or cancel.*in the Logica browser/);
  assert.match(browserActionError(new Error('The owned browser refused to close. Resolve its outstanding action before reconnecting.'), true), /Closing the Logica browser needs attention/);
  assert.match(browserActionError(new Error('Browser shutdown needs attention'), true), /Closing the Logica browser needs attention/);
  assert.match(browserActionError(new Error('Logica browser is closed'), true), /Open it again/);
  const unknown = browserActionError(new Error('private token=do-not-display username=owner'), true);
  assert.equal(unknown, 'This action could not finish. Check the platform page in the Logica browser, then try again.');
  assert.doesNotMatch(unknown, /token|username|owner/);
  assert.match(browserActionError('in flight operation secret', true), /This action could not finish/);
  assert.match(browserActionError(new Error('Resolve the reserved chooser/dialog'), false), /in Chrome/);
});

test('background file chooser recovery only cancels after the owner clicks its specific control', async () => {
  const value = fixture(snapshot({ pendingModal: { kind: 'file-chooser', provider: 'facebook', revision: 'revision-A' } }));
  try {
    assert.match(value.html, /File selection is waiting.*on Facebook/);
    assert.match(value.html, /This only cancels the pending prompt\. Check existing results before retrying any post/);
    assert.equal(value.button('Cancel file selection').disabled, false);
    assert.equal(value.button('Check YouTube account').disabled, true);
    assert.equal(value.button('Dismiss browser dialog'), undefined);
    assert.deepEqual(value.calls, []);
    value.button('Cancel file selection').onClick();
    await new Promise(setImmediate);
    assert.deepEqual(value.calls, [['browserCancelPending', 'revision-A']]);
  } finally { value.restore(); }
});

test('a pending prompt pauses readiness without erasing a verified account or transport connection', () => {
  const state = snapshot({ pendingModal: { kind: 'file-chooser', provider: 'facebook', revision: 'revision-A' } });
  state.worker.providers.youtube.granted = true;
  state.accounts.youtube = { state: 'signed-in', name: 'Logica', kind: 'page', checkedAt: new Date().toISOString() };
  const indicator = load('src/renderer/src/components/socialStatus.ts').socialIndicator(state, 'youtube');
  assert.equal(indicator.transport.tone, 'online');
  assert.equal(indicator.account.tone, 'online');
  assert.equal(indicator.readyToPost, false);
  const value = fixture(state);
  try {
    assert.match(value.html, /Finish or cancel the pending browser prompt before using this account/);
    assert.doesNotMatch(value.html, /Connect Logica browser before using/);
  } finally { value.restore(); }
});

test('background dialog recovery names dismissal and does not cancel during render', async () => {
  const value = fixture(snapshot({ pendingModal: { kind: 'dialog', provider: 'instagram', revision: 'revision-A' } }));
  try {
    assert.match(value.html, /A browser dialog is waiting.*on Instagram/);
    assert.equal(value.button('Dismiss browser dialog').disabled, false);
    assert.equal(value.button('Cancel file selection'), undefined);
    assert.deepEqual(value.calls, []);
    value.button('Dismiss browser dialog').onClick();
    await new Promise(setImmediate);
    assert.deepEqual(value.calls, [['browserCancelPending', 'revision-A']]);
  } finally { value.restore(); }
});

test('a stale cancellation control keeps its rendered revision instead of adopting a replacement prompt', async () => {
  const state = snapshot({ pendingModal: { kind: 'file-chooser', provider: 'facebook', revision: 'revision-A' } });
  const previous = fixture(state);
  try {
    const staleCancel = previous.button('Cancel file selection').onClick;
    state.pendingModal = { kind: 'dialog', provider: 'instagram', revision: 'revision-B' };
    staleCancel();
    await new Promise(setImmediate);
    assert.deepEqual(previous.calls, [['browserCancelPending', 'revision-A']]);
  } finally { previous.restore(); }

  const current = fixture(state);
  try {
    assert.equal(current.button('Cancel file selection'), undefined);
    current.button('Dismiss browser dialog').onClick();
    await new Promise(setImmediate);
    assert.deepEqual(current.calls, [['browserCancelPending', 'revision-B']]);
  } finally { current.restore(); }
});

test('managed account verification and access are independent explicit actions', async () => {
  const value = fixture(snapshot());
  try {
    value.button('Check TikTok account').onClick();
    await new Promise(setImmediate);
    assert.deepEqual(value.calls, [['browserAccount', 'tiktok']]);
    value.button('Enable TikTok').onClick();
    await new Promise(setImmediate);
    assert.deepEqual(value.calls, [['browserAccount', 'tiktok'], ['browserProviderConnect', 'tiktok', 'Default']]);
  } finally { value.restore(); }
});

test('unverified accounts stay unverified when managed transport and access are enabled', () => {
  const state = snapshot();
  state.worker.providers.youtube.granted = true;
  const value = fixture(state);
  try {
    assert.match(value.html, /Account not checked/);
    assert.match(value.html, /Not identified/);
    assert.match(value.html, /Enabled for Lichty/);
    assert.ok(value.button('Disable access'));
    assert.doesNotMatch(value.html, /Verified account|Signed in/);
    assert.deepEqual(value.calls, []);
  } finally { value.restore(); }
});
