const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-ts.cjs');
const view = load('src/renderer/src/components/limits/limitsView.ts');
const now = 1800000000000;
const engine = (name, extra = {}) => ({ engine: name, state: 'no-reading', windows: [], plan: null, asOf: null, apiKey: false, fromAgent: null, source: null, failed: false, ...extra });

test('the all-engines chip keeps authenticated Claude visible while waiting for its first usage reading', () => {
  assert.equal(typeof view.chipReadings, 'function');
  const claude = engine('claude', { plan: 'pro' });
  const codex = engine('codex', { state: 'ok', windows: [{ kind: 'weekly', usedPercent: 70, resetsAt: now + 60000 }] });
  const cells = view.chipReadings([claude, codex, engine('grok', { state: 'not-installed' })], ['claude', 'codex', 'grok'], now);
  assert.deepEqual(cells.map(c => c.e.engine), ['claude', 'codex']);
  assert.equal(cells[0].e.plan, 'pro');
  assert.equal(cells[0].w, null, 'do not invent a Claude percentage from another engine');
  assert.equal(cells[1].w.usedPercent, 70);
});

test('an expired reading becomes pending without hiding the installed engine or reporting the old percentage', () => {
  assert.equal(typeof view.chipReadings, 'function');
  const claude = engine('claude', { state: 'ok', windows: [{ kind: '5h', usedPercent: 21, resetsAt: now - 1 }] });
  const cells = view.chipReadings([claude], ['claude'], now);
  assert.equal(cells.length, 1);
  assert.equal(cells[0].w, null);
  assert.equal(claude.windows[0].usedPercent, 21, 'leave the original timestamped reading intact for the detail panel');
});

test('a fresh Claude reading replaces the pending label and explicit hidden-engine choices remain respected', () => {
  assert.equal(typeof view.chipReadings, 'function');
  const claude = engine('claude', { state: 'ok', windows: [{ kind: 'weekly', usedPercent: 21, resetsAt: now + 60000 }] });
  assert.equal(view.chipReadings([claude], ['claude'], now)[0].w.usedPercent, 21);
  assert.deepEqual(view.chipReadings([claude], ['codex'], now), []);
  assert.equal(view.chipReadings([engine('claude', { state: 'not-available', apiKey: true })], ['claude'], now)[0].w, null);
});
