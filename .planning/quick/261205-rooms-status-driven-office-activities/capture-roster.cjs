// Read-only assertions against the user's existing office, not a synthetic roster.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const load = require('../../../test/load-ts.cjs');
const { OFFICE_ROLES, officeRoleOf, officeRoleBrief } = load('src/shared/officeRoles.ts');
const root = 'D:/Logica Virtual Office';
const registry = JSON.parse(fs.readFileSync(path.join(root, 'hive/registry.json'), 'utf8'));
const agents = Object.values(registry.agents).filter(a => !a.archived);
assert.equal(agents.length, 13);
const counts = new Map();
for (const agent of agents) {
  const role = officeRoleOf(agent);
  assert.ok(role, `Unrecognized job: ${agent.name}`);
  assert.ok(officeRoleBrief(agent).includes(role.description));
  assert.equal(path.resolve(agent.cwd), path.resolve(root));
  counts.set(role.id, (counts.get(role.id) || 0) + 1);
}
for (const role of OFFICE_ROLES) assert.equal(counts.get(role.id), 1, role.id);
const workflow = fs.readFileSync(path.join(root, 'hive/LOGICA-WORKFLOW.md'), 'utf8');
assert.equal([...workflow.matchAll(/^### /gm)].length, 13);
const log = fs.readFileSync(path.join(root, 'hive/log.jsonl'), 'utf8').trim().split(/\r?\n/).map(JSON.parse);
const qaSubmit = log.findLast(e => e.kind === 'pty-submit' && e.agentId === 'graham-mxaaotab' && e.source === 'queue' && e.outcome === 'submitted' && e.proof === 'hook');
assert.ok(qaSubmit);
const qaStop = log.find(e => e.kind === 'hook-seen' && e.agentId === 'graham-mxaaotab' && e.event === 'Stop' && e.ts > qaSubmit.ts);
assert.ok(qaStop);
const qaOutput = path.join(root, 'workflow-checks/full-roster-qa.md');
assert.ok(fs.readFileSync(qaOutput, 'utf8').includes('Names: 13/13 match'));
const result = { checkedAt: new Date().toISOString(), root, registered: agents.length,
  roles: agents.map(a => ({ id: a.id, name: a.name, job: officeRoleOf(a).title, sessionStarted: Boolean(a.sessionId), sleeping: a.sleeping })),
  realQaRun: { submittedAt: new Date(qaSubmit.ts).toISOString(), stoppedAt: new Date(qaStop.ts).toISOString(), output: qaOutput },
  nativeObservations: [
    'After the user corrections, only two workers at once lay horizontally over the actual mattresses with Zs; no floor sleepers.',
    'Idle workers distributed and rotated among pantry, PlayStation and billiards with room labels and cup/controller/cue effects.',
    'Graham received a real local QA prompt through the normal UI queue, with submitted/hook and Stop evidence recorded above.',
    'During the real local QA run Graham was working with a Bash step and had left leisure to sit at his Production desk; after Stop he resumed an idle room visit.',
    'All thirteen roles persisted after the app restart in the same D: office. Resource-sleeping engines participated in varied random idle activities.',
    'The new central board-game table showed paired chess/checkers, including Ian and Feldt and later other pairs, and an empty/waiting board between games.'
  ],
  limits: 'Local office registration, engine activity and cosmetic room behavior. This does not establish customer/data integrations or published source.' };
fs.writeFileSync(path.join(__dirname, 'live-roster.json'), JSON.stringify(result, null, 2) + '\n');
console.log('13 actual registered workers, 13 unique job briefs and correct existing D: workspace verified.');
