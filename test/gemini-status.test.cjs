const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const load = require('./load-ts.cjs');
const { inferAgentProvider } = load('src/shared/agentProvider.ts');

function evaluate(source, bindings) {
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  return new Function(...Object.keys(bindings), js)(...Object.values(bindings));
}

function storeFor(provider = 'gemini') {
  const agent = { id: 'worker', ptyId: 'pty', provider, command: provider, status: 'working', action: 'using browser', carrying: 'Read' };
  const state = { agents: [agent], updateAgent: (_id, patch) => Object.assign(agent, patch), pushFeed: () => {}, bumpToolCount: () => {} };
  const useStore = selector => selector(state);
  useStore.getState = () => state;
  return { agent, useStore };
}

function hookEvents(provider) {
  const f = storeFor(provider);
  let onEvent;
  const source = fs.readFileSync('src/renderer/src/hooks/useHive.ts', 'utf8');
  // Run the actual registered hook handler, with external services held inert.
  const handler = source.slice(source.indexOf('  // 2) Drive avatars'), source.indexOf('  // Main has typed the first byte'));
  evaluate(handler, {
    useEffect: fn => fn(), window: { cth: { onHiveHookEvent: fn => { onEvent = fn; } } },
    useStore: f.useStore, inferAgentProvider,
    breakerLevel: { current: {} }, openQuestions: { note: () => null, isOpen: () => false },
    compactTypedAt: { current: {} }, handoffInBox: { current: {} }, compactAtTurnEnd: { current: undefined },
    codexSizeDue: { current: new Set() }, stationForTool: () => ({ station: 'desk', carry: undefined })
  });
  return { ...f, note: (event, extra = {}) => onEvent({ agentId: 'worker', event, ...extra }) };
}

test('Gemini quiet notifications and child completion do not end its hook-reported turn', () => {
  const f = hookEvents('gemini');
  f.note('UserPromptSubmit');
  f.note('Notification', { message: 'waiting for input' });
  assert.equal(f.agent.status, 'working');
  f.note('SubagentStop');
  assert.equal(f.agent.status, 'working');
  for (const end of ['Stop', 'StopFailure', 'SessionStart']) {
    f.note('UserPromptSubmit');
    f.note(end);
    assert.equal(f.agent.status, 'idle', end);
  }
});

test('Gemini permission hooks still wait and other providers retain quiet-notification status', () => {
  const gemini = hookEvents('gemini');
  gemini.note('Notification', { message: 'Permission required: confirm this action' });
  assert.equal(gemini.agent.status, 'waiting');
  const claude = hookEvents('claude');
  claude.note('Notification', { message: 'waiting for input' });
  assert.equal(claude.agent.status, 'idle');
});

test('the floor silence sweep leaves Gemini working while retaining its existing fallback for other providers', async () => {
  const gemini = storeFor('gemini'), claude = storeFor('claude');
  claude.agent.id = 'other'; claude.agent.ptyId = 'pty-other';
  gemini.useStore.getState().agents.push(claude.agent);
  gemini.useStore.getState().updateAgent = (id, patch) => Object.assign(gemini.useStore.getState().agents.find(a => a.id === id), patch);
  let poll;
  const source = fs.readFileSync('src/renderer/src/hooks/useHive.ts', 'utf8');
  const effect = source.slice(source.indexOf('  // 2e) PROVIDER'), source.indexOf('  // 3) Wake agents'));
  evaluate(effect, {
    useEffect: fn => fn(), config: { onboardingComplete: true }, useStore: gemini.useStore, inferAgentProvider,
    setInterval: fn => { poll = fn; return 1; }, clearInterval: () => {},
    window: { cth: { listPtys: async () => [{ id: 'pty', lastOutputAt: 1 }, { id: 'pty-other', lastOutputAt: 1 }] } },
    ptyLastOutput: { current: {} }, openQuestions: { isOpen: () => false }, forgetExitedTerminals: () => {},
    breakerLevel: { current: {} }, bootGraceUntil: { current: {} }, QUIESCE_POLL_MS: 4000, QUIESCE_IDLE_MS: 12000
  });
  await poll();
  assert.equal(gemini.agent.status, 'working');
  assert.equal(claude.agent.status, 'idle');
});

test('the mounted terminal parser cannot drift Gemini idle or override its hook action', () => {
  const f = storeFor('gemini');
  const timers = new Map(); let next = 0;
  const source = fs.readFileSync('src/renderer/src/hooks/usePtyParser.ts', 'utf8');
  const mod = { exports: {} };
  evaluate(source, {
    exports: mod.exports, module: mod,
    window: { setTimeout: fn => { timers.set(++next, fn); return next; }, clearTimeout: id => timers.delete(id) },
    require: name => {
      if (name === 'react') return { useCallback: fn => fn, useEffect: () => {}, useRef: value => ({ current: value }) };
      if (name === '@/store/store') return { useStore: f.useStore };
      if (name === '@/store/openQuestions') return { openQuestions: { isOpen: () => false } };
      if (name === '@/components/ansiText') return load('src/renderer/src/components/ansiText.ts');
      if (name.endsWith('shared/agentProvider')) return { inferAgentProvider };
      throw new Error(name);
    }
  });
  const parser = mod.exports.usePtyParser('worker');
  parser('Exploring Interface Elements');
  for (const fire of timers.values()) fire();
  assert.equal(f.agent.status, 'working');
  assert.equal(f.agent.action, 'using browser');
});
