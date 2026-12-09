const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHmac } = require('node:crypto');
const { spawn } = require('node:child_process');
const load = require('./load-ts.cjs');
const nonce = 'a'.repeat(32);
const key = Buffer.alloc(32, 17);
const purpose = 'logica:posting-delivery-journal:v1\0';

function fixture(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'posting-journal-'));
  const root = path.join(home, 'office'); fs.mkdirSync(root);
  const file = path.join(home, 'protected', 'posting-deliveries.json');
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const make = () => load('src/main/postingDeliveryJournal.ts').createPostingDeliveryJournal(file, () => key);
  return { home, root, file, make };
}

test('claim is persisted once, sent is one-way, and office/task/nonce scope is canonical', t => {
  const { home, root, make } = fixture(t), journal = make();
  assert.equal(journal.get(root, 'LVO-26', nonce), undefined);
  const claimed = journal.claim(root, 'LVO-26', nonce);
  assert.deepEqual(claimed, { state: 'sending', messageId: claimed.messageId });
  assert.match(claimed.messageId, /^post-[a-f0-9]{64}$/);
  assert.deepEqual(make().get(path.join(root, '.'), 'LVO-26', nonce), claimed);
  assert.throws(() => make().claim(root, 'LVO-26', nonce), /already|consum|claimed/i);
  const sent = journal.sent(root, 'LVO-26', nonce);
  assert.deepEqual(sent, { ...claimed, state: 'sent' });
  assert.deepEqual(make().sent(root, 'LVO-26', nonce), sent);
  assert.throws(() => journal.sent(root, 'missing', nonce), /claim|missing/i);
  const otherRoot = path.join(home, 'other-office'); fs.mkdirSync(otherRoot);
  const other = [journal.claim(otherRoot, 'LVO-26', nonce), journal.claim(root, 'LVO-27', nonce), journal.claim(root, 'LVO-26', 'b'.repeat(32))];
  assert.equal(new Set([claimed, ...other].map(e => e.messageId)).size, 4);
  other[0].state = 'sent';
  assert.equal(make().get(otherRoot, 'LVO-26', nonce).state, 'sending', 'returned values cannot mutate persisted state');
});

test('a real Hive stale raw-task write cannot clear consumption, including after service restart', t => {
  const { home, root, make } = fixture(t);
  const { setOfficePaths } = load('src/core/paths.ts'), { HiveManager } = load('src/main/hive.ts');
  setOfficePaths({ userData: () => path.join(home, 'data'), bundled: name => path.resolve('resources', name) });
  t.after(() => setOfficePaths(null));
  const hive = new HiveManager(() => root);
  hive.addTask({ id: 'main', title: 'Approved post', isMainTask: true, status: 'done', dependsOn: [], priority: 3, createdAt: new Date().toISOString() });
  let bag = hive.taskBagsSnapshot().bags[0];
  const approved = { draft: { caption: 'Exact approved copy' }, approval: { nonce } };
  hive.setTaskBagPosting(bag.id, bag.revision, approved);
  const stale = structuredClone(hive.tasks().tasks);
  const claim = make().claim(root, bag.id, nonce);
  bag = hive.taskBagsSnapshot().bags[0];
  hive.setTaskBagPosting(bag.id, bag.revision, { ...approved, approval: { nonce, handoff: { state: 'sent', messageId: claim.messageId } } });
  make().sent(root, bag.id, nonce);
  stale[0].customNote = 'Unrelated employee edit'; hive.writeTasks(stale);
  const restartedHive = new HiveManager(() => root);
  assert.equal(restartedHive.taskBagPosting(bag.id).approval.handoff, undefined, 'the old task-local fence really rolled back');
  assert.equal(restartedHive.tasks().tasks[0].customNote, 'Unrelated employee edit');
  assert.deepEqual(make().get(root, bag.id, nonce), { state: 'sent', messageId: claim.messageId });
  assert.throws(() => make().claim(root, bag.id, nonce), /already|consum|claimed/i);
});

test('a restart after claiming but before send confirmation stays sending and cannot resend', t => {
  const { root, make } = fixture(t), claimed = make().claim(root, 'task', nonce);
  assert.deepEqual(make().get(root, 'task', nonce), claimed);
  assert.throws(() => make().claim(root, 'task', nonce), /already|consum|claimed/i);
  assert.deepEqual(make().sent(root, 'task', nonce), { ...claimed, state: 'sent' });
});

test('truncated, tampered and wrong-key state fails closed without replacing damaged evidence', t => {
  const { root, file, make } = fixture(t); make().claim(root, 'task', nonce);
  const original = fs.readFileSync(file);
  const { createPostingDeliveryJournal } = load('src/main/postingDeliveryJournal.ts');
  assert.throws(() => createPostingDeliveryJournal(file, () => Buffer.alloc(32, 18)).get(root, 'task', nonce), /journal|integrity|read/i);
  for (const damaged of ['{', JSON.stringify({ ...JSON.parse(original), mac: '0'.repeat(64) })]) {
    fs.writeFileSync(file, damaged);
    for (const act of ['get', 'claim', 'sent']) assert.throws(() => make()[act](root, 'task', nonce), /journal|integrity|read/i);
    assert.equal(fs.readFileSync(file, 'utf8'), damaged);
  }
  fs.writeFileSync(file, original); assert.equal(make().get(root, 'task', nonce).state, 'sending');
});

test('authenticated malformed schema, duplicate scopes and oversized stores fail closed', t => {
  const { root, file, make } = fixture(t); make().claim(root, 'task', nonce);
  const original = JSON.parse(fs.readFileSync(file, 'utf8')), value = JSON.parse(original.payload), row = value.entries[0];
  const signed = data => { const payload = JSON.stringify(data); return { version: 1, payload, mac: createHmac('sha256', key).update(purpose).update(payload).digest('hex') }; };
  const bad = [signed({ entries: [row, row] }), signed({ entries: [[row[0], { ...row[1], state: 'draft' }]] }), signed({ entries: [[row[0], { ...row[1], messageId: 'post-' + 'f'.repeat(64) }]] }), { ...original, extra: true }];
  for (const value of bad) { fs.writeFileSync(file, JSON.stringify(value)); assert.throws(() => make().get(root, 'task', nonce), /journal|integrity|schema|read/i); }
  fs.writeFileSync(file, JSON.stringify(signed({ entries: Array.from({ length: 10001 }, (_, i) => { const scoped = i.toString(16).padStart(64, '0'); return [scoped, { state: 'sent', messageId: 'post-' + scoped }]; }) })));
  assert.throws(() => make().get(root, 'task', nonce), /journal|large|read/i, 'the authenticated history cap must not prune consumed nonces');
  fs.writeFileSync(file, Buffer.alloc(4 * 1024 * 1024 + 1, 32));
  assert.throws(() => make().claim(root, 'task', nonce), /journal|large|read/i);
});

test('a journal removed after observation and invalid scope/key inputs never become a new empty store', t => {
  const { root, file, make } = fixture(t), journal = make(); journal.claim(root, 'task', nonce); fs.unlinkSync(file);
  assert.throws(() => journal.get(root, 'task', nonce), /journal|review/i);
  assert.throws(() => journal.claim(root, 'task', nonce), /journal|review/i);
  const { createPostingDeliveryJournal } = load('src/main/postingDeliveryJournal.ts');
  assert.throws(() => createPostingDeliveryJournal(file, () => Buffer.alloc(0)).claim(root, 'task', nonce), /journal|review/i);
  for (const [id, n] of [['', nonce], ['task', 'not-an-approval-nonce'], ['bad\nTask', nonce]]) assert.throws(() => make().claim(root, id, n));
});

test('existing mutation lock and unsafe journal ancestry are rejected without overwriting either path', t => {
  const { home, root, file, make } = fixture(t); make().claim(root, 'task', nonce);
  const original = fs.readFileSync(file); fs.writeFileSync(file + '.lock', 'someone-else');
  assert.throws(() => make().claim(root, 'another', nonce), /busy|conflict|lock/i);
  assert.throws(() => make().sent(root, 'task', nonce), /busy|conflict|lock/i);
  assert.deepEqual(fs.readFileSync(file), original); assert.equal(fs.readFileSync(file + '.lock', 'utf8'), 'someone-else');
  fs.unlinkSync(file + '.lock');
  const linked = path.join(home, 'linked'); fs.symlinkSync(path.dirname(file), linked, process.platform === 'win32' ? 'junction' : 'dir');
  const { createPostingDeliveryJournal } = load('src/main/postingDeliveryJournal.ts');
  assert.throws(() => createPostingDeliveryJournal(path.join(linked, path.basename(file)), () => key).get(root, 'task', nonce), /journal|link|unsafe/i);
  assert.deepEqual(fs.readFileSync(file), original);
});

test('independent processes cannot both consume the same approval nonce', async t => {
  const { root, file, make } = fixture(t);
  const loader = path.resolve('test/load-ts.cjs');
  const script = `const load=require(process.argv[1]);const {createPostingDeliveryJournal}=load('src/main/postingDeliveryJournal.ts');try{createPostingDeliveryJournal(process.argv[2],()=>Buffer.alloc(32,17)).claim(process.argv[3],'task','a'.repeat(32));process.stdout.write('claimed');}catch{process.stdout.write('blocked');}`;
  const run = () => new Promise((resolve, reject) => { const p = spawn(process.execPath, ['-e', script, loader, file, root], { windowsHide: true }); let out = '', err = ''; p.stdout.on('data', c => out += c); p.stderr.on('data', c => err += c); p.once('error', reject); p.once('close', code => code ? reject(Error(err)) : resolve(out)); });
  assert.deepEqual((await Promise.all([run(), run()])).sort(), ['blocked', 'claimed']);
  assert.equal(make().get(root, 'task', nonce).state, 'sending');
});
