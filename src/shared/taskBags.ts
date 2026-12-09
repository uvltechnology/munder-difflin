import { waitsOnHuman } from './humanAsk';
import type { OfficeTaskView } from './officeWorkflow';
import type { BrowserPostView } from './browserPosting';
export type RawBagTask = Record<string, any>;
export interface TaskEnvelope {
  id: string; title: string; assignee: string; employeeName: string; status: string; summary: string; result: string;
  report: OfficeTaskView['report']; review: OfficeTaskView['review']; questions: Array<{ q: string; a?: string; from?: string; askedAt?: string; answeredAt?: string; dismissedAt?: string }>;
  answerDelivery?: { state: 'pending' | 'queued' | 'failed'; recipient: string };
  needsAnswer: boolean;
}
export interface TaskBag {
  id: string; title: string; description: string; summary: string; taskIds: string[]; envelopes: TaskEnvelope[];
  archived: boolean; state: 'needs-answer' | 'verifying' | 'working' | 'blocked' | 'done' | 'not-started';
  accepted: number; total: number; verifier: string; revision?: string; posting?: BrowserPostView;
}
export interface TaskBagModel { bags: TaskBag[]; ungrouped: TaskEnvelope[]; warning: string }
export interface TaskBagSnapshot extends TaskBagModel { root: string; ungroupedRevisions: Record<string, string> }
export type TaskBagAction = { kind: 'archive' | 'restore' | 'delete' } | { kind: 'group'; childIds: string[] };
export interface TaskBagMemorySource { root: string; rel: string; version: string; bagRevision: string; bagId: string; envelopes: number }
export interface AnswerContinuation { ok: boolean; error?: string; continued?: boolean; recipient?: string; pendingQuestions?: number }
const text = (v: unknown) => typeof v === 'string' ? v : '';
export function taskBagMembers(tasks: readonly RawBagTask[], rootId: string): RawBagTask[] {
  const byId = new Map<string, RawBagTask>();
  for (const task of tasks) {
    if (!task || typeof task.id !== 'string' || !task.id) continue;
    if (byId.has(task.id)) throw new Error('Duplicate task IDs need review'); byId.set(task.id, task);
    if (typeof task.alias === 'string' && task.alias && !byId.has(task.alias)) byId.set(task.alias, task);
  }
  const root = byId.get(rootId); if (!root) throw new Error('Main task is missing');
  const out = [root], seen = new Set([root.id]);
  for (let i = 0; i < out.length; i++) for (const candidate of tasks) {
    if (byId.get(text(candidate?.parentTaskId)) !== out[i]) continue;
    if (seen.has(candidate.id)) throw new Error('Task grouping has a cycle'); seen.add(candidate.id); out.push(candidate);
  }
  return out;
}
export function taskBagModel(tasks: readonly RawBagTask[], reports: readonly OfficeTaskView[], members: Record<string, { name?: string; role?: string }> = {}, verifier = 'Not assigned'): TaskBagModel {
  const reportById = new Map(reports.map(r => [r.id, r]));
  const envelope = (task: RawBagTask): TaskEnvelope => {
    const view = reportById.get(task.id);
    return { id: task.id, title: text(task.title) || task.id, assignee: text(task.assignee), employeeName: text(members[task.assignee]?.name) || text(task.assignee) || 'Unassigned', status: view?.report ? view.state : task.status === 'done' ? 'reported-complete' : view?.state ?? (text(task.status) || 'todo'),
      summary: view?.report?.summary ?? '', result: text(task.result), report: view?.report ?? null, review: view?.review ?? null, needsAnswer: waitsOnHuman(task), ...(task.answerDelivery ? { answerDelivery: { state: task.answerDelivery.state, recipient: text(task.answerDelivery.recipient) } } : {}),
      questions: Array.isArray(task.humanQA) ? task.humanQA.filter((q: any) => q && typeof q.q === 'string').map((q: any) => ({ q: q.q, a: typeof q.a === 'string' ? q.a : undefined, from: text(q.from), askedAt: text(q.askedAt), answeredAt: text(q.answeredAt), dismissedAt: text(q.dismissedAt) })) : [] };
  };
  const roots = tasks.filter(t => t && typeof t.id === 'string' && !t.parentTaskId && (t.isMainTask === true || tasks.some(c => c?.parentTaskId === t.id || (t.alias && c?.parentTaskId === t.alias))));
  const used = new Set<string>(), bags: TaskBag[] = []; let warning = '';
  for (const root of roots) {
    try {
      const group = taskBagMembers(tasks, root.id); const envelopes = group.map(envelope); group.forEach(t => used.add(t.id));
      const children = envelopes.filter(e => e.id !== root.id), accepted = children.filter(e => e.status === 'done').length;
      const waiting = group.some(t => t.answerDelivery && t.answerDelivery.state !== 'queued' || waitsOnHuman(t));
      const state = waiting ? 'needs-answer' : children.some(e => ['for_review', 'reported-complete'].includes(e.status)) ? 'verifying'
        : children.some(e => e.status === 'blocked') || root.status === 'blocked' ? 'blocked'
        : children.length ? accepted === children.length ? 'done' : group.some(t => t.status === 'doing') || children.some(e => ['working', 'accepted', 'changes_requested'].includes(e.status)) ? 'working' : 'not-started'
        : root.status === 'done' ? 'done' : root.status === 'doing' ? 'working' : 'not-started';
      const brief = children.filter(e => e.summary).map(e => `${e.employeeName}: ${e.summary}`).join('\n\n');
      bags.push({ id: root.id, title: text(root.title) || root.id, description: text(root.description), summary: text(root.result) || brief, taskIds: group.map(t => t.id), envelopes, archived: !!root.taskBagArchivedAt || !!root.archivedAt, state, accepted, total: children.length, verifier });
    } catch { warning = 'Some task links need review. Unlinked work is preserved below.'; }
  }
  const ungrouped = tasks.filter(t => t && typeof t.id === 'string' && !used.has(t.id)).map(envelope);
  if (ungrouped.some(t => tasks.find(raw => raw.id === t.id)?.parentTaskId)) warning = 'Some parent links are missing or circular. These tasks remain in unlinked work.';
  return { bags, ungrouped, warning };
}
