import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { closeSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { readSocialJson, writeSocialJson } from './socialFiles';

export interface PostingDeliveryEntry { state: 'sending' | 'sent'; messageId: string }
const PURPOSE = 'logica:posting-delivery-journal:v1\0';
const MAX_ENTRIES = 10000, MAX_PAYLOAD_BYTES = 3 * 1024 * 1024, MAX_FILE_BYTES = 4 * 1024 * 1024;
const hex = /^[a-f0-9]{64}$/;
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const keysAre = (value: Record<string, unknown>, keys: string[]) => Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));
const failure = () => new Error('Posting delivery journal needs review. Existing evidence was retained; do not resend.');

/** The app-owned journal must not be redirected into a mutable/linked directory. */
function safePath(file: string): void {
  for (let part = file; ; part = dirname(part)) {
    const info = lstatSync(part, { throwIfNoEntry: false });
    if (info && (info.isSymbolicLink() || (part === file ? !info.isFile() : !info.isDirectory()))) throw failure();
    if (dirname(part) === part) break;
  }
}
function scope(root: string, id: string, nonce: string): string {
  if (typeof root !== 'string' || typeof id !== 'string' || !id || id.length > 200 || /[\x00-\x1f]/.test(id) || typeof nonce !== 'string' || !/^[a-f0-9]{32}$/.test(nonce)) throw failure();
  const canonical = realpathSync(root);
  if (!statSync(canonical).isDirectory()) throw failure();
  return createHash('sha256').update(PURPOSE).update(JSON.stringify([process.platform === 'win32' ? canonical.toLowerCase() : canonical, id, nonce])).digest('hex');
}
const mac = (payload: string, key: Buffer) => createHmac('sha256', key).update(PURPOSE).update(payload).digest('hex');

/** A durable one-shot fence outside employee-writable task JSON. No consumed
 * nonce is pruned. A crash after claim remains sending until delivery is checked. */
export function createPostingDeliveryJournal(file: string, key: () => Buffer) {
  const target = resolve(file), lock = target + '.lock';
  let observed = false;
  const read = () => {
    safePath(target);
    const info = lstatSync(target, { throwIfNoEntry: false });
    if (info && info.size > MAX_FILE_BYTES) throw failure();
    const secret = key(); if (!Buffer.isBuffer(secret) || secret.length !== 32) throw failure();
    const raw = readSocialJson(target);
    if (raw === undefined) {
      if (observed) throw failure();
      return { entries: new Map<string, PostingDeliveryEntry>(), raw, secret };
    }
    observed = true;
    if (!object(raw) || !keysAre(raw, ['version', 'payload', 'mac']) || raw.version !== 1 || typeof raw.payload !== 'string' || Buffer.byteLength(raw.payload) > MAX_PAYLOAD_BYTES || typeof raw.mac !== 'string' || !hex.test(raw.mac)) throw failure();
    const expected = mac(raw.payload, secret);
    if (!timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(raw.mac, 'hex'))) throw failure();
    let data: unknown; try { data = JSON.parse(raw.payload); } catch { throw failure(); }
    if (!object(data) || !keysAre(data, ['entries']) || !Array.isArray(data.entries) || data.entries.length > MAX_ENTRIES) throw failure();
    const entries = new Map<string, PostingDeliveryEntry>();
    for (const row of data.entries) {
      if (!Array.isArray(row) || row.length !== 2 || typeof row[0] !== 'string' || !hex.test(row[0]) || entries.has(row[0]) || !object(row[1]) || !keysAre(row[1], ['state', 'messageId']) || !['sending', 'sent'].includes(String(row[1].state)) || row[1].messageId !== 'post-' + row[0]) throw failure();
      entries.set(row[0], { state: row[1].state as PostingDeliveryEntry['state'], messageId: row[1].messageId as string });
    }
    return { entries, raw, secret };
  };
  const mutate = (update: (entries: Map<string, PostingDeliveryEntry>) => PostingDeliveryEntry) => {
    safePath(target); mkdirSync(dirname(target), { recursive: true }); safePath(target); safePath(lock);
    let fd: number;
    try { fd = openSync(lock, 'wx', 0o600); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new Error('Posting delivery journal is busy or a prior operation needs review. Do not resend.'); throw error; }
    const owner = randomBytes(24).toString('hex');
    try {
      try { writeFileSync(fd, owner); fsyncSync(fd); } finally { closeSync(fd); }
      const before = read(), result = update(before.entries);
      const payload = JSON.stringify({ entries: [...before.entries] });
      const next = { version: 1, payload, mac: mac(payload, before.secret) };
      if (before.entries.size > MAX_ENTRIES || Buffer.byteLength(payload) > MAX_PAYLOAD_BYTES || Buffer.byteLength(JSON.stringify(next)) > MAX_FILE_BYTES) throw new Error('Posting delivery journal is full. Review retained history; never clear consumed approvals to resend.');
      // Cooperating processes share the exclusive lock; this comparison also
      // refuses a conflicting external write instead of silently replacing it.
      safePath(target);
      if (JSON.stringify(readSocialJson(target)) !== JSON.stringify(before.raw)) throw new Error('Posting delivery journal changed during delivery. Inspect the conflict before retrying.');
      writeSocialJson(target, next); observed = true;
      if (JSON.stringify(readSocialJson(target)) !== JSON.stringify(next)) throw failure();
      return { ...result };
    } finally {
      const info = lstatSync(lock, { throwIfNoEntry: false });
      if (!info || !info.isFile() || info.isSymbolicLink() || readFileSync(lock, 'utf8') !== owner) throw new Error('Posting delivery journal lock changed. Inspect delivery before retrying.');
      unlinkSync(lock);
    }
  };
  return {
    get(root: string, id: string, nonce: string): PostingDeliveryEntry | undefined {
      const found = read().entries.get(scope(root, id, nonce)); return found ? { ...found } : undefined;
    },
    claim(root: string, id: string, nonce: string): PostingDeliveryEntry {
      const scoped = scope(root, id, nonce);
      return mutate(entries => {
        if (entries.has(scoped)) throw new Error('This posting approval was already claimed. Inspect its delivery and reports; do not resend.');
        const entry: PostingDeliveryEntry = { state: 'sending', messageId: 'post-' + scoped }; entries.set(scoped, entry); return entry;
      });
    },
    sent(root: string, id: string, nonce: string): PostingDeliveryEntry {
      const scoped = scope(root, id, nonce);
      return mutate(entries => {
        const prior = entries.get(scoped); if (!prior) throw new Error('Posting delivery claim is missing. Inspect the journal before confirming delivery.');
        const entry: PostingDeliveryEntry = { state: 'sent', messageId: prior.messageId }; entries.set(scoped, entry); return entry;
      });
    }
  };
}
