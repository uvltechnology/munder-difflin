import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, realpathSync, writeFileSync, renameSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { TaskBagSnapshot } from '../shared/taskBags';
import { reportDocumentPaths } from '../shared/officeReports';
import { readOfficeReportFile } from './reportFiles';
export async function prepareTaskBagMemory(root: string, id: string, revision: string, snapshot: () => TaskBagSnapshot) {
  const before = snapshot(), bag = before.bags.find(b => b.id === id);
  if (before.root !== root || !bag || bag.revision !== revision) throw new Error('Task changed. Review it again.');
  const paths = [...new Set(bag.envelopes.flatMap(e => reportDocumentPaths(root, e.report?.output ?? '')))];
  const documents: Array<{ rel: string; content: string; version: string }> = [];
  for (const rel of paths) { const doc = await readOfficeReportFile(root, rel); if (!doc.ok) throw new Error('A report could not be read. Nothing was queued for memory.'); documents.push(doc); }
  if (snapshot().root !== root || snapshot().bags.find(b => b.id === id)?.revision !== revision) throw new Error('Task changed. Review it again.');
  const body = [`# ${bag.title}`, `Main task: ${bag.id}`, `Task revision: ${revision}`, `Verifier: ${bag.verifier}`, '## Goal', bag.description || 'No separate description recorded.', '## Consolidated summary', bag.summary || 'No consolidated summary submitted yet. Keep this unresolved.',
    ...(bag.posting ? ['## Posting package', JSON.stringify(bag.posting, null, 2), 'Posting assignment or approval is not a published receipt. Media paths are references; original binary media is not embedded.'] : []),
    ...bag.envelopes.flatMap(e => [`## Report envelope: ${e.employeeName} — ${e.title}`, `Task: ${e.id} | State: ${e.status}`, e.summary, e.result, e.report?.blocker ? `Blocker: ${e.report.blocker}` : '', e.report?.nextStep ? `Next step: ${e.report.nextStep}` : '', e.report?.output ? `Output references: ${e.report.output}` : '', e.review ? `Verifier report: ${e.review.summary}` : 'No manager acceptance recorded.', ...e.questions.map(q => `Question: ${q.q}\nAnswer: ${q.a?.trim() || 'UNRESOLVED — no owner answer recorded'}`)]),
    ...documents.flatMap(doc => [`## Source document: ${doc.rel}`, `Source SHA-256: ${doc.version}`, doc.content])].filter(Boolean).join('\n\n') + '\n';
  if (Buffer.byteLength(body) > 480000) throw new Error('This task exceeds the memory snapshot size limit. Split large source documents before saving.');
  // Verify file revisions again after the complete read; never silently save a mixed report revision.
  for (const doc of documents) { const current = await readOfficeReportFile(root, doc.rel); if (!current.ok || current.version !== doc.version) throw new Error('A source report changed. Review the latest task before saving.'); }
  if (snapshot().root !== root || snapshot().bags.find(b => b.id === id)?.revision !== revision) throw new Error('Task changed. Review it again.');
  const canonical = realpathSync(root); let folder = canonical;
  for (const part of ['reports', 'task-bags']) { folder = join(folder, part); if (!existsSync(folder)) mkdirSync(folder); if (lstatSync(folder).isSymbolicLink() || realpathSync(folder) !== folder) throw new Error('Task snapshots cannot use linked folders'); }
  const version = createHash('sha256').update(body).digest('hex'), name = createHash('sha256').update(id).digest('hex').slice(0, 24) + '-' + version.slice(0, 24) + '.md';
  const file = join(folder, name);
  if (existsSync(file)) { if (lstatSync(file).isSymbolicLink() || readFileSync(file, 'utf8') !== body) throw new Error('Task snapshot conflict'); }
  else { const tmp = file + '.' + randomUUID() + '.tmp'; writeFileSync(tmp, body, { flag: 'wx', mode: 0o600 }); renameSync(tmp, file); }
  return { root, rel: 'reports/task-bags/' + name, version, bagRevision: revision, bagId: id, envelopes: bag.envelopes.length };
}
