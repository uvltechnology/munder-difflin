const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-ts.cjs');
const { boxHoldsTail, submitStillPending, submitEncodingFor, typeAndSubmit } = load('src/shared/providerAutomation.ts');
const { PtySubmitter } = load('src/main/ptySubmit.ts');
const { HookProofRecord } = load('src/main/hookProof.ts');

const text = 'Read the pending work order.\nReport a blocker or receipt.';
const box = (...rows) => ['\u256d' + '\u2500'.repeat(60) + '\u256e', ...rows.map(r => '\u2502 ' + r), '\u2570' + '\u2500'.repeat(60) + '\u256f'];
const markers = ['[Pasted Text: 19 lines]', '[Pasted Text: 48 lines]', '[Pasted Text: 48 lines #2]', '[Pasted Text: 1800 chars]', '[Pasted Text: 1800 chars #2]'];

test('Gemini collapsed line/character pastes remain pending, including duplicate placeholder suffixes', () => {
  for (const marker of markers) {
    assert.equal(submitStillPending(box('* ' + marker), text), true, marker);
    assert.equal(boxHoldsTail(marker, text, 'in'), true, marker);
    assert.equal(boxHoldsTail(marker, text, 'end'), true, marker);
    assert.equal(boxHoldsTail(marker + ' foreign draft', text, 'end'), false, 'later input must not count as the end of our paste');
  }
  assert.equal(submitStillPending(box(...markers.slice(0, 3).map(m => '* ' + m)), text), true);
});

test('a collapsed Gemini paste in the transcript does not count as pending composer text', () => {
  assert.equal(submitStillPending(['* [Pasted Text: 48 lines #2]', ...box('')], text), false);
});

function virtualIo({ echoDelay = 0, acceptAt = 2, safeAfterFirst = true, staleAfterAccepted = false } = {}) {
  let now = 0, typedAt = null, accepted = false;
  const writes = [];
  const io = {
    write: async data => {
      writes.push({ data, at: now });
      if (data !== '\r') typedAt = now;
      else if (writes.filter(w => w.data === '\r').length === acceptAt) accepted = true;
    },
    screen: async () => accepted && !staleAfterAccepted || typedAt === null || now < typedAt + echoDelay
      ? box('') : box('* [Pasted Text: 48 lines #2]'),
    sleep: async ms => { now += ms; }, now: () => now,
    hookChannel: () => true, promptSeen: () => accepted,
    activitySeen: () => accepted, eventSeen: () => accepted,
    safeToType: async () => true,
    safeToPress: async () => safeAfterFirst || !writes.some(w => w.data === '\r')
  };
  return { io, writes };
}

test('an Enter swallowed during Gemini paste debounce retries the key once without repasting', async () => {
  const { io, writes } = virtualIo();
  const result = await typeAndSubmit(io, { text, encoding: submitEncodingFor('gemini', text), idle: true });
  assert.equal(result.outcome, 'submitted');
  assert.equal(result.proof, 'hook');
  const keys = writes.filter(w => w.data === '\r');
  assert.equal(keys.length, 2);
  assert.ok(keys[1].at - keys[0].at >= 40, 'the later key is outside the installed CLI paste debounce');
  assert.equal(writes.filter(w => w.data !== '\r').length, 1);
});

test('a delayed Gemini paste echo still gets its tracked key retry without duplicating text', async () => {
  const { io, writes } = virtualIo({ echoDelay: 1500 });
  const result = await typeAndSubmit(io, { text, encoding: submitEncodingFor('gemini', text), idle: true });
  assert.equal(result.outcome, 'submitted');
  assert.equal(result.presses, 2);
  assert.equal(writes.filter(w => w.data !== '\r').length, 1);
});

test('a Gemini response already started by the first key is never submitted again despite a stale composer repaint', async () => {
  const { io, writes } = virtualIo({ acceptAt: 1, staleAfterAccepted: true });
  const result = await typeAndSubmit(io, { text, encoding: submitEncodingFor('gemini', text), idle: true });
  assert.equal(result.outcome, 'submitted');
  assert.equal(result.proof, 'hook');
  assert.equal(writes.filter(w => w.data === '\r').length, 1);
});

test('a tracked Gemini paste gets no further Enter when a person or menu takes ownership', async () => {
  const { io, writes } = virtualIo({ acceptAt: Infinity, safeAfterFirst: false });
  const result = await typeAndSubmit(io, { text, encoding: submitEncodingFor('gemini', text), idle: true });
  assert.equal(result.outcome, 'stuck');
  assert.equal(writes.filter(w => w.data === '\r').length, 1);
});

test('an earlier unconfirmed Gemini paste is resolved before another request and a foreign draft keeps both held', async () => {
  let now = 1000, screen = null, safe = true, phase = 'first';
  const writes = [];
  const proof = new HookProofRecord(() => now);
  const submitter = new PtySubmitter({
    now: () => now, sleep: async ms => { now += ms; },
    info: () => ({ pid: 123, cols: 80, rows: 24, hasOutput: true, startedAt: 1 }),
    probe: async () => ({ lines: screen, safe, pooled: true }),
    proof, claudeVersion: async () => null, log: () => {},
    write: (_ptyId, data) => {
      writes.push({ phase, data });
      if (phase === 'recover' && data === '\r') {
        proof.note('worker', 'UserPromptSubmit', text);
        screen = box('');
      }
      return { ok: true };
    }
  });
  const req = { ptyId: 'pty', agentId: 'worker', provider: 'gemini', source: 'queue', text, idle: true };
  assert.equal((await submitter.submit(req)).outcome, 'unconfirmed');

  screen = box('* [Pasted Text: 48 lines #2]');
  safe = false; phase = 'foreign';
  const held = await submitter.submit({ ...req, text: 'A later request' });
  assert.equal(held.outcome, 'held');
  assert.equal(held.behind, true);
  assert.equal(writes.filter(w => w.phase === 'foreign').length, 0);

  safe = true; phase = 'recover';
  await submitter.submit({ ...req, text: 'A later request' });
  const recovery = writes.filter(w => w.phase === 'recover');
  assert.equal(recovery[0]?.data, '\r', 'resolve our previous tracked paste before typing anything new');
  assert.equal(recovery.filter(w => w.data.includes('Read the pending work order')).length, 0, 'never paste the old request twice');
  assert.equal(recovery.filter(w => w.data === 'A later request').length, 1);
});

async function pendingRecovery() {
  const state = { now: 1000, pid: 123, screen: null, safe: true, held: false, recovering: false, probes: 0, beforeProbe: undefined };
  const writes = [], proof = new HookProofRecord(() => state.now);
  const submitter = new PtySubmitter({
    now: () => state.now, sleep: async ms => { state.now += ms; },
    info: () => ({ pid: state.pid, cols: 80, rows: 24, hasOutput: true, startedAt: 1 }),
    probe: async () => {
      if (state.recovering) await state.beforeProbe?.(++state.probes);
      return { lines: state.screen, safe: state.safe, pooled: true };
    },
    inputHeld: () => state.held, proof, claudeVersion: async () => null, log: () => {},
    write: (_ptyId, data) => { writes.push(data); return { ok: true }; }
  });
  const req = { ptyId: 'pty', agentId: 'worker', provider: 'gemini', source: 'queue', text, idle: true, ref: 'old' };
  assert.equal((await submitter.submit(req)).outcome, 'unconfirmed');
  writes.length = 0;
  state.screen = box('* [Pasted Text: 48 lines #2]');
  state.recovering = true;
  return { state, writes, proof, submitter, req: { ...req, text: 'A later request', ref: 'later' } };
}

for (const [name, change, probeAt] of [
  ['visible approval with a safe composer', f => { f.state.screen.push('Do you want to proceed?', 'Enter to select'); }, 1],
  ['approval opening during the fresh probe', f => { f.state.screen.push('Do you want to proceed?', 'Enter to select'); }, 2],
  ['hook permission opening during the fresh probe', f => { f.proof.note('worker', 'Notification', undefined, { message: 'Permission required' }); }, 2],
  ['input hold opening during the fresh probe', f => { f.state.held = true; }, 2],
  ['foreign input appended during the fresh probe', f => { f.state.screen = box('* [Pasted Text: 48 lines #2] foreign draft'); }, 2],
  ['unreadable fresh probe', f => { f.state.screen = null; }, 2],
  ['process replacement during the fresh probe', f => { f.state.pid = 456; }, 2],
  ['withdrawal during the fresh probe', f => { f.submitter.withdraw('old'); }, 2]
]) {
  test(`earlier Gemini recovery never presses Enter on ${name}`, async () => {
    const f = await pendingRecovery();
    f.state.beforeProbe = async count => { if (count === probeAt) change(f); };
    const result = await f.submitter.submit(f.req);
    assert.equal(result.outcome, 'held');
    assert.deepEqual(f.writes, [], 'no recovery Enter or later text may reach the protected input');
  });
}

test('prior prompt proof arriving during the fresh recovery probe clears ownership without a duplicate Enter', async () => {
  const f = await pendingRecovery();
  f.state.beforeProbe = async count => {
    if (count === 2) {
      f.proof.note('worker', 'UserPromptSubmit', text);
      f.state.held = true;
    }
  };
  const result = await f.submitter.submit(f.req);
  assert.equal(result.outcome, 'held');
  assert.equal(result.reason, 'input-held', 'the prior send is proved; only the later request remains held');
  assert.deepEqual(f.writes, []);
});

test('Gemini hook turn evidence stays open through silence and tools until a real end or a new process', () => {
  let now = 1000;
  const proof = new HookProofRecord(() => now);
  assert.equal(typeof proof.modelTurnOpen, 'function');
  assert.equal(proof.modelTurnOpen('worker', 1), false);
  proof.note('worker', 'UserPromptSubmit', text);
  now += 31 * 60_000;
  proof.note('worker', 'Notification', undefined, { message: 'waiting for input' });
  assert.equal(proof.modelTurnOpen('worker', 1), true, 'output silence and idle notifications do not end a model turn');
  assert.equal(proof.modelTurnOpen('worker', now), false, 'a replacement process cannot inherit the old turn');
  for (const end of ['Stop', 'StopFailure', 'SessionStart']) {
    proof.note('worker', 'PreToolUse');
    proof.note('worker', 'PostToolUse');
    proof.note('worker', 'SubagentStop');
    assert.equal(proof.modelTurnOpen('worker', 1), true, 'tool results and child completion do not end the parent turn');
    proof.note('worker', end);
    assert.equal(proof.modelTurnOpen('worker', 1), false, end);
    now++;
  }
  proof.note('worker', 'UserPromptSubmit', text);
  proof.clearModelTurn('worker');
  assert.equal(proof.modelTurnOpen('worker', 1), false, 'PTY teardown clears only the running turn');
  assert.equal(proof.promptSeen('worker', 1, text.replace(/\s+/g, '').slice(-48)), true, 'teardown retains accepted-prompt proof');
});

function activeTurnFixture() {
  const state = { now: 1000, probes: 0, beforeProbe: undefined, accept: true };
  const writes = [], logs = [], proof = new HookProofRecord(() => state.now);
  const submitter = new PtySubmitter({
    now: () => state.now, sleep: async ms => { state.now += ms; },
    info: () => ({ pid: 123, cols: 80, rows: 24, hasOutput: true, startedAt: 1 }),
    probe: async () => { await state.beforeProbe?.(++state.probes); return { lines: box(''), safe: true, pooled: true }; },
    proof, turnOpen: (id, since) => proof.modelTurnOpen(id, since),
    claudeVersion: async () => null, log: entry => logs.push(entry),
    write: (_id, data) => { writes.push(data); if (data === '\r' && state.accept) proof.note('worker', 'UserPromptSubmit', text); return { ok: true }; }
  });
  const req = { ptyId: 'pty', agentId: 'worker', provider: 'gemini', source: 'queue', text, idle: true };
  return { state, writes, logs, proof, submitter, req };
}

for (const options of [{ source: 'queue' }, { source: 'queue', idle: false }, { source: 'nudge' }, { source: 'queue', pressOnly: true }]) {
  test(`Gemini ${JSON.stringify(options)} cannot enter a live turn after renderer idle or long output silence`, async () => {
    const f = activeTurnFixture();
    if (options.pressOnly) {
      f.state.accept = false;
      await f.submitter.submit(f.req);
      f.writes.length = 0;
    }
    f.proof.note('worker', 'UserPromptSubmit', 'A different running request');
    f.state.now += 31 * 60_000;
    f.proof.note('worker', 'PostToolUse');
    const held = await f.submitter.submit({ ...f.req, ...options });
    assert.equal(held.outcome, 'held');
    assert.equal(held.reason, 'open-turn');
    assert.deepEqual(f.writes, []);
    f.proof.note('worker', 'Stop');
    f.state.accept = true;
    if (!options.pressOnly) {
      assert.equal((await f.submitter.submit({ ...f.req, ...options })).outcome, 'submitted');
      assert.equal(f.writes.filter(data => data !== '\r').length, 1, 'the queued payload is typed only after the real end');
    }
  });
}

test('Gemini admission rechecks a turn that opens during its fresh typing probe', async () => {
  const f = activeTurnFixture();
  f.state.beforeProbe = async () => f.proof.note('worker', 'UserPromptSubmit', 'Another running request');
  const held = await f.submitter.submit(f.req);
  assert.equal(held.outcome, 'held');
  assert.equal(held.reason, 'open-turn');
  assert.deepEqual(f.writes, []);
});

test('a late accepted Gemini prompt settles press-only recovery without another key while its turn runs', async () => {
  const f = activeTurnFixture();
  f.state.accept = false;
  await f.submitter.submit(f.req);
  f.writes.length = 0;
  f.proof.note('worker', 'UserPromptSubmit', text);
  const result = await f.submitter.submit({ ...f.req, pressOnly: true });
  assert.equal(result.outcome, 'submitted');
  assert.equal(result.proof, 'hook');
  assert.equal(result.presses, 0);
  assert.deepEqual(f.writes, []);
});

test('Gemini does not press Enter if a different model turn opens during the fresh submit probe', async () => {
  const f = activeTurnFixture();
  f.state.beforeProbe = async count => {
    if (count === 2) f.proof.note('worker', 'UserPromptSubmit', 'A different running request');
  };
  const result = await f.submitter.submit(f.req);
  assert.equal(result.presses, 0);
  assert.equal(f.writes.length, 1, 'the payload already typed before the new turn is never pasted twice');
  assert.equal(f.writes.includes('\r'), false);
});

test('earlier Gemini recovery does not press Enter if a model turn opens during its fresh probe', async () => {
  const f = await pendingRecovery();
  f.submitter.deps.turnOpen = (id, since) => f.proof.modelTurnOpen(id, since);
  f.state.beforeProbe = async count => {
    if (count === 2) f.proof.note('worker', 'PreToolUse');
  };
  const result = await f.submitter.submit(f.req);
  assert.equal(result.outcome, 'held');
  assert.deepEqual(f.writes, []);
});
