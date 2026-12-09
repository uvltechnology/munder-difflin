import { closeSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes } from 'node:crypto';

/** Fail closed and preserve damaged evidence. Never treat malformed state as an empty store. */
export function readSocialJson(file: string): unknown {
  try {
    const st = lstatSync(file);
    if (!st.isFile() || st.isSymbolicLink() || st.size > 8 * 1024 * 1024) throw new Error();
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw new Error('Social state is unreadable; original file retained');
  }
}
export function writeSocialJson(file: string, data: unknown): void {
  mkdirSync(dirname(file), { recursive: true });
  if (lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error('Unsafe social state path');
  const tmp = `${file}.${randomBytes(12).toString('hex')}.tmp`;
  const fd = openSync(tmp, 'wx', 0o600);
  try {
    writeFileSync(fd, JSON.stringify(data)); fsyncSync(fd);
  } finally { closeSync(fd); }
  try { renameSync(tmp, file); } finally { rmSync(tmp, { force: true }); }
}
