const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const load = require('./load-ts.cjs');
const modulePath = 'src/core/agentWake.ts';
const { agentWakeOptions } = fs.existsSync(path.join(__dirname, '..', modulePath)) ? load(modulePath) : {};
const { agentWakePlan } = fs.existsSync(path.join(__dirname, '..', modulePath)) ? load(modulePath) : {};
const agent = { id: 'graham', name: 'Graham', cwd: 'D:/Office', provider: 'claude', role: 'worker' };
const config = { defaultCommand: 'claude', autoMode: true, godProvider: 'claude', godModel: 'claude-sonnet-5-5' };
const plan = (card, saved) => {
  assert.equal(typeof agentWakeOptions, 'function');
  return agentWakeOptions({ agent, card, saved, config, exists: () => false });
};

test('wake uses the durable Codex command despite stale Claude registry metadata', () => {
  const card = { command: 'codex --model gpt-6.2-sol -a never -s workspace-write', model: 'gpt-6.2-sol', provider: 'codex', ptyId: 'pty-graham' };
  const before = JSON.stringify(card);
  const opts = plan(card);
  assert.equal(opts.command, 'codex');
  assert.equal(opts.provider, 'codex');
  assert.equal(opts.hive.provider, 'codex');
  assert.ok(!opts.args.includes('--permission-mode'));
  assert.equal(opts.args[opts.args.indexOf('--model') + 1], 'gpt-6.2-sol');
  assert.equal(JSON.stringify(card), before);
});

test('wake replaces a remembered Claude run with the approved Gemini recipe', () => {
  const saved = { id: 'pty-graham', cwd: 'D:/Old', command: 'claude', args: ['--model', 'claude-opus-5-5', '--permission-mode', 'bypassPermissions'], provider: 'claude', cols: 90, rows: 25, hive: agent, resumeSessionId: 'old-claude-id', requireResume: true };
  const before = JSON.stringify(saved);
  const opts = plan({ command: 'gemini --model flash --approval-mode=yolo', provider: 'gemini', model: 'flash', cwd: 'D:/Office' }, saved);
  assert.equal(opts.command, 'gemini'); assert.equal(opts.provider, 'gemini');
  assert.deepEqual(opts.args, ['--model', 'flash', '--approval-mode=yolo']);
  assert.equal(opts.hive.provider, 'gemini'); assert.equal(opts.cwd, 'D:/Office');
  assert.equal(opts.resume, false); assert.equal(opts.resumeSessionId, undefined);
  assert.equal(opts.requireResume, false); assert.equal(JSON.stringify(saved), before);
});

test('wake resumes a same-engine model change with the latest saved model', () => {
  const saved = { id: 'pty-graham', cwd: 'D:/Office', command: 'claude', args: ['--model', 'claude-opus-5-5'], provider: 'claude', cols: 90, rows: 25, hive: agent, resumeSessionId: 'same-session' };
  const opts = plan({ command: 'claude --model claude-opus-5-5', provider: 'claude', model: 'claude-sonnet-5-5' }, saved);
  assert.equal(opts.args[opts.args.indexOf('--model') + 1], 'claude-sonnet-5-5');
  assert.equal(opts.resume, true); assert.equal(opts.resumeSessionId, 'same-session');
  assert.equal(opts.cols, 90); assert.equal(opts.rows, 25); assert.equal(opts.isolate, false);
});

test('wake repairs a known binary/provider conflict and keeps explicit custom wrappers', () => {
  const repaired = plan({ command: 'codex --model gpt-6.2-sol', provider: 'claude', model: 'gpt-6.2-sol' });
  assert.equal(repaired.provider, 'codex');
  const wrapper = plan({ command: '"D:/Tools/My Wrapper.exe" --safe', provider: 'claude', model: 'claude-sonnet-5-5' });
  assert.equal(wrapper.command, 'D:/Tools/My Wrapper.exe'); assert.equal(wrapper.provider, 'claude');
  assert.ok(wrapper.args.includes('--safe'));
});

test('wake keeps a valid current worktree and falls back from a removed worktree', () => {
  assert.equal(typeof agentWakeOptions, 'function');
  const card = { command: 'codex', provider: 'codex', cwd: 'D:/Office', worktreePath: 'D:/Office/worktree' };
  assert.equal(agentWakeOptions({ agent, card, config, exists: () => true }).cwd, card.worktreePath);
  assert.equal(plan(card).cwd, card.cwd);
});

test('quoted Codex executables cannot inherit stale Claude flags or sessions', () => {
  const { argsWithAutoModeFlag } = load('src/shared/agentProvider.ts');
  for (const binary of ['"codex"', "'codex'", '"C:/Program Files/Tools/codex.exe"']) {
    const opts = plan({ command: `${binary} --model gpt-6.2-sol -a never -s workspace-write`, provider: 'claude', model: 'gpt-6.2-sol' },
      { command: 'claude', args: [], provider: 'claude', resumeSessionId: 'claude-session' });
    assert.equal(opts.provider, 'codex');
    assert.equal(opts.resume, false);
    assert.equal(opts.resumeSessionId, undefined);
    assert.ok(!argsWithAutoModeFlag(opts.args, true, opts.provider).includes('--permission-mode'));
  }
});

test('a two-wake publication preserves authored quoted prompts and empty arguments', () => {
  assert.equal(typeof agentWakePlan, 'function');
  const { spawnedCard } = load('src/shared/spawnedCard.ts');
  const { startedRowPatch } = load('src/renderer/src/hooks/startedRow.ts');
  const command = `claude --model claude-sonnet-5-5 --append-system-prompt 'Never edit "production" files.' ""`;
  let card = { ...agent, command, model: 'claude-sonnet-5-5', status: 'sleeping', sleeping: true, ptyId: 'pty-graham' };
  const first = agentWakePlan({ agent, card, config, exists: () => false });
  const event = spawnedCard({ ...agent, ptyId: first.options.id, provider: first.options.provider, command: first.recipeCommand });
  card = JSON.parse(JSON.stringify({ ...card, ...startedRowPatch(card, event) }));
  const second = agentWakePlan({ agent, card, saved: first.options, config, exists: () => false });
  assert.deepEqual(second.options.args, first.options.args);
  assert.equal(second.recipeCommand, command);
  assert.ok(second.options.args.includes('Never edit "production" files.'));
  assert.equal(second.options.args.at(-1), '');
});

test('structured-only wake preserves every argument and declines lossy publication', () => {
  assert.equal(typeof agentWakePlan, 'function');
  const args = ['--model', 'old', '--append-system-prompt', `Don't edit "production" files.`, '', '--', '--model', 'literal'];
  const saved = { command: 'claude', args, provider: 'claude', resumeSessionId: 'same-session' };
  const before = JSON.stringify(saved);
  const result = agentWakePlan({ agent, card: { model: 'claude-sonnet-5-5' }, saved, config, exists: () => false });
  assert.deepEqual(result.options.args, ['--model', 'claude-sonnet-5-5', ...args.slice(2)]);
  assert.equal(result.recipeCommand, undefined);
  assert.equal(result.options.resumeSessionId, 'same-session');
  assert.equal(JSON.stringify(saved), before);
});

test('representable structured fallback publishes a lossless model-updated recipe', () => {
  assert.equal(typeof agentWakePlan, 'function');
  const { tokenizeCommand } = load('src/shared/commandLine.ts');
  const saved = { command: 'claude', args: ['--append-system-prompt', 'Keep "quoted" text.', '', '--', 'literal'], provider: 'claude' };
  const result = agentWakePlan({ agent, card: { model: 'claude-sonnet-5-5' }, saved, config, exists: () => false });
  assert.deepEqual(tokenizeCommand(result.recipeCommand), [result.options.command, ...result.options.args]);
  assert.deepEqual(result.options.args.slice(0, 3), saved.args.slice(0, 3));
  assert.deepEqual(result.options.args.slice(3), ['--model', 'claude-sonnet-5-5', '--', 'literal']);
});
