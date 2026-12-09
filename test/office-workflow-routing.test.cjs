'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const loadTs = require('./load-ts.cjs');
const { HiveManager } = loadTs('src/main/hive.ts');
const { setOfficePaths } = loadTs('src/core/paths.ts');

function office(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'logica-workflow-'));
  const home = path.join(base, 'office');
  const profile = path.join(base, 'profile');
  fs.mkdirSync(profile, { recursive: true });
  setOfficePaths({ userData: () => profile, bundled: () => base });
  t.after(() => { setOfficePaths(null); fs.rmSync(base, { recursive: true, force: true }); });
  const hive = new HiveManager(() => home);
  hive.ensureHive();
  const root = path.join(home, 'hive');
  const agents = {};
  for (const [id, name, role] of [['god', 'Setsuna', 'CEO'], ['manager', 'Sumeragi', 'Office Manager'], ['developer', 'Ian', 'Developer'], ['designer', 'Marina', 'Graphic Designer']]) {
    agents[id] = { id, name, role, cwd: home, provider: 'claude', status: 'idle', lastSeen: Date.now(), isGod: id === 'god' };
    for (const folder of ['inbox', 'outbox/.sent']) fs.mkdirSync(path.join(root, 'agents', id, folder), { recursive: true });
  }
  fs.writeFileSync(path.join(root, 'registry.json'), JSON.stringify({ godId: 'god', agents }));
  hive.writeTasks([{ id: 'review-project', title: 'Review local project', assignee: 'developer', workflow: 'logica', status: 'todo', dependsOn: [], priority: 1, createdAt: new Date(Date.now() - 30 * 60_000).toISOString(), customField: 'keep me' }]);
  const taskId = hive.tasks().tasks[0].id;
  const status = (patch = {}) => ({ to: 'manager', act: 'inform', work: taskId, body: 'LOGICA_STATUS\n' + JSON.stringify({ taskId, status: 'working', summary: 'Reviewed the local project.', ...patch }) });
  let count = 0;
  const send = (from, message) => {
    const file = path.join(root, 'agents', from, 'outbox', `message-${++count}.json`);
    fs.writeFileSync(file, JSON.stringify(message));
    hive.routeOnce();
    return file;
  };
  return { hive, home, root, taskId, status, send };
}

test('real outbox routing authenticates the employee and persists evidence across restart', (t) => {
  const { hive, home, status, send } = office(t);
  send('developer', status());
  assert.equal(hive.officeWorkflowSnapshot().tasks[0].state, 'working');
  const restored = new HiveManager(() => home);
  assert.equal(restored.officeWorkflowSnapshot().tasks[0].report.employeeId, 'developer');
  assert.equal(hive.tasks().tasks[0].customField, 'keep me');
});

test('Windows CRLF reports and manager reviews enter the same verified workflow', (t) => {
  const { hive, taskId, status, send } = office(t);
  const message = status({ status: 'submitted', output: 'proof.md' });
  send('developer', { ...message, body: message.body.replace('\n', '\r\n') });
  const submitted = hive.officeWorkflowSnapshot().tasks[0];
  assert.equal(submitted.state, 'for_review');
  send('manager', { to: 'god', work: taskId, act: 'inform', body: 'LOGICA_REVIEW\r\n' + JSON.stringify({ taskId, reportId: submitted.report.messageId, decision: 'accepted', summary: 'Inspected proof.' }) });
  assert.equal(hive.officeWorkflowSnapshot().tasks[0].state, 'done');
});

test('a manager can return an outputless submission without accepting it as complete', (t) => {
  const { hive, home, taskId, status, send } = office(t);
  send('developer', status({ status: 'submitted' }));
  const reportId = hive.officeWorkflowSnapshot().tasks[0].report.messageId;
  const review = (decision) => ({ to: 'god', work: taskId, act: 'inform', body: 'LOGICA_REVIEW\n' + JSON.stringify({ taskId, reportId, decision, summary: 'Supply the missing output reference.' }) });
  send('manager', review('accepted'));
  assert.equal(hive.officeWorkflowSnapshot().tasks[0].state, 'for_review');
  send('manager', review('changes_requested'));
  assert.equal(new HiveManager(() => home).officeWorkflowSnapshot().tasks[0].state, 'changes_requested');
  assert.equal(hive.tasks().tasks[0].status, 'doing');
});

test('returning a changed assignment to the former employee never restores the old accepted output', (t) => {
  const { hive, home, taskId, status, send } = office(t);
  send('developer', status({ status: 'submitted', output: 'proof.md' }));
  const reportId = hive.officeWorkflowSnapshot().tasks[0].report.messageId;
  send('manager', { to: 'god', work: taskId, act: 'inform', body: 'LOGICA_REVIEW\n' + JSON.stringify({ taskId, reportId, decision: 'accepted', summary: 'Checked proof.' }) });
  hive.patchTask(taskId, { assignee: 'designer', description: 'Prepare new artwork.', status: 'todo' });
  hive.patchTask(taskId, { assignee: 'developer', description: 'Implement the new artwork.', status: 'todo' });
  assert.equal(new HiveManager(() => home).officeWorkflowSnapshot().tasks[0].state, 'awaiting_update');
  send('developer', status({ summary: 'Started the replacement brief.' }));
  assert.equal(hive.officeWorkflowSnapshot().tasks[0].state, 'working');
  assert.ok(hive.officeEvidence()[taskId].history.some((entry) => entry.officeReport?.messageId === reportId));
});

test('an employee update can reopen accepted work without invalidating its own new evidence', (t) => {
  const { hive, home, taskId, status, send } = office(t);
  send('developer', status({ status: 'submitted', output: 'proof.md' }));
  const reportId = hive.officeWorkflowSnapshot().tasks[0].report.messageId;
  send('manager', { to: 'god', work: taskId, act: 'inform', body: 'LOGICA_REVIEW\n' + JSON.stringify({ taskId, reportId, decision: 'accepted', summary: 'Checked proof.' }) });
  send('developer', status({ summary: 'Found and started a correction.' }));
  const restored = new HiveManager(() => home).officeWorkflowSnapshot().tasks[0];
  assert.equal(restored.state, 'working');
  assert.equal(restored.report.summary, 'Found and started a correction.');
  assert.ok(hive.tasks().tasks[0].reopenedAt);
});

test('a transient evidence write failure recovers after restart with the original source and receipt', (t) => {
  const { hive, home, root, status, send } = office(t);
  const write = hive.atomicWriteJson.bind(hive);
  let failed = false;
  hive.atomicWriteJson = (file, value) => {
    if (!failed && path.dirname(file).endsWith(path.join('profile', 'logica-workflow')) && !file.endsWith('.events.json')) { failed = true; throw new Error('EBUSY'); }
    return write(file, value);
  };
  send('developer', status());
  const inbox = path.join(root, 'agents', 'manager', 'inbox');
  const names = fs.readdirSync(inbox).filter((name) => name.endsWith('.json'));
  assert.equal(names.length, 1);
  const message = JSON.parse(fs.readFileSync(path.join(inbox, names[0]), 'utf8'));
  hive.atomicWriteJson = write;
  const restored = new HiveManager(() => home);
  restored.routeOnce();
  const task = restored.officeWorkflowSnapshot().tasks[0];
  assert.equal(task.state, 'working');
  assert.equal(task.report.messageId, message.id);
  assert.equal(fs.readdirSync(inbox).filter((name) => name.endsWith('.json')).length, 1);
});

test('a failed initial protected journal write retains the draft without delivering or quarantining it', (t) => {
  const { hive, root, status, send } = office(t);
  const write = hive.atomicWriteJson.bind(hive);
  hive.atomicWriteJson = (file, value) => { if (file.endsWith('.events.json')) throw new Error('EBUSY'); return write(file, value); };
  const draft = send('developer', status());
  assert.equal(fs.existsSync(draft), true);
  assert.equal(fs.readdirSync(path.join(root, 'agents', 'manager', 'inbox')).length, 0);
  hive.atomicWriteJson = write;
  hive.routeOnce();
  assert.equal(hive.officeWorkflowSnapshot().tasks[0].state, 'working');
  assert.equal(fs.existsSync(draft), false);
});

test('replay repairs a task patch failure after evidence was saved', (t) => {
  const { hive, home, taskId, status, send } = office(t);
  const patch = hive.patchTask.bind(hive);
  hive.patchTask = () => { throw new Error('EBUSY'); };
  send('developer', status());
  assert.equal(hive.tasks().tasks[0].status, 'todo');
  hive.patchTask = patch;
  const restored = new HiveManager(() => home);
  restored.routeOnce();
  assert.equal(restored.tasks().tasks[0].status, 'doing');
  assert.equal(restored.officeWorkflowSnapshot().tasks[0].state, 'working');
  assert.equal(restored.tasks().tasks[0].id, taskId);
});

test('a delivered manager acceptance recovers from a failed evidence write after restart', (t) => {
  const { hive, home, root, taskId, status, send } = office(t);
  send('developer', status({ status: 'submitted', output: 'proof.md' }));
  const reportId = hive.officeWorkflowSnapshot().tasks[0].report.messageId;
  const write = hive.atomicWriteJson.bind(hive);
  let fail = true;
  hive.atomicWriteJson = (file, value) => {
    if (fail && path.dirname(file).endsWith(path.join('profile', 'logica-workflow')) && !file.endsWith('.events.json')) { fail = false; throw new Error('EBUSY'); }
    return write(file, value);
  };
  send('manager', { to: 'god', work: taskId, act: 'inform', body: 'LOGICA_REVIEW\n' + JSON.stringify({ taskId, reportId, decision: 'accepted', summary: 'Inspected proof.' }) });
  assert.equal(hive.officeWorkflowSnapshot().tasks[0].state, 'for_review');
  const restored = new HiveManager(() => home);
  restored.routeOnce();
  assert.equal(restored.officeWorkflowSnapshot().tasks[0].state, 'done');
  assert.equal(restored.tasks().tasks[0].status, 'done');
  assert.equal(fs.readdirSync(path.join(root, 'agents', 'god', 'inbox')).filter((name) => name.endsWith('.json')).length, 1);
});

test('replay finds consumed delivery when the journal stage write failed, without waking twice', (t) => {
  const { hive, home, root, status, send } = office(t);
  const write = hive.atomicWriteJson.bind(hive);
  let journalWrites = 0;
  hive.atomicWriteJson = (file, value) => {
    if (file.endsWith('.events.json') && ++journalWrites === 2) throw new Error('EBUSY');
    return write(file, value);
  };
  send('developer', status());
  const events = Object.values(hive.officeEvents());
  assert.equal(events.length, 1);
  const receivedAt = events[0].receivedAt;
  const messageId = events[0].message.id;
  const inbox = path.join(root, 'agents', 'manager', 'inbox');
  fs.mkdirSync(path.join(inbox, '.done'));
  fs.renameSync(path.join(inbox, `${messageId}.json`), path.join(inbox, '.done', `${messageId}.json`));
  const restored = new HiveManager(() => home);
  restored.routeOnce();
  const current = restored.officeWorkflowSnapshot().tasks[0];
  assert.equal(current.state, 'working');
  assert.equal(current.report.messageId, messageId);
  assert.equal(current.report.receivedAt, receivedAt);
  assert.deepEqual(fs.readdirSync(inbox), ['.done']);
  assert.equal(Object.keys(restored.officeEvents()).length, 0);
});

test('a newer queued employee report survives an older pending event', (t) => {
  const { hive, home, taskId, status, send } = office(t);
  const write = hive.atomicWriteJson.bind(hive);
  hive.atomicWriteJson = (file, value) => {
    if (!file.endsWith('.events.json') && value?.[taskId]?.officeReport?.summary === 'Older report') throw new Error('EBUSY');
    return write(file, value);
  };
  send('developer', { ...status({ summary: 'Older report' }), created_at: new Date(Date.now() - 1000).toISOString() });
  const newerDraft = send('developer', status({ summary: 'Newer report' }));
  const restored = new HiveManager(() => home);
  restored.routeOnce();
  assert.equal(restored.officeWorkflowSnapshot().tasks[0].report.summary, 'Newer report');
  assert.equal(fs.existsSync(newerDraft), false);
});

test('a manager review waits durably for its delivered employee submission to finish persistence', (t) => {
  const { hive, home, root, taskId, status, send } = office(t);
  const write = hive.atomicWriteJson.bind(hive);
  hive.atomicWriteJson = (file, value) => {
    if (path.dirname(file).endsWith(path.join('profile', 'logica-workflow')) && !file.endsWith('.events.json')) throw new Error('EBUSY');
    return write(file, value);
  };
  send('developer', status({ status: 'submitted', output: 'proof.md' }));
  const inbox = path.join(root, 'agents', 'manager', 'inbox');
  const employee = JSON.parse(fs.readFileSync(path.join(inbox, fs.readdirSync(inbox)[0]), 'utf8'));
  const draft = send('manager', { to: 'god', work: taskId, act: 'inform', body: 'LOGICA_REVIEW\n' + JSON.stringify({ taskId, reportId: employee.id, decision: 'accepted', summary: 'Checked the delivered proof.' }) });
  assert.equal(fs.existsSync(draft), true);
  const restored = new HiveManager(() => home);
  restored.routeOnce();
  assert.equal(restored.officeWorkflowSnapshot().tasks[0].state, 'done');
  assert.equal(restored.officeWorkflowSnapshot().tasks[0].review.reportId, employee.id);
});

test('an inbox write fault retains a protected source for exactly one eventual delivery', (t) => {
  const { hive, home, root, status, send } = office(t);
  const write = hive.atomicWriteJson.bind(hive);
  hive.atomicWriteJson = (file, value) => {
    if (path.dirname(file) === path.join(root, 'agents', 'manager', 'inbox')) throw new Error('EBUSY');
    return write(file, value);
  };
  const draft = send('developer', status());
  const originalId = Object.values(hive.officeEvents())[0].message.id;
  assert.equal(fs.existsSync(draft), true);
  const restored = new HiveManager(() => home);
  restored.routeOnce();
  assert.equal(restored.officeWorkflowSnapshot().tasks[0].report.messageId, originalId);
  assert.deepEqual(fs.readdirSync(path.join(root, 'agents', 'manager', 'inbox')), [`${originalId}.json`]);
  assert.equal(Object.keys(restored.officeEvents()).length, 0);
});

test('two employee corrections during an accepted-task patch outage converge to the latest report', (t) => {
  const { hive, home, taskId, status, send } = office(t);
  send('developer', status({ status: 'submitted', output: 'proof.md' }));
  const reportId = hive.officeWorkflowSnapshot().tasks[0].report.messageId;
  send('manager', { to: 'god', work: taskId, act: 'inform', body: 'LOGICA_REVIEW\n' + JSON.stringify({ taskId, reportId, decision: 'accepted', summary: 'Checked proof.' }) });
  hive.patchTask = () => { throw new Error('EBUSY'); };
  send('developer', status({ summary: 'Earlier correction' }));
  send('developer', { ...status({ summary: 'Later correction' }), created_at: new Date(Date.now() + 1000).toISOString() });
  const restored = new HiveManager(() => home);
  restored.routeOnce();
  assert.equal(restored.officeWorkflowSnapshot().tasks[0].report.summary, 'Later correction');
  assert.equal(restored.officeWorkflowSnapshot().tasks[0].state, 'working');
  assert.equal(restored.tasks().tasks[0].status, 'doing');
});

test('a report reopening accepted work survives a patch fault without losing its assignment revision', (t) => {
  const { hive, home, taskId, status, send } = office(t);
  send('developer', status({ status: 'submitted', output: 'proof.md' }));
  const reportId = hive.officeWorkflowSnapshot().tasks[0].report.messageId;
  send('manager', { to: 'god', work: taskId, act: 'inform', body: 'LOGICA_REVIEW\n' + JSON.stringify({ taskId, reportId, decision: 'accepted', summary: 'Inspected proof.' }) });
  hive.patchTask = () => { throw new Error('EBUSY'); };
  send('developer', status({ summary: 'Started a correction.' }));
  const restored = new HiveManager(() => home);
  restored.routeOnce();
  assert.equal(restored.officeWorkflowSnapshot().tasks[0].state, 'working');
  assert.equal(restored.officeWorkflowSnapshot().tasks[0].report.summary, 'Started a correction.');
  assert.equal(restored.tasks().tasks[0].status, 'doing');
});

test('Claude workers receive their job and reporting contract in the actual spawn prompt', (t) => {
  const { hive } = office(t);
  const prompt = hive.injectedPrompt(hive.registry().agents.developer, hive.agentDir('developer'), hive.root(), false, false);
  assert.match(prompt, /<logica_role>/);
  assert.match(prompt, /Report your own progress/);
  assert.match(prompt, /LOGICA_STATUS/);
});

test('ordinary send callers and spoofed outbox from fields cannot impersonate a worker report', (t) => {
  const { hive, status, send } = office(t);
  hive.send(status(), 'developer');
  assert.equal(hive.officeWorkflowSnapshot().tasks[0].state, 'awaiting_update');
  send('designer', { ...status(), from: 'developer' });
  assert.equal(hive.officeWorkflowSnapshot().tasks[0].state, 'awaiting_update');
});

test('editing the shared task ledger cannot fabricate employee evidence', (t) => {
  const { hive, taskId } = office(t);
  hive.patchTask(taskId, { status: 'done', officeReport: { messageId: 'fake', employeeId: 'developer', status: 'working', summary: 'Invented', createdAt: new Date().toISOString(), receivedAt: new Date().toISOString() } });
  assert.equal(hive.officeWorkflowSnapshot().tasks[0].state, 'awaiting_update');
});

test('worker submission reaches accepted completion only through the manager real outbox', (t) => {
  const { hive, taskId, status, send } = office(t);
  send('developer', status({ status: 'submitted', output: 'findings.md' }));
  const submitted = hive.officeWorkflowSnapshot().tasks[0];
  assert.equal(submitted.state, 'for_review');
  send('manager', { to: 'god', work: taskId, act: 'inform', body: 'LOGICA_REVIEW\n' + JSON.stringify({ taskId, reportId: submitted.report.messageId, decision: 'accepted', summary: 'Checked findings against the task criteria.' }) });
  assert.equal(hive.officeWorkflowSnapshot().tasks[0].state, 'done');
  assert.equal(hive.tasks().tasks[0].status, 'done');
});

test('report text and output references are redacted before leaving main', (t) => {
  const { hive, status, send } = office(t);
  const secret = 'sk-ant-abcdefghijklmnopqrstuv0123456789';
  send('developer', status({ summary: `Found configuration ${secret}`, output: `https://example.test/${secret}` }));
  const encoded = JSON.stringify(hive.officeWorkflowSnapshot());
  assert.equal(encoded.includes(secret), false);
  assert.equal(encoded.includes('[redacted]'), true);
});

test('stale work sends a real employee follow-up only once per unchanged assignment', (t) => {
  const { hive, root } = office(t);
  const now = Date.now();
  assert.equal(hive.followUpOfficeTasks(now), 1);
  assert.equal(hive.followUpOfficeTasks(now + 61_000), 0);
  const inbox = fs.readdirSync(path.join(root, 'agents', 'developer', 'inbox')).filter((file) => file.endsWith('.json'));
  assert.equal(inbox.length, 1);
  const message = JSON.parse(fs.readFileSync(path.join(root, 'agents', 'developer', 'inbox', inbox[0]), 'utf8'));
  assert.equal(message.from, 'manager');
  assert.equal(message.act, 'query');
});
