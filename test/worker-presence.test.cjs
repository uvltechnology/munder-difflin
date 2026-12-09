const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const load = require('./load-ts.cjs');
const file = 'src/shared/workerPresence.ts';
const api = fs.existsSync(path.join(__dirname, '..', file)) ? load(file) : {};
const task = (id, assignee, status = 'todo', extra = {}) => ({ id, title: id, assignee, status, ...extra });
const workflow = (tasks = []) => ({ managerId: 'manager', members: [], tasks });

test('ongoing task ownership includes blocked and owner questions without inventing engine work', () => {
  assert.equal(typeof api.workerAssignments, 'function');
  const tasks = [task('todo', 'a'), task('doing', 'b', 'doing'), task('blocked', 'c', 'blocked'),
    task('question', 'd', 'todo', { humanQA: [{ q: 'Which account?' }] }), task('done', 'e', 'done')];
  const assigned = api.workerAssignments(tasks, workflow());
  assert.equal(assigned.a[0].kind, 'assigned');
  assert.equal(assigned.b[0].kind, 'assigned');
  assert.equal(assigned.c[0].kind, 'blocked');
  assert.equal(assigned.d[0].kind, 'owner-waiting');
  assert.equal(assigned.e, undefined);
  assert.equal(tasks[0].status, 'todo');
});

for (const [name, status] of [['omitted', undefined], ['null', null], ['unrecognized', 'working']]) {
  test(`${name} raw status keeps real assignments seated until one hour after their removal`, () => {
    const rawStatus = status === undefined ? {} : { status };
    const tasks = [
      { id: 'root', title: 'Campaign', assignee: 'ceo', status: 'todo', isMainTask: true },
      { id: 'work', title: 'Prepare proof', assignee: 'a', parentTaskId: 'root', ...rawStatus },
      { id: 'question', title: 'Review account', assignee: 'b', parentTaskId: 'root', humanQA: [{ q: 'Which account?' }], ...rawStatus }
    ];
    const original = structuredClone(tasks);
    const assigned = api.workerAssignments(tasks, workflow());
    assert.equal(assigned.a?.[0].kind, 'assigned');
    assert.equal(assigned.b?.[0].kind, 'owner-waiting');
    assert.deepEqual(tasks, original, 'presence normalization must not rewrite raw task data');

    const clock = new api.WorkerPresenceClock();
    clock.update(['a', 'b'], assigned, 0);
    let presence = clock.update(['a', 'b'], assigned, 3_600_001);
    assert.equal(presence.a.keepAtDesk, true);
    assert.equal(presence.b.keepAtDesk, true);

    const archived = [{ ...tasks[0], taskBagArchivedAt: '2026-12-07' }, ...tasks.slice(1)];
    const none = api.workerAssignments(archived, workflow());
    assert.deepEqual(none, {}, 'raw ancestry must still hide archived assignments');
    presence = clock.update(['a', 'b'], none, 3_600_002);
    assert.equal(presence.a.idleSince, 3_600_002);
    assert.equal(clock.update(['a', 'b'], none, 7_200_001).b.keepAtDesk, true);
    assert.equal(clock.update(['a', 'b'], none, 7_200_002).b.keepAtDesk, false);
  });
}

test('containers and archived or memory-saved ancestry do not hold staff busy', () => {
  assert.equal(typeof api.workerAssignments, 'function');
  const tasks = [task('root', 'ceo', 'todo', { isMainTask: true }), task('leaf', 'a', 'doing', { parentTaskId: 'root' }),
    task('empty', 'manager', 'todo', { isMainTask: true }),
    task('archived', 'ceo', 'todo', { isMainTask: true, taskBagArchivedAt: '2026-12-07' }), task('old', 'b', 'doing', { parentTaskId: 'archived' }),
    task('saved', 'c', 'blocked', { legacyMemoryArchivedAt: '2026-12-07' })];
  const assigned = api.workerAssignments(tasks, workflow());
  assert.deepEqual(Object.keys(assigned), ['a']);
  assert.equal(assigned.a[0].id, 'leaf');
});

test('only a current submitted report creates real manager review work and acceptance ends it', () => {
  assert.equal(typeof api.workerAssignments, 'function');
  const raw = [task('proof', 'a', 'doing')];
  const report = { id: 'proof', assignee: 'a', title: 'Proof', state: 'for_review', report: { employeeId: 'a', status: 'submitted', messageId: 'report-1' }, review: null };
  const assigned = api.workerAssignments(raw, workflow([report]));
  assert.equal(assigned.a[0].kind, 'for-review');
  assert.equal(assigned.manager[0].kind, 'reviewing');
  assert.equal(api.workerAssignments(raw, workflow([{ ...report, assignee: 'old-worker' }])).manager, undefined);
  assert.deepEqual(api.workerAssignments(raw, workflow([{ ...report, state: 'done' }])), {});
  assert.equal(api.workerAssignments(raw.map(t => ({ ...t, archivedAt: '2026-12-07' })), workflow([report])).manager, undefined);
});

test('assignment removal holds the desk for exactly one hour and reassignment resets the idle clock', () => {
  assert.equal(typeof api.WorkerPresenceClock, 'function');
  const clock = new api.WorkerPresenceClock();
  const assigned = api.workerAssignments([task('work', 'a')], workflow());
  assert.equal(clock.update(['a', 'b'], assigned, 1000).a.keepAtDesk, true);
  assert.equal(clock.update(['a', 'b'], assigned, 1000 + 3_600_000).a.assigned, true);
  let state = clock.update(['a', 'b'], {}, 4_000_000);
  assert.equal(state.a.idleSince, 4_000_000);
  assert.equal(state.a.keepAtDesk, true);
  assert.equal(clock.update(['a', 'b'], {}, 7_599_999).a.keepAtDesk, true);
  assert.equal(clock.update(['a', 'b'], {}, 7_600_000).a.keepAtDesk, false);
  assert.equal(clock.update(['a', 'b'], assigned, 7_600_001).a.keepAtDesk, true);
  state = clock.update(['a', 'b'], {}, 7_600_002);
  assert.equal(state.a.idleSince, 7_600_002);
  assert.equal(state.b.keepAtDesk, false, 'unrelated assignment must not reset everyone else');
});

test('archiving the last assignment starts its idle hour and a new assignee keeps the work', () => {
  assert.equal(typeof api.WorkerPresenceClock, 'function');
  const clock = new api.WorkerPresenceClock();
  const raw = [task('root', 'ceo', 'todo', { isMainTask: true }), task('leaf', 'a', 'doing', { parentTaskId: 'root' })];
  clock.update(['a', 'b'], api.workerAssignments(raw, workflow()), 0);
  let state = clock.update(['a', 'b'], api.workerAssignments([raw[0], { ...raw[1], assignee: 'b' }], workflow()), 5000);
  assert.equal(state.a.assigned, false); assert.equal(state.a.idleSince, 5000); assert.equal(state.b.assigned, true);
  state = clock.update(['a', 'b'], api.workerAssignments([{ ...raw[0], taskBagArchivedAt: 'now' }, raw[1]], workflow()), 6000);
  assert.equal(state.b.assigned, false); assert.equal(state.b.idleSince, 6000);
  assert.equal(clock.update(['a', 'b'], {}, 3_606_000).b.keepAtDesk, false);
});
