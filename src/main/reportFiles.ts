import { realpath, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { listDir, readFileText, safeResolve } from './fs';
import { reportRelativePath } from '../shared/officeReports';
import { redactSecrets } from '../shared/redactSecrets';

export type ReportFileRead = { ok: true; content: string; version: string; canonicalRoot: string; rel: string } | { ok: false; error: string };
export type ReportFileList = { ok: true; entries: { name: string; rel: string; mtime: number; size: number }[] } | { ok: false; error: string };
async function publicDocument(root: string, rel: string): Promise<{ root: string; rel: string; abs: string } | null> {
  if (!reportRelativePath(root, rel)) return null;
  const canonicalRoot = await realpath(root);
  const abs = await safeResolve(root, rel);
  const canonicalRel = abs && reportRelativePath(canonicalRoot, abs);
  return abs && canonicalRel ? { root: canonicalRoot, rel: canonicalRel, abs } : null;
}
export async function readOfficeReportFile(root: string, rel: string): Promise<ReportFileRead> {
  try {
    const source = await publicDocument(root, rel);
    if (!source) return { ok: false, error: 'This output is not an allowed report document.' };
    if ((await stat(source.abs)).size > 512_000) return { ok: false, error: 'This report exceeds the 500 KB reader limit.' };
    const result = await readFileText(source.root, source.rel);
    if (!result.ok) return result;
    const resolved = reportRelativePath(source.root, result.path);
    if (!resolved || result.size > 512_000) return { ok: false, error: 'This output is not an allowed report document.' };
    return { ok: true, content: redactSecrets(result.content), version: createHash('sha256').update(result.content).digest('hex'), canonicalRoot: source.root, rel: resolved };
  } catch { return { ok: false, error: 'This report is missing or could not be opened.' }; }
}
export async function listOfficeReportFiles(root: string): Promise<ReportFileList> {
  try {
    const canonicalRoot = await realpath(root);
    const folder = await safeResolve(root, 'product-briefs');
    if (!folder || !reportRelativePath(canonicalRoot, `${folder}/__report.md`)) return { ok: false, error: 'Shared briefs cannot use a private directory.' };
    const listing = await listDir(canonicalRoot, folder);
    if (!listing.ok) return listing;
    const entries: Extract<ReportFileList, { ok: true }>['entries'] = [];
    for (const entry of listing.entries.slice(0, 128)) {
      if (entry.isDir) continue;
      const source = await publicDocument(canonicalRoot, `${folder}/${entry.name}`);
      if (source) entries.push({ name: entry.name, rel: source.rel, mtime: entry.mtime, size: entry.size });
    }
    return { ok: true, entries };
  } catch { return { ok: false, error: 'Shared briefs were not found or could not be listed.' }; }
}
