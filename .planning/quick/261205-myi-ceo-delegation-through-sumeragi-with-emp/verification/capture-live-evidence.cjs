// Read-only verification of the actual local AI scenario, separate from fixtures.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const root = 'D:\\Logica Virtual Office\\hive';
const profile = path.join(process.env.LOCALAPPDATA, 'LogicaVirtualOfficeDev');
const scope = createHash('sha256').update(root).digest('hex').slice(0, 24);
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const ledger = read(path.join(root, 'tasks.json'));
const task = ledger.tasks.find(item => item.id === 'LVO-1');
const evidence = read(path.join(profile, 'logica-workflow', `${scope}.json`))['LVO-1'];
assert.equal(task.status, 'done');
assert.equal(task.assignee, 'ian-mxa7o9tq');
assert.equal(task.workflow, 'logica');
assert.equal(evidence.officeReport.employeeId, task.assignee);
assert.equal(evidence.officeReport.status, 'submitted');
assert.equal(evidence.officeReview.reviewerId, 'sumeragi-mxa72yag');
assert.equal(evidence.officeReview.reportId, evidence.officeReport.messageId);
assert.equal(evidence.officeReview.decision, 'accepted');
const output = fs.readFileSync(evidence.officeReport.output, 'utf8');
const instructions = fs.readFileSync(path.join(root, 'LOGICA-WORKFLOW.md'), 'utf8');
const roles = [...instructions.matchAll(/^### (.+)$/gm)].map(match => match[1]);
assert.equal(roles.length, 13);
for (const role of roles) assert.ok(output.includes(role), `Missing role: ${role}`);
assert.ok(output.includes('Owner -> Setsuna (CEO) -> Sumeragi (Office Manager) -> employees'));
assert.ok(output.includes('Employees -> Sumeragi -> Setsuna -> owner'));
const sourceIds = new Set([
  '2026-12-05T09-36-14-365Z-8adc92',
  '2026-12-05T09-37-36-107Z-97f7c0',
  evidence.officeReport.messageId,
  evidence.officeReview.messageId
]);
const log = fs.readFileSync(path.join(root, 'log.jsonl'), 'utf8').trim().split(/\r?\n/).map(JSON.parse);
const deliveries = log.filter(item => item.kind === 'message' && sourceIds.has(item.id));
assert.equal(deliveries.length, 4);
const journal = read(path.join(profile, 'logica-workflow', `${scope}.events.json`));
assert.equal(Object.keys(journal).length, 0);
const result = {
  checkedAt: new Date().toISOString(),
  scenario: 'Real local Claude sessions and mailboxes, not synthetic reports',
  root, task, evidence, deliveries, roleCount: roles.length,
  output: evidence.officeReport.output,
  outputSha256: createHash('sha256').update(output).digest('hex'),
  pendingWorkflowEvents: 0,
  nativeObservation: 'CEO Chat displayed a sourced acceptance summary at 17:39:43 Asia/Manila. Workflow displayed the actual employee source ID and review.',
  interventions: ['Retried malformed CEO draft using a JSON serializer', 'Interrupted obsolete CEO log wait to allow queued manager review'],
  limits: 'Local verification only; no customer channels, publishing, spending, source commits or deployment.'
};
fs.writeFileSync(path.join(__dirname, 'live-evidence.json'), JSON.stringify(result, null, 2) + '\n');
console.log('Live LVO-1: own employee submission, matching manager acceptance, four routed deliveries, 13 roles, real output and empty recovery journal verified.');
