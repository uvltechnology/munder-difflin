import type { OfficeSnapshot, OfficeTaskView } from '@shared/officeWorkflow';
import { reportDocumentPaths, reportDocumentTitle, reportRelativePath } from '@shared/officeReports';
import { redactSecrets } from '@shared/redactSecrets';

export interface ReportDocument { rel: string; title: string; modifiedAt: number }
export interface OfficeReportLibrary {
  root: string; tasks: OfficeTaskView[]; documents: ReportDocument[];
  taskDocuments: Record<string, string[]>; count: number; warning: string;
}
type Files = Pick<Window['cth'], 'officeReportFiles'>;
/** Generated provenance is retained, but the business findings lead the page. */
export function reportPresentation(source: string): { body: string; sources: string } {
  const normalized = source.replace(/\r\n/g, '\n');
  const title = /^# [^\n]+\n/.exec(normalized);
  const section = /^## /m.exec(normalized);
  if (!title || !section || section.index > 8000) return { body: source, sources: '' };
  const preface = normalized.slice(title[0].length, section.index).trim().replace(/\n---\s*$/, '').trim();
  if (!/^Prepared by\b/i.test(preface)) return { body: source, sources: '' };
  return { body: title[0] + '\n' + normalized.slice(section.index), sources: preface };
}

export async function loadOfficeReportLibrary(root: string, snapshot: OfficeSnapshot, api: Files): Promise<OfficeReportLibrary> {
  const tasks = snapshot.tasks.filter(task => task.report);
  const taskDocuments = Object.fromEntries(tasks.map(task => [task.id, reportDocumentPaths(root, task.report!.output)]));
  let documents: ReportDocument[] = [];
  let warning = '';
  try {
    if (typeof api.officeReportFiles !== 'function') throw new Error('REPORT_BRIDGE_RESTART');
    // Existing shared product briefs are owner-facing outputs; employee notes
    // remain reachable through the authenticated workflow snapshot only.
    const folder = await api.officeReportFiles(root);
    if (folder.ok) {
      documents = folder.entries.flatMap(entry => {
        const rel = reportRelativePath(root, entry.rel);
        return rel ? [{ rel, title: reportDocumentTitle(rel), modifiedAt: entry.mtime }] : [];
      }).sort((a, b) => a.rel.localeCompare(b.rel));
    } else if (!/ENOENT|not found|does not exist/i.test(folder.error)) warning = 'Shared briefs could not be listed. Employee reports are shown below.';
  } catch (error) { warning = /REPORT_BRIDGE_RESTART|No handler registered/i.test(String(error))
    ? 'Restart Logica Virtual Office to load the updated report reader. Existing reports are kept.'
    : 'Shared briefs could not be listed. Employee reports are shown below.'; }
  return { root, tasks, documents, taskDocuments, count: tasks.length + documents.length, warning };
}

export async function readOfficeReport(root: string, rel: string, api: Pick<Window['cth'], 'officeReportRead'>): Promise<{ ok: true; content: string; version: string; canonicalRoot: string; rel: string } | { ok: false; error: string }> {
  const safe = reportRelativePath(root, rel);
  if (!safe) return { ok: false, error: 'This output is not a readable document inside the office workspace.' };
  try {
    if (typeof api.officeReportRead !== 'function') throw new Error('REPORT_BRIDGE_RESTART');
    const result = await api.officeReportRead(root, safe);
    if (!result.ok) return { ok: false, error: 'This report file is missing or could not be opened. Its employee summary remains available.' };
    if (!reportRelativePath(result.canonicalRoot, result.rel)) return { ok: false, error: 'This output is not an allowed report document.' };
    return { ...result, content: redactSecrets(result.content) };
  } catch (error) { return { ok: false, error: /REPORT_BRIDGE_RESTART|No handler registered/i.test(String(error))
    ? 'Restart Logica Virtual Office to load the updated report reader. Existing reports are kept.'
    : 'This report file could not be opened. Please try again.' }; }
}
