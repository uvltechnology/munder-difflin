const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const load = require('./load-ts.cjs');
const maybe = file => fs.existsSync(path.join(__dirname, '..', file)) ? load(file) : {};
const view = maybe('src/renderer/src/components/agentRow/officeActivityView.ts');
const activityStore = maybe('src/renderer/src/store/officeActivity.ts');
const paused = { status: 'sleeping', sleeping: true, ptyId: 'pty-a', action: 'Sleeping' };
const activity = (kind, phase = 'arrived', extra = {}) => ({ kind, phase, changedAt: 1800000000000, ...extra });
const assigned = { assigned: true, keepAtDesk: true, assignments: [{ id: 'task-1', title: 'Prepare proof', kind: 'assigned' }], idleSince: null, changedAt: 1800000001000 };

test('assignment labels replace stale room visits while an AI pause stays honest', () => {
  const result = view.agentStatusView(paused, activity('billiards'), false, assigned);
  assert.equal(result.label, 'Assigned'); assert.match(result.detail, /Prepare proof/);
  assert.equal(result.status, 'idle'); assert.equal(result.aiPaused, true);
  assert.equal(view.officeActivityView(paused, activity('sleeping'), assigned).label, 'Assigned');
  assert.equal(paused.status, 'sleeping');
});

test('desk grace suppresses stale room labels and assignment never hides an actual crash or wake', () => {
  const grace = { ...assigned, assigned: false, assignments: [], idleSince: 1800000001000 };
  assert.equal(view.agentStatusView(paused, activity('pantry'), false, grace).label, 'At desk');
  assert.equal(view.agentStatusView({ ...paused, waking: true }, activity('pantry'), false, assigned).label, 'Waking');
  assert.equal(view.agentStatusView({ ...paused, exit: { verdict: 'crashed', exitCode: 2 } }, activity('pantry'), true, assigned).label, 'Crashed');
});

test('focus status shares room activity while naming a resource pause separately', () => {
  assert.equal(typeof view.agentStatusView, 'function');
  const result = view.agentStatusView(paused, activity('pantry'));
  assert.equal(result.label, 'Pantry'); assert.equal(result.detail, 'Pantry break');
  assert.equal(result.aiPaused, true);
  assert.equal(view.agentStatusView(paused).label, 'Idle');
});

test('focus status shows an actual crash instead of idle, sleeping, or typing', () => {
  assert.equal(typeof view.agentStatusView, 'function');
  const result = view.agentStatusView({ ...paused, status: 'idle', exit: { verdict: 'crashed', exitCode: 2 } }, activity('sleeping'), true);
  assert.equal(result.label, 'Crashed'); assert.equal(result.status, 'blocked');
  assert.match(result.detail, /2/); assert.equal(result.aiPaused, false);
});

test('focus status preserves actual work and unsubmitted typing over passive activities', () => {
  assert.equal(typeof view.agentStatusView, 'function');
  assert.equal(view.agentStatusView({ ...paused, sleeping: false, status: 'working' }, activity('sleeping')).status, 'working');
  assert.equal(view.agentStatusView({ ...paused, sleeping: false, status: 'idle' }, activity('pantry'), true).status, 'typing');
});

test('card labels distinguish actual floor activities from an AI resource pause', () => {
  assert.equal(typeof view.officeActivityView, 'function');
  for (const [kind, label, detail] of [
    ['pantry', 'Pantry', 'Pantry break'], ['playstation', 'Playing', 'Playing PlayStation'],
    ['billiards', 'Pool', 'Playing billiards'], ['sleeping', 'Sleeping', 'Sleeping in bed']
  ]) {
    const result = view.officeActivityView(paused, activity(kind));
    assert.equal(result.label, label); assert.equal(result.detail, detail);
    assert.equal(result.aiPaused, true); assert.equal(result.changedAt, 1800000000000);
  }
  assert.equal(view.officeActivityView(paused).label, 'Idle', 'engine pause alone does not mean an avatar is in bed');
  assert.equal(paused.action, 'Sleeping', 'display must not mutate engine state');
});

test('walking and waiting for a partner are never reported as sleeping or a game in progress', () => {
  assert.equal(typeof view.officeActivityView, 'function');
  assert.equal(view.officeActivityView(paused, activity('sleeping', 'walking')).label, 'Walking');
  assert.equal(view.officeActivityView(paused, activity('boardgames')).label, 'Waiting');
  for (const game of ['chess', 'checkers']) {
    const result = view.officeActivityView(paused, activity('boardgames', 'arrived', { game, partner: 'Ian' }));
    assert.equal(result.label.toLowerCase(), game); assert.match(result.detail, /with Ian/);
  }
});

test('real work and process lifetime take priority over a stale room snapshot', () => {
  assert.equal(typeof view.officeActivityView, 'function');
  for (const status of ['working', 'thinking', 'waiting', 'blocked', 'compacting', 'looping', 'ghost', 'typing']) {
    assert.equal(view.officeActivityView({ ...paused, status }, activity('sleeping')), undefined, status);
  }
  for (const extra of [{ exit: { verdict: 'finished' } }, { neverStarted: true }, { ptyId: undefined }]) {
    assert.equal(view.officeActivityView({ ...paused, ...extra }, activity('pantry')), undefined);
  }
  assert.equal(view.officeActivityView({ ...paused, waking: true }, activity('sleeping')).label, 'Waking');
});

test('scene activity subscriptions are per-agent, deduplicated and protected from obsolete scenes', () => {
  assert.equal(typeof activityStore.startOfficeActivitySession, 'function');
  const { useOfficeActivity, startOfficeActivitySession } = activityStore;
  const first = startOfficeActivitySession();
  first.publish('a', activity('pantry'));
  const before = useOfficeActivity.getState().byId.a;
  const other = useOfficeActivity.getState().byId.b;
  let changes = 0;
  const unsub = useOfficeActivity.subscribe(() => changes++);
  first.publish('a', activity('pantry'));
  assert.equal(changes, 0); assert.equal(useOfficeActivity.getState().byId.a, before);
  first.publish('b', activity('billiards'));
  assert.equal(useOfficeActivity.getState().byId.a, before); assert.equal(other, undefined);
  const second = startOfficeActivitySession();
  second.publish('a', activity('sleeping'));
  first.publish('a', activity('pantry')); first.dispose();
  assert.equal(useOfficeActivity.getState().byId.a.kind, 'sleeping');
  second.dispose(); assert.deepEqual(useOfficeActivity.getState().byId, {}); unsub();
});
