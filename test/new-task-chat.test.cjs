const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const load = require('./load-ts.cjs');
const file = 'src/renderer/src/components/newTaskChatModel.ts';
const model = fs.existsSync(file) ? load(file) : {};
const resetsModel = load('src/renderer/src/components/chatResetState.ts');
const ready = { id: 'god', name: 'CEO', cwd: 'D:/Office', provider: 'claude', status: 'idle', ptyId: 'pty-god' };
const ts = require('typescript');

function chatHarness(initial = {}) {
  const filename = 'src/renderer/src/components/NewTaskChat.tsx';
  assert.ok(fs.existsSync(filename), 'Chat needs a visible New task / Clear chat control');
  let slots = [], cursor = 0;
  const calls = [], memory = new Map();
  const hooks = { useState(initial) { const n = cursor++; if (!(n in slots)) slots[n] = typeof initial === 'function' ? initial() : initial; return [slots[n], v => { slots[n] = typeof v === 'function' ? v(slots[n]) : v; }]; }, useRef(initial) { return hooks.useState({ current: initial })[0]; }, useEffect() {}, useLayoutEffect() {} };
  const state = { agents: [initial.agent || ready], messageQueues: {}, sentLog: initial.receipt ? { god: [initial.receipt] } : {}, drafts: { god: 'My next task' }, setDraft(id, text) { state.drafts[id] = text; }, enqueueMessage(id, text, meta) { calls.push({ id, text, meta }); state.messageQueues[id] = [{ id: 'clear-1', text, ts: 1 }]; state.sentLog[id] = [{ id: 'clear-1', text, status: 'queued' }]; } };
  const store = fn => fn(state); store.getState = () => state;
  global.window = { localStorage: { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value), removeItem: key => memory.delete(key) }, cth: { platform: 'win32', trackMessageSent() {}, historyPage: async () => ({ ok: true, fileId: 'old', end: 100, items: [{ text: 'Old reply' }] }) } };
  if (initial.marker) memory.set(model.chatScope(ready, 'win32'), JSON.stringify(initial.marker));
  const resets = resetsModel.createChatResetStore(() => window.localStorage);
  const resetView = agent => {
    const scope = model.chatScope(agent, 'win32'), snapshot = resets.snapshot(scope);
    return { scope, ...resetsModel.chatResetView(snapshot, state.messageQueues[agent.id] ?? [], state.sentLog[agent.id]?.find(e => e.id === snapshot.boundary?.queueId)) };
  };
  const empty = new Proxy({}, { get: () => () => null });
  const req = id => {
    if (id === 'react') return hooks;
    if (id === 'react/jsx-runtime') return require(id);
    if (id === '@/store/store') return { useStore: store };
    if (id === './newTaskChatModel') return load(file);
    if (id === './chatResetState') return { chatResets: resets };
    if (id === './useChatReset') return { useChatReset: resetView, chatSubmissionBlock: agent => resetView(agent).sendBlockedReason };
    if (id === '@/store/openQuestions') return { useQuestionOpen: () => false };
    if (id === './terminalPool') return { useHasTerminalDraft: () => false, terminalAutomationBlockFor: () => null };
    if (id === './terminalFontSize') return { useTerminalFontSize: () => 12 };
    if (id === 'react-i18next') return { useTranslation: () => ({ t: key => key }) };
    if (id === '@/i18n/useDirection') return { useRtl: () => false };
    if (id === '@shared/attachDialog') return { attachWants: () => [] };
    if (id === './MessageQueueComposer') return { MessageQueueComposer: function Composer() {}, requestComposerFocus() {} };
    if (id === './HistoryView') return { HistoryView: function History() {} };
    if (id === './PixelButton') return { PixelButton: function Button() {} };
    return empty;
  };
  const compile = file => {
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
    const mod = { exports: {} }; new Function('module', 'exports', 'require', code)(mod, mod.exports, req); return mod.exports;
  };
  const component = compile(filename), componentSlots = slots;
  let composer, composerSlots = [];
  return { calls, state, memory, resets, resetView: () => resetView(state.agents[0]), render() { cursor = 0; slots = componentSlots; return component.NewTaskChat({ agent: state.agents[0] }); }, renderComposer() { composer ??= compile('src/renderer/src/components/MessageQueueComposer.tsx'); cursor = 0; slots = composerSlots; return composer.MessageQueueComposer({ agent: state.agents[0] }); } };
}
function nodes(tree) { if (Array.isArray(tree)) return tree.flatMap(nodes); return tree?.props ? [tree, ...nodes(tree.props.children)] : []; }
const text = tree => typeof tree === 'string' ? tree : Array.isArray(tree) ? tree.map(text).join('') : tree?.props ? text(tree.props.children) : '';

test('new task uses the provider clear command and refuses active, unanswered or queued work', () => {
  assert.equal(typeof model.newTaskAvailability, 'function');
  for (const provider of ['claude', 'gemini', 'codex']) assert.equal(model.newTaskAvailability({ ...ready, provider }, 0, false, false).command, '/clear');
  assert.equal(model.newTaskAvailability({ ...ready, provider: 'opencode' }, 0, false, false).command, '/new');
  assert.equal(model.newTaskAvailability({ ...ready, provider: 'qwen' }, 0, false, false).command, null);
  for (const [agent, queue, question, draft] of [
    [{ ...ready, status: 'working' }, 0, false, false],
    [{ ...ready, exit: { verdict: 'crashed' } }, 0, false, false],
    [{ ...ready, ptyId: undefined }, 0, false, false],
    [ready, 1, false, false], [ready, 0, true, false], [ready, 0, false, true]
  ]) assert.ok(model.newTaskAvailability(agent, queue, question, draft).reason);
});

test('an unsupported proxy engine cannot enqueue a reset that would become an ordinary prompt', async () => {
  const h = chatHarness({ agent: { ...ready, provider: 'qwen' } });
  const button = nodes(h.render()).find(n => /New task.*Clear chat/.test(text(n)) && typeof n.props.onClick === 'function');
  assert.equal(button.props.disabled, true); await button.props.onClick();
  assert.equal(h.calls.length, 0); assert.equal(h.memory.size, 0);
});

test('clear boundary hides only the old transcript and retains every new item or session', () => {
  assert.equal(typeof model.chatAfterBoundary, 'function');
  const before = { fileId: 'old', start: 0, end: 200, atStart: false, items: [
    { id: 'old', offset: 1, at: 1 }, { id: 'new', offset: 100, at: 2 }
  ] };
  const boundary = { fileId: 'old', end: 100, at: 10 };
  const next = model.chatAfterBoundary(before, boundary);
  assert.deepEqual(next.items.map(x => x.id), ['new']); assert.equal(next.atStart, true);
  assert.deepEqual(before.items.map(x => x.id), ['old', 'new'], 'the original transcript window is untouched');
  const changed = { ...before, fileId: 'new-session' };
  assert.equal(model.chatAfterBoundary(changed, boundary), changed);
  assert.equal(model.chatAfterBoundary(before, null), before);
});

test('clear markers survive remounts without sharing a boundary across offices or employees', () => {
  assert.equal(typeof model.chatScope, 'function');
  assert.equal(model.chatScope(ready, 'win32'), model.chatScope({ ...ready, cwd: 'd:\\Office\\' }, 'win32'));
  assert.notEqual(model.chatScope(ready, 'win32'), model.chatScope({ ...ready, cwd: 'D:/Other' }, 'win32'));
  assert.notEqual(model.chatScope(ready, 'win32'), model.chatScope({ ...ready, id: 'lichty' }, 'win32'));
  for (const platform of ['linux', 'darwin']) {
    assert.notEqual(model.chatScope({ ...ready, cwd: '/tmp/Office' }, platform), model.chatScope({ ...ready, cwd: '/tmp/office' }, platform));
    assert.notEqual(model.chatScope({ ...ready, cwd: '/tmp/a\\b' }, platform), model.chatScope({ ...ready, cwd: '/tmp/a/b' }, platform));
    assert.equal(model.chatScope({ ...ready, cwd: '/tmp/Office/' }, platform), model.chatScope({ ...ready, cwd: '/tmp/Office' }, platform));
  }
  const marker = { fileId: 'file', end: 100, at: 200, queueId: 'clear-1' };
  assert.deepEqual(model.parseChatBoundary(JSON.stringify(marker)), marker);
  for (const value of ['null', '{', '{}', JSON.stringify({ ...marker, end: -1 }), JSON.stringify({ ...marker, at: 'bad' })]) assert.equal(model.parseChatBoundary(value), null);
});

test('visible clear control queues exactly one provider reset and starts a clean view only after capture succeeds', async () => {
  const h = chatHarness(); let tree = h.render();
  const button = nodes(tree).find(n => /New task.*Clear chat/.test(text(n)) && typeof n.props.onClick === 'function');
  assert.ok(button); assert.ok(!button.props.disabled);
  await button.props.onClick(); tree = h.render();
  assert.deepEqual(h.calls, [{ id: 'god', text: '/clear', meta: { fromHuman: true } }]);
  const history = nodes(tree).find(n => n.type?.name === 'History');
  assert.equal(history.props.startAfter.fileId, 'old'); assert.equal(history.props.startAfter.end, 100);
  assert.match(text(tree), /queued/i); assert.doesNotMatch(text(tree), /New task ready/);
  assert.ok(h.resetView().sendBlockedReason);
  h.state.messageQueues.god = []; h.state.sentLog.god[0].status = 'delivered';
  tree = h.render(); assert.match(text(tree), /New task ready/);
  assert.equal(h.resetView().sendBlockedReason, undefined);
});

test('a withdrawn reset cannot silently send the next task in an uncleared conversation', async () => {
  const h = chatHarness();
  await nodes(h.render()).find(n => /New task.*Clear chat/.test(text(n)) && typeof n.props.onClick === 'function').props.onClick();
  h.state.messageQueues.god = []; h.state.sentLog.god[0].status = 'dropped';
  let tree = h.render();
  assert.ok(h.resetView().sendBlockedReason);
  const resume = nodes(tree).find(n => text(n) === 'Use current conversation');
  resume.props.onClick(); tree = h.render();
  assert.equal(h.resetView().sendBlockedReason, undefined);
  assert.equal(h.calls.length, 1, 'resuming the current view must not send another reset');
});

test('failed history capture and work arriving during capture never clear or enqueue a reset', async () => {
  for (const mode of ['failure', 'work']) {
    const h = chatHarness(); const tree = h.render();
    window.cth.historyPage = async () => {
      if (mode === 'failure') throw new Error('Cannot read transcript');
      h.state.agents = [{ ...ready, status: 'working' }];
      return { ok: true, fileId: 'old', end: 100 };
    };
    await nodes(tree).find(n => /New task.*Clear chat/.test(text(n)) && typeof n.props.onClick === 'function').props.onClick();
    const next = h.render(); assert.equal(h.calls.length, 0); assert.equal(h.memory.size, 0);
    assert.ok(nodes(next).some(n => n.props.role === 'alert'));
  }
});

test('restored unconfirmed receipts leave deliberate recovery available and block the ordinary Terminal composer', () => {
  for (const status of ['queued', 'sent', 'failed', 'dropped']) {
    const marker = { fileId: 'old', end: 100, at: 42, queueId: 'old-reset' };
    const h = chatHarness({ marker, receipt: { id: 'old-reset', text: '/clear', status } });
    let composer = h.renderComposer();
    const send = nodes(composer).find(n => n.props.dataAttrs?.['data-cth-ignite']);
    assert.equal(send.props.disabled, true); send.props.onClick();
    nodes(composer).find(n => n.type === 'textarea').props.onKeyDown({ key: 'Enter', preventDefault() {} });
    assert.equal(h.calls.length, 0);
    const tree = h.render(), recovery = nodes(tree).find(n => text(n) === 'Use current conversation');
    assert.ok(recovery, `${status} without an actual queue owner must be recoverable`);
    assert.doesNotMatch(text(tree), /AI reset is queued/);
    recovery.props.onClick();
    composer = h.renderComposer();
    assert.equal(nodes(composer).find(n => n.props.dataAttrs?.['data-cth-ignite']).props.disabled, false);
    assert.equal(h.state.drafts.god, 'My next task'); assert.equal(h.calls.length, 0); assert.equal(h.memory.size, 0);
  }
  const h = chatHarness({ marker: { fileId: 'old', end: 100, at: 42, queueId: 'done-reset' }, receipt: { id: 'done-reset', status: 'delivered' } });
  assert.equal(nodes(h.renderComposer()).find(n => n.props.dataAttrs?.['data-cth-ignite']).props.disabled, false);
});

test('the actual Clear all action cannot strand the shared draft behind an orphaned queued receipt', async () => {
  const h = chatHarness();
  await nodes(h.render()).find(n => /New task.*Clear chat/.test(text(n)) && typeof n.props.onClick === 'function').props.onClick();
  h.state.messageQueues.god.push({ id: 'other', text: 'Automation notice' });
  const source = fs.readFileSync('src/renderer/src/store/store.ts', 'utf8');
  const ast = ts.createSourceFile('store.ts', source, ts.ScriptTarget.Latest, true); let action;
  const visit = node => { if (ts.isPropertyAssignment(node) && node.name.getText(ast) === 'clearQueue') action = node.initializer.getText(ast); ts.forEachChild(node, visit); }; visit(ast);
  assert.ok(action); const withdrawn = [];
  const js = ts.transpileModule(`const action = ${action};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const clear = new Function('set', 'tellMainWithdrawn', 'persistQueues', `${js};return action;`)(update => Object.assign(h.state, update(h.state)), ids => withdrawn.push(...ids), () => {});
  clear('god'); assert.deepEqual(withdrawn, ['clear-1', 'other']); assert.equal(h.state.sentLog.god[0].status, 'queued');
  const tree = h.render(); assert.doesNotMatch(text(tree), /AI reset is queued/);
  assert.ok(nodes(tree).find(n => text(n) === 'Use current conversation'));
  assert.ok(h.resetView().sendBlockedReason); assert.equal(h.state.drafts.god, 'My next task');
});

test('reset subscriptions synchronize composers, persist confirmed boundaries, and release only their own preparation', () => {
  const values = new Map(); const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  const store = resetsModel.createChatResetStore(() => storage);
  const scope = model.chatScope(ready, 'win32'); let chat = 0, terminal = 0, other = 0;
  const stopChat = store.subscribe(scope, () => chat++), stopTerminal = store.subscribe(scope, () => terminal++);
  store.subscribe('other-office', () => other++);
  const owner = store.begin(scope); assert.ok(owner); assert.equal(store.begin(scope), null);
  store.end(scope, owner); const nextOwner = store.begin(scope); store.end(scope, owner);
  assert.equal(store.snapshot(scope).preparing, nextOwner, 'old cleanup cannot release a newer request');
  store.end(scope, nextOwner);
  const marker = { fileId: 'file', end: 100, at: 42, queueId: 'clear-1', confirmed: true };
  store.publish(scope, marker); assert.equal(chat, terminal); assert.ok(chat > 0); assert.equal(other, 0);
  const remount = resetsModel.createChatResetStore(() => storage); assert.deepEqual(remount.snapshot(scope).boundary, marker);
  assert.equal(remount.snapshot(model.chatScope({ ...ready, cwd: 'D:/Other' }, 'win32')).boundary, null);
  const posixA = model.chatScope({ ...ready, cwd: '/tmp/Office' }, 'linux'), posixB = model.chatScope({ ...ready, cwd: '/tmp/office' }, 'linux');
  store.publish(posixA, marker); assert.equal(store.snapshot(posixB).boundary, null);
  store.publish(scope, null); assert.equal(store.snapshot(scope).boundary, null); assert.equal(values.has(scope), false);
  stopChat(); stopTerminal();
});
