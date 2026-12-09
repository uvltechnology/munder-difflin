'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const loadTs = require('./load-ts.cjs');
const { applyOfficeMessage, officeTaskViews, officeFollowUps } = loadTs('src/shared/officeWorkflow.ts');

const members = {
  god: { id: 'god', name: 'Setsuna', isGod: true },
  manager: { id: 'manager', name: 'Sumeragi', role: 'Office Manager' },
  developer: { id: 'developer', name: 'Ian', role: 'Developer' },
  designer: { id: 'designer', name: 'Marina', role: 'Graphic Designer' }
};
const now = '2026-12-05T09:30:00.000Z';
const task = () => ({ id: 'LOG-1', alias: 'review-project', title: 'Review project', assignee: 'developer', status: 'todo', workflow: 'logica', createdAt: '2026-12-05T09:00:00.000Z', custom: { keep: true } });
const report = (patch = {}, from = 'developer', id = 'report-1') => ({
  id, from, to: 'manager', act: 'inform', work: 'LOG-1', created_at: '2026-12-05T09:25:00.000Z',
  body: 'LOGICA_STATUS\n' + JSON.stringify({ taskId: 'LOG-1', status: 'working', summary: 'Checked the project entry points.', nextStep: 'Check RSVP.', ...patch })
});
const review = (reportId = 'report-1', from = 'manager') => ({
  id: 'review-1', from, to: 'god', act: 'inform', work: 'LOG-1', created_at: '2026-12-05T09:29:00.000Z',
  body: 'LOGICA_REVIEW\n' + JSON.stringify({ taskId: 'LOG-1', reportId, decision: 'accepted', summary: 'Reviewed the findings file.' })
});
const view = (tasks) => { const rows = officeTaskViews(tasks, members); assert.equal(rows.length, 1, 'the assigned Logica task must be visible'); return rows[0]; };

test('a delivered report from the assigned employee supplies task progress and preserves other fields', () => {
  const original = [task()];
  const next = applyOfficeMessage(original, report(), members, now);
  assert.equal(view(next).state, 'working');
  assert.equal(view(next).report.employeeId, 'developer');
  assert.equal(view(next).report.messageId, 'report-1');
  assert.equal(view(next).report.receivedAt, now);
  assert.deepEqual(next[0].custom, { keep: true });
  assert.equal(original[0].officeReport, undefined);
});

test('owner, CEO, manager summaries, unknown senders and other employees cannot report another employee progress', () => {
  for (const sender of ['human', 'god', 'manager', 'unknown', 'designer']) {
    const original = [task()];
    assert.strictEqual(applyOfficeMessage(original, report({}, sender), members, now), original, sender);
  }
});

test('a manually completed card still waits for the employee report', () => {
  assert.equal(view([{ ...task(), status: 'done', result: 'Owner marked this done' }]).state, 'awaiting_update');
});

test('accepting an assignment does not claim that work has started', () => {
  const next = applyOfficeMessage([task()], report({ status: 'accepted', summary: 'Received the assignment; starting after the current review.' }), members, now);
  assert.equal(view(next).state, 'accepted');
});

test('a delayed manager review cannot overwrite a newer decision on the same submission', () => {
  const submitted = applyOfficeMessage([task()], report({ status: 'submitted', output: 'findings.md' }), members, now);
  const accepted = applyOfficeMessage(submitted, review(), members, now);
  const delayed = { ...review(), id: 'earlier-review', created_at: '2026-12-05T09:28:00.000Z', body: 'LOGICA_REVIEW\n' + JSON.stringify({ taskId: 'LOG-1', reportId: 'report-1', decision: 'changes_requested', summary: 'Earlier decision.' }) };
  assert.strictEqual(applyOfficeMessage(accepted, delayed, members, now), accepted);
});

test('reports must identify the same task in the envelope and payload; aliases remain usable', () => {
  for (const message of [report({ taskId: 'OTHER' }), { ...report(), work: 'OTHER' }, report({ status: 'invented' })]) {
    const original = [task()];
    assert.strictEqual(applyOfficeMessage(original, message, members, now), original);
  }
  const alias = { ...report({ taskId: 'review-project' }), work: 'review-project' };
  assert.equal(view(applyOfficeMessage([task()], alias, members, now)).state, 'working');
});

test('duplicate, outdated, invalid-time and future reports cannot replace the latest employee update', () => {
  const first = applyOfficeMessage([task()], report(), members, now);
  assert.strictEqual(applyOfficeMessage(first, report({ summary: 'Duplicate changed text' }), members, now), first);
  for (const created_at of ['2026-12-05T09:00:00.000Z', 'bad-date', '2027-01-01T00:00:00.000Z']) {
    assert.strictEqual(applyOfficeMessage(first, { ...report({}, 'developer', 'old'), created_at }, members, now), first);
  }
});

test('submitted work is for review until Sumeragi accepts that exact employee report with an output', () => {
  const submitted = applyOfficeMessage([task()], report({ status: 'submitted', output: 'findings.md' }), members, now);
  assert.equal(view(submitted).state, 'for_review');
  for (const invalid of [review('different-report'), review('report-1', 'god'), review('report-1', 'human')]) {
    assert.strictEqual(applyOfficeMessage(submitted, invalid, members, now), submitted);
  }
  const accepted = applyOfficeMessage(submitted, review(), members, now);
  assert.equal(view(accepted).state, 'done');
  assert.equal(view(accepted).review.reviewerId, 'manager');
  const noOutput = applyOfficeMessage([task()], report({ status: 'submitted' }), members, now);
  assert.equal(view(applyOfficeMessage(noOutput, review(), members, now)).state, 'for_review');
});

test('new employee work invalidates an earlier review without losing its recorded history', () => {
  const submitted = applyOfficeMessage([task()], report({ status: 'submitted', output: 'findings.md' }), members, now);
  const accepted = applyOfficeMessage(submitted, review(), members, now);
  const next = applyOfficeMessage(accepted, { ...report({}, 'developer', 'report-2'), created_at: '2026-12-05T09:29:30.000Z' }, members, now);
  assert.equal(view(next).state, 'working');
  assert.equal(next[0].officeReview.reportId, 'report-1');
});

test('blocked work requires a concrete blocker and is shown as employee-reported', () => {
  const original = [task()];
  assert.strictEqual(applyOfficeMessage(original, report({ status: 'blocked' }), members, now), original);
  const next = applyOfficeMessage(original, report({ status: 'blocked', blocker: 'Missing approved event date.' }), members, now);
  assert.equal(view(next).state, 'blocked');
  assert.equal(view(next).report.blocker, 'Missing approved event date.');
});

test('stale assignments follow up with employees through Sumeragi once per unchanged assignment', () => {
  const due = officeFollowUps([task()], members, Date.parse(now));
  assert.equal(due.length, 1);
  assert.equal(due[0].from, 'manager');
  assert.equal(due[0].to, 'developer');
  assert.equal(due[0].taskId, 'LOG-1');
  assert.equal(officeFollowUps([{ ...task(), officeFollowUp: { key: due[0].key, at: now } }], members, Date.parse(now)).length, 0);
});

test('follow-ups skip legacy work, unavailable staff and tasks not old enough', () => {
  assert.equal(officeFollowUps([{ ...task(), workflow: undefined }], members, Date.parse(now)).length, 0);
  assert.equal(officeFollowUps([task()], { ...members, manager: { ...members.manager, archived: true } }, Date.parse(now)).length, 0);
  assert.equal(officeFollowUps([{ ...task(), createdAt: now }], members, Date.parse(now)).length, 0);
});
