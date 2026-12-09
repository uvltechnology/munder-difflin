import { existsSync, readFileSync, writeFileSync, renameSync, unlinkSync, mkdirSync, lstatSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
const hash = (text: string | null) => text === null ? null : createHash('sha256').update(text).digest('hex');
function bytes(file: string): string | null { if (!existsSync(file)) return null; if (lstatSync(file).isSymbolicLink()) throw new Error('Task data must not be a link'); return readFileSync(file, 'utf8'); }
function atomic(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = file + '.' + randomBytes(8).toString('hex') + '.tmp';
  writeFileSync(tmp, text, { mode: 0o600, flag: 'wx' }); renameSync(tmp, file);
}
interface Entry { key: string; before: string | null; after: string }
export function recoverBagTransaction(journal: string, files: Record<string, string>, afterWrite?: (key: string) => void): void {
  const source = bytes(journal); if (source === null) return;
  const entries: Entry[] = JSON.parse(source);
  if (!Array.isArray(entries) || !entries.length || entries.length > Object.keys(files).length || new Set(entries.map(e => e.key)).size !== entries.length
    || entries.some(e => !Object.hasOwn(files, e.key) || typeof e.after !== 'string' || (e.before !== null && !/^[a-f0-9]{64}$/.test(e.before)))) throw new Error('Task transaction needs review');
  // Validate every target before writing any, so conflicting recovery never overwrites newer work.
  for (const e of entries) { const current = hash(bytes(files[e.key])); if (current !== e.before && current !== hash(e.after)) throw new Error('Task data changed during an interrupted operation. Review before recovery.'); }
  for (const e of entries) { if (hash(bytes(files[e.key])) !== hash(e.after)) atomic(files[e.key], e.after); afterWrite?.(e.key); }
  unlinkSync(journal);
}
export function writeBagTransaction(journal: string, files: Record<string, string>, next: Record<string, unknown>, afterWrite?: (key: string) => void): void {
  recoverBagTransaction(journal, files);
  const entries = Object.entries(next).map(([key, value]) => { if (!Object.hasOwn(files, key)) throw new Error('Invalid task transaction target'); return { key, before: hash(bytes(files[key])), after: JSON.stringify(value, null, 2) + '\n' }; });
  atomic(journal, JSON.stringify(entries)); recoverBagTransaction(journal, files, afterWrite);
}
