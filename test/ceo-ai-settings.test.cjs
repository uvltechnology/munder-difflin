const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const load = require('./load-ts.cjs');
const jsx = require('react/jsx-runtime');

// Render the real panel's element tree and exercise its handlers. External
// terminals/IPC are replaced; no live office or engine changes in this test.
function harness(file = 'CommandCenterPanel.tsx') {
  let slots, cursor, effects;
  const cleanups = [];
  const hooks = {
    useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial;
      return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }]; },
    useRef(initial) { return hooks.useState({ current: initial })[0]; },
    useEffect(effect) { const i = cursor++; if (!(i in slots)) { slots[i] = true; effects.push(effect); } }
  };
  const ceo = { id: 'god', name: 'Setsuna', isGod: true, status: 'idle', provider: 'claude', character: 'michael', accent: 'lemon', ptyId: 'pty-god', cwd: 'D:/Logica Virtual Office' };
  const state = { agents: [ceo, { ...ceo, id: 'ian', name: 'Ian', isGod: false }], toolCounts: {} };
  const store = selector => selector(state); store.getState = () => state;
  store.setState = change => Object.assign(state, typeof change === 'function' ? change(state) : change);
  let writes = 0;
  const events = [];
  global.window = { cth: {
    controlSnapshot: async () => null,
    getConfig: async () => ({ godProvider: 'claude', godModel: 'claude-opus-5-5' }),
    updateConfig: async () => { writes++; }, hiveRestart: async () => { writes++; },
    wakeAgent: async () => { writes++; return { ok: true }; }
  }, dispatchEvent: event => { events.push(event); } };
  const mock = new Proxy({}, { get: (_, name) => function() { return null; } });
  const localRequire = id => {
    if (id === 'react') return hooks;
    if (id === 'react/jsx-runtime') return jsx;
    if (id === 'react-i18next') return { useTranslation: () => ({ t: (key, fallback) => key.split('.').reduce((value, part) => value?.[part], require('../src/renderer/src/i18n/locales/en.json')) ?? (typeof fallback === 'string' ? fallback : key) }) };
    if (id === '@/store/store') return { useStore: store, triggerHistoryVisible: () => false };
    if (id === '@/store/config') return load('src/renderer/src/store/config.ts');
    if (id === '@/store/officeActivity') return { useOfficeActivity: selector => selector({ byId: {} }) };
    if (id === './agentRow/officeActivityView') return load('src/renderer/src/components/agentRow/officeActivityView.ts');
    if (id === './reports/useOfficeReportLibrary') return { useOfficeReportLibrary: () => ({ loading: false, error: '', root: 'D:/Office', tasks: [], documents: [{rel:'product-briefs/a.md'}], taskDocuments: {}, count: 1 }) };
    if (id === './reports/reportFlowStore') return { useReportFlow: selector => selector({visibility:{}}) };
    if (id === './reports/reportFlow') return load('src/renderer/src/components/reports/reportFlow.ts');
    if (id === '@/hooks/useTelemetry') return { useFleetTelemetry: () => ({ samples: {}, spark: {}, rate: {}, lastTool: {}, breakers: {} }) };
    if (id.startsWith('@shared/')) return load(`src/shared/${id.slice(8)}.ts`);
    if (id === '../../../shared/engineOptions') return load('src/shared/engineOptions.ts');
    if (id === '@/i18n/useDirection') return { useRtl: () => false };
    if (id === './integrations/integrationsNav') return load('src/renderer/src/components/integrations/integrationsNav.ts');
    if (id === './integrations/integrationsModel') return load('src/renderer/src/components/integrations/integrationsModel.ts');
    return mock;
  };
  const code = ts.transpileModule(fs.readFileSync(`src/renderer/src/components/${file}`, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX }
  }).outputText;
  const module = { exports: {} }; new Function('module', 'exports', 'require', code)(module, module.exports, localRequire);
  function renderer(Component, props) {
    const saved = [];
    return async () => {
      slots = saved; cursor = 0; effects = [];
      const tree = Component(props); const pending = effects; effects = [];
      for (const effect of pending) { const cleanup = effect(); if (typeof cleanup === 'function') cleanups.push(cleanup); }
      await Promise.resolve(); return tree;
    };
  }
  return { ceo, state, events, renderer, dispose: () => cleanups.forEach(fn => fn()), ...module.exports, Panel: module.exports.CommandCenterPanel, writes: () => writes };
}
function nodes(tree) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(tree.props?.children)];
}
function text(tree) {
  if (typeof tree === 'string' || typeof tree === 'number') return String(tree);
  if (Array.isArray(tree)) return tree.map(text).join(' ');
  return tree?.props ? text(tree.props.children) : '';
}

test('CEO AI settings is visible without Advanced tools and opens just the CEO engine controls', async (t) => {
  const h = harness(); const render = h.renderer(h.Panel, { agent: h.ceo });
  t.after(h.dispose);
  const initial = await render();
  const button = nodes(initial).find(n => typeof n.props?.onClick === 'function' && text(n).trim() === 'AI settings');
  assert.ok(button, 'always-visible CEO AI settings button'); button.props.onClick();
  const opened = await render();
  const floor = nodes(opened).find(n => n.props?.engineOnly === true);
  assert.ok(floor, 'focused settings view reuses existing engine controls');
  const renderSettings = h.renderer(floor.type, floor.props);
  await renderSettings(); const loaded = await renderSettings();
  const selects = nodes(loaded).filter(n => n.props?.ariaLabel?.startsWith('CEO '));
  assert.equal(selects.length, 2);
  assert.equal(selects[0].props.value, 'claude'); assert.equal(selects[1].props.value, 'claude-opus-5-5');
  assert.match(text(selects[0]), /Gemini CLI/);
  assert.doesNotMatch(text(loaded), /Ian|dispatchViaMichael|commandCenter.directories/);
  assert.equal(h.writes(), 0, 'opening settings must not save config or restart anyone');
  const keys = nodes(loaded).find(n => text(n).trim() === 'Open Gemini API key settings');
  assert.ok(keys, 'direct door to Google Gemini, without ambiguous tabs'); keys.props.onClick();
  assert.equal(h.events.at(-1).type, 'cth:open-integrations');
  assert.equal(h.events.at(-1).detail.item, 'secret:GEMINI_API_KEY');
});

test('idle resource pause stays unobtrusive and automatic startup has no manual resume control', async (t) => {
  const h = harness('SleepOverlay.tsx');
  t.after(h.dispose);
  Object.assign(h.state.agents[1], { sleeping: true, status: 'sleeping' });
  const render = h.renderer(h.SleepOverlay, { ptyId: 'pty-god' });
  h.state.agents[1].ptyId = 'pty-worker';
  const renderWorker = h.renderer(h.SleepOverlay, { ptyId: 'pty-worker' });
  assert.equal(await render(), null, 'orchestrator does not get a pause overlay');
  assert.equal(await renderWorker(), null, 'a paused employee waits for work without an overlay');
  assert.equal(h.writes(), 0);
  h.state.agents[1].waking = true;
  const starting = await renderWorker();
  assert.match(text(starting), /Starting AI/);
  assert.doesNotMatch(text(starting), /AI paused|Resume AI/);
  assert.equal(nodes(starting).some(n => typeof n.props?.onClick === 'function'), false);
  assert.equal(h.writes(), 0);
});

test('Reports and the ready-to-read notice are visible without Advanced tools', async (t) => {
  const h = harness(); const render = h.renderer(h.Panel, { agent: h.ceo });
  t.after(h.dispose);
  const tree = await render();
  const entry = nodes(tree).find(n => typeof n.props?.onClick === 'function' && /^Reports/.test(text(n).trim()));
  assert.ok(entry, 'reports must be a primary tab');
  assert.match(text(tree), /reports available/i);
  entry.props.onClick();
  const opened = await render();
  assert.ok(nodes(opened).some(n => n.props?.library?.root === 'D:/Office'), 'opens the in-app report reader');
  assert.equal(h.writes(), 0);
});

test('configured CEO chat hides the one-time setup guide while AI settings stays available', async (t) => {
  const h = harness(); t.after(h.dispose);
  const render = h.renderer(h.Panel, { agent: h.ceo });
  const tree = await render();
  assert.doesNotMatch(text(tree), /Choose AI engine & model|Share your idea or attach files below/);
  assert.match(text(tree), /AI settings/);
});
