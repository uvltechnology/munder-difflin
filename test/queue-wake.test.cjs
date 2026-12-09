const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-ts.cjs');

test('the message which wakes an idle worker stays queued while startup and its seed are delivered', async () => {
  const { queueWakeReady } = load('src/renderer/src/hooks/queueWake.ts');
  const worker = { id: 'lichty', sleeping: true };
  const queue = ['original task'];
  let launches = 0, submitted = 0;
  const wake = async () => { launches++; worker.sleeping = false; worker.seedPrompt = 'startup brief'; return { ok: true }; };
  const drain = async () => { if (await queueWakeReady(worker, wake)) { submitted++; queue.shift(); } };
  await drain();
  assert.equal(launches, 1);
  assert.deepEqual(queue, ['original task']);
  assert.equal(submitted, 0, 'spawning a process is not permission to type into its startup');
  await drain();
  assert.deepEqual(queue, ['original task'], 'the startup brief goes first');
  worker.seedPrompt = undefined; worker.waking = true;
  await drain();
  assert.equal(submitted, 0);
  worker.waking = false;
  await drain();
  assert.equal(submitted, 1);
  assert.equal(launches, 1);
});

test('a failed automatic wake retains the task and can retry without dropping or submitting it', async () => {
  const { queueWakeReady } = load('src/renderer/src/hooks/queueWake.ts');
  const worker = { id: 'lichty', sleeping: true };
  assert.equal(await queueWakeReady(worker, async () => ({ ok: false })), false);
  assert.equal(await queueWakeReady(worker, async () => { throw Error('start failed'); }), false);
  assert.equal(worker.sleeping, true);
  assert.equal(await queueWakeReady({ id: 'ready' }, async () => { throw Error('must not launch'); }), true);
});

test('registry polling preserves authoritative pending startup even after the registry says awake', async () => {
  const { AgentDemand, registryWithDemand } = load('src/core/agentDemand.ts');
  const { queueWakeReady } = load('src/renderer/src/hooks/queueWake.ts');
  const registry = { agents: { lichty: { id: 'lichty', sleeping: true } } };
  let finish, running = false;
  const pending = new Promise(resolve => { finish = resolve; });
  const demand = new AgentDemand({ running: () => running, start: async () => { registry.agents.lichty.sleeping = false; await pending; running = true; }, stop: () => {}, exempt: () => false, busy: () => false, minutes: () => 60, sleeping: (_, asleep) => { registry.agents.lichty.sleeping = asleep; } });
  const launched = demand.wake('lichty');
  await Promise.resolve();
  const polled = registryWithDemand(registry, id => demand.starting(id));
  assert.equal(polled.agents.lichty.sleeping, false);
  assert.equal(polled.agents.lichty.waking, true);
  assert.equal(registry.agents.lichty.waking, undefined, 'do not persist transient process state');
  assert.equal(await queueWakeReady(polled.agents.lichty, async () => { throw Error('must hold'); }), false);
  finish(); await launched;
  assert.equal(registryWithDemand(registry, id => demand.starting(id)).agents.lichty.waking, false);
});

test('a failed start restores sleeping state even if registration marked the worker awake', async () => {
  const { AgentDemand, registryWithDemand } = load('src/core/agentDemand.ts');
  const { queueWakeReady } = load('src/renderer/src/hooks/queueWake.ts');
  const registry = { agents: { lichty: { id: 'lichty', sleeping: true } } };
  const demand = new AgentDemand({ running: () => false, start: async () => { registry.agents.lichty.sleeping = false; throw Error('PTY spawn failed'); }, stop: () => {}, exempt: () => false, busy: () => false, minutes: () => 60, sleeping: (_, asleep) => { registry.agents.lichty.sleeping = asleep; } });
  await assert.rejects(demand.wake('lichty'), /PTY spawn failed/);
  const polled = registryWithDemand(registry, id => demand.starting(id));
  assert.equal(polled.agents.lichty.sleeping, true);
  assert.equal(polled.agents.lichty.waking, false);
  let retried = false;
  assert.equal(await queueWakeReady(polled.agents.lichty, async () => { retried = true; return { ok: false }; }), false);
  assert.equal(retried, true);
});
