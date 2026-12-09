const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const jsx = require('react/jsx-runtime');

function setup() {
  const file = 'src/renderer/src/components/limits/GeminiConnection.tsx';
  assert.ok(fs.existsSync(file), 'Gemini API connection must have a visible menu row');
  let cursor = 0; const slots = [], effects = [], requests = []; let cleanup;
  const hooks = {
    useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = value; }]; },
    useEffect(effect, deps) { const i = cursor++; if (slots[i] !== deps[0]) { cleanup?.(); slots[i] = deps[0]; effects.push(effect); } }
  };
  global.window = { cth: { providerKeyHas: backend => {
    assert.equal(backend, 'google'); return new Promise((resolve, reject) => requests.push({ resolve, reject }));
  } } };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX }
  }).outputText;
  const module = { exports: {} };
  new Function('module', 'exports', 'require', code)(module, module.exports, id => {
    if (id === 'react') return hooks;
    if (id === 'react/jsx-runtime') return jsx;
    return new Proxy({}, { get: () => function() { return null; } });
  });
  return { ...module.exports, requests,
    read(refresh) { cursor = 0; const result = module.exports.useGeminiKeyPresence(refresh); while(effects.length) cleanup = effects.shift()(); return result; }
  };
}
function nodes(tree) { return !tree || typeof tree !== 'object' ? [] : Array.isArray(tree) ? tree.flatMap(nodes) : [tree, ...nodes(tree.props?.children)]; }
function text(tree) { return typeof tree === 'string' || typeof tree === 'number' ? String(tree) : Array.isArray(tree) ? tree.map(text).join('') : tree?.props ? text(tree.props.children) : ''; }

test('Gemini menu reports saved key separately from workers and unsupported quota percentages', () => {
  const api = setup(); let keyClicks = 0, engineClicks = 0;
  const tree = api.GeminiConnectionRow({ presence: 'saved', workers: 0, onKey: () => keyClicks++, onEngine: () => engineClicks++ });
  assert.match(text(tree), /Google Gemini/); assert.match(text(tree), /API key saved/);
  assert.match(text(tree), /0 workers set to Gemini/); assert.match(text(tree), /usage percentage.*not available/i);
  assert.doesNotMatch(text(tree), /0%|100%|connected successfully|validated/i);
  nodes(tree).find(n => text(n).trim() === 'API key settings').props.onClick();
  nodes(tree).find(n => text(n).trim() === 'CEO AI settings').props.onClick();
  assert.equal(keyClicks, 1); assert.equal(engineClicks, 1);
  for (const presence of ['missing', 'unreadable', 'checking']) {
    const row = api.GeminiConnectionRow({ presence, workers: 2 });
    assert.equal(nodes(row).some(n => n.props?.children === 'API key saved'), false);
  }
});

test('Gemini key refresh handles missing keys and failures, and ignores stale completions', async () => {
  const api = setup();
  assert.equal(api.read(0), 'checking'); api.requests[0].resolve(true); await Promise.resolve();
  assert.equal(api.read(0), 'saved');
  api.read(1); api.read(2); api.requests[2].resolve(false); await Promise.resolve();
  api.requests[1].resolve(true); await Promise.resolve(); assert.equal(api.read(2), 'missing');
  api.read(3); api.requests[3].reject(new Error('unavailable')); await Promise.resolve();
  assert.equal(api.read(3), 'unreadable');
});

test('the actual limits chip shows Gemini, counts assigned engines and opens settings without a restart', () => {
  const load = require('./load-ts.cjs');
  const slots = []; let cursor = 0; const actions = [];
  const hooks = {
    useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial;
      return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }]; },
    useRef(initial) { return hooks.useState({ current: initial })[0]; },
    useEffect() {}, useLayoutEffect() {}, useCallback(fn) { return fn; }
  };
  const state = { agents: [
    { id: 'god', isGod: true, provider: 'claude' }, { id: 'a', provider: 'gemini' }, { id: 'b', command: 'gemini --model gemini-2.5-pro' }
  ], select: id => actions.push(['select', id]), requestCommandCenterTab: tab => actions.push(['tab', tab]) };
  const store = selector => selector(state); store.getState = () => state;
  const mock = new Proxy({}, { get: () => function() { return null; } });
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync('src/renderer/src/components/limits/LimitsChip.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX }
  }).outputText;
  new Function('module', 'exports', 'require', code)(module, module.exports, id => {
    if (id === 'react') return hooks;
    if (id === 'react/jsx-runtime') return jsx;
    if (id === 'react-i18next') return { useTranslation: () => ({ t: key => key, i18n: { language: 'en' } }) };
    if (id === '@/store/store') return { useStore: store };
    if (id.startsWith('@shared/')) return load(`src/shared/${id.slice(8)}.ts`);
    if (id === './limitsView') return load('src/renderer/src/components/limits/limitsView.ts');
    if (id === './GeminiConnection') return { useGeminiKeyPresence: () => 'saved', GeminiConnectionRow: function GeminiConnectionRow() {} };
    if (id === '../integrations/integrationsNav') return { openIntegrations: item => actions.push(['keys', item]) };
    if (id === '../integrations/integrationsModel') return load('src/renderer/src/components/integrations/integrationsModel.ts');
    return mock;
  });
  const render = () => { cursor = 0; return module.exports.LimitsChip(); };
  const initial = render();
  assert.match(text(initial), /GeminiAPI key saved/);
  nodes(initial).find(n => n.type === 'button' && n.props['aria-haspopup'] === 'dialog').props.onClick();
  let row = nodes(render()).find(n => n.type?.name === 'GeminiConnectionRow');
  assert.equal(row.props.presence, 'saved'); assert.equal(row.props.workers, 2);
  row.props.onKey(); assert.deepEqual(actions.pop(), ['keys', 'secret:GEMINI_API_KEY']);
  nodes(render()).find(n => n.type === 'button' && n.props['aria-haspopup'] === 'dialog').props.onClick();
  row = nodes(render()).find(n => n.type?.name === 'GeminiConnectionRow'); row.props.onEngine();
  assert.deepEqual(actions, [['select', 'god'], ['tab', 'engine']], 'selection/navigation only, no save or restart');
});
