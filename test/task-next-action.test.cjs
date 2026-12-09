const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-ts.cjs');
const { taskBagModel } = load('src/shared/taskBags.ts');
const { officeTaskViews } = load('src/shared/officeWorkflow.ts');
const { taskNextAction } = load('src/shared/taskNextAction.ts');

const at = '2026-12-07T00:00:00.000Z';
const members = {
  ceo: { id: 'ceo', name: 'Setsuna', isGod: true },
  manager: { id: 'manager', name: 'Sumeragi', role: 'Office Manager' },
  queued: { id: 'queued', name: 'Marina' },
  accepted: { id: 'accepted', name: 'Ian' },
  active: { id: 'active', name: 'Lichty' }
};
const child = (id, assignee, status = 'todo', extra = {}) => ({ id, title: id, parentTaskId: 'root', assignee, status, ...extra });
function reported(id, assignee, state) {
  const report = { messageId: `${id}-report`, employeeId: assignee, status: state === 'changes_requested' ? 'submitted' : state,
    summary: 'Employee update', nextStep: 'Prepare report', blocker: '', output: 'draft.md', createdAt: at, receivedAt: at };
  return child(id, assignee, 'doing', { workflow: 'logica', officeReport: report,
    ...(state === 'changes_requested' ? { officeReview: { messageId: `${id}-review`, reviewerId: 'manager', reportId: report.messageId,
      decision: 'changes_requested', summary: 'Revise the draft', createdAt: at, receivedAt: at } } : {}) });
}
function bag(children = [], root = {}) {
  const rows = [{ id: 'root', title: 'Campaign', isMainTask: true, assignee: 'ceo', status: 'todo', ...root }, ...children];
  const model = taskBagModel(rows, officeTaskViews(rows, members), members, 'Sumeragi');
  assert.equal(model.bags.length, 1);
  return model.bags[0];
}

test('a live child owns the next report instead of its todo main container', () => {
  const value = bag([child('work', 'active', 'doing')]);
  assert.equal(value.state, 'working');
  const action = taskNextAction(value);
  assert.equal(action.label, 'In progress');
  assert.equal(action.person, 'Lichty');
});

for (const state of ['doing', 'working', 'changes_requested']) {
  test(`${state} employee work takes precedence over earlier accepted and queued envelopes`, () => {
    const active = state === 'doing' ? child('work', 'active', 'doing') : reported('work', 'active', state);
    const value = bag([child('queue', 'queued'), reported('accepted-work', 'accepted', 'accepted'), active]);
    assert.equal(value.state, 'working');
    assert.equal(taskNextAction(value).person, 'Lichty');
  });
}

test('accepted work takes precedence over a queued employee without claiming reported progress', () => {
  const value = bag([child('queue', 'queued'), reported('accepted-work', 'accepted', 'accepted')]);
  const action = taskNextAction(value);
  assert.equal(action.person, 'Ian');
  assert.match(action.label, /accepted|waiting/i);
  assert.doesNotMatch(action.detail, /is preparing|in progress/i);
});

test('queued and awaiting-update work shows the waiting employee without inventing progress', () => {
  for (const queued of [child('queue', 'queued'), child('queue', 'queued', 'todo', { workflow: 'logica' })]) {
    const value = bag([queued]);
    assert.equal(value.state, 'not-started');
    const action = taskNextAction(value);
    assert.equal(action.person, 'Marina');
    assert.match(action.label, /waiting/i);
    assert.doesNotMatch(action.detail, /is preparing|in progress/i);
  }
});

test('an empty root waits for delegation even if its own status says doing', () => {
  for (const status of ['todo', 'doing']) {
    const action = taskNextAction(bag([], { status }));
    assert.equal(action.person, 'Sumeragi');
    assert.match(action.label, /waiting/i);
    assert.match(action.detail, /no employee assignment/i);
  }
});

test('questions, verifier review and posting retain their existing precedence', () => {
  const waiting = bag([child('question', 'active', 'doing', { humanQA: [{ q: 'Which account?' }] })]);
  waiting.posting = { state: 'approved' };
  assert.equal(taskNextAction(waiting).label, 'Kailangan ng sagot mo');
  assert.equal(taskNextAction(waiting).person, 'You');

  const review = bag([reported('submitted', 'active', 'submitted')]);
  review.posting = { state: 'approved' };
  assert.equal(taskNextAction(review).label, 'For review');
  assert.equal(taskNextAction(review).person, 'Sumeragi');

  const done = bag([], { status: 'done' });
  done.posting = { state: 'approved' };
  assert.equal(taskNextAction(done).label, 'Ready to post');
  done.posting = { state: 'assigned' };
  assert.equal(taskNextAction(done).label, 'Posting assigned');
  done.archived = true;
  assert.equal(taskNextAction(done).label, 'Archived');
});
