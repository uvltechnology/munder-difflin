import { waitsOnHuman } from './humanAsk';
import type { OfficeSnapshot } from './officeWorkflow';

export interface PresenceTask {
  id?: unknown; alias?: unknown; title?: unknown; assignee?: unknown; status?: unknown; parentTaskId?: unknown;
  isMainTask?: unknown; taskBagAutomatic?: unknown; taskBagArchivedAt?: unknown; archivedAt?: unknown;
  legacyMemoryArchivedAt?: unknown; humanQA?: unknown; answerDelivery?: { state?: unknown };
}
export interface WorkerAssignment {
  id: string; title: string; kind: 'assigned' | 'blocked' | 'owner-waiting' | 'for-review' | 'reviewing';
}
export interface WorkerPresence {
  assigned: boolean; assignments: readonly WorkerAssignment[]; keepAtDesk: boolean; idleSince: number | null; changedAt: number;
}
export const DESK_IDLE_MS = 60 * 60 * 1000;
const text = (value: unknown): string => typeof value === 'string' ? value : '';

/** Ledger ownership, not engine activity. Root containers and historical bags
 * cannot manufacture work; only the authoritative report snapshot adds review. */
export function workerAssignments(tasks: readonly PresenceTask[], workflow: OfficeSnapshot | null): Record<string, WorkerAssignment[]> {
  const byId = new Map<string, PresenceTask>();
  const parents = new Set<string>();
  for (const task of tasks) {
    const id = text(task.id); if (!id) continue;
    byId.set(id, task); if (text(task.alias)) byId.set(text(task.alias), task);
    if (text(task.parentTaskId)) parents.add(text(task.parentTaskId));
  }
  const hidden = (task: PresenceTask): boolean => {
    const seen = new Set<PresenceTask>();
    let current: PresenceTask | undefined = task;
    while (current) {
      if (seen.has(current) || current.archivedAt || current.taskBagArchivedAt || current.legacyMemoryArchivedAt) return true;
      seen.add(current); current = byId.get(text(current.parentTaskId));
    }
    return false;
  };
  const views = new Map(workflow?.tasks.map(task => [task.id, task]) ?? []);
  const assigned: Record<string, WorkerAssignment[]> = {};
  const add = (id: string, assignment: WorkerAssignment): void => { (assigned[id] ??= []).push(assignment); };
  for (const task of tasks) {
    const id = text(task.id), assignee = text(task.assignee);
    if (!id || !assignee || hidden(task)) continue;
    // Match the task UI's default without discarding raw archive/parent fields.
    const rawStatus = text(task.status);
    const status = ['todo', 'doing', 'blocked', 'done'].includes(rawStatus) ? rawStatus : 'todo';
    const waiting = waitsOnHuman(task) || !!task.answerDelivery && ['pending', 'failed'].includes(text(task.answerDelivery.state));
    const container = task.isMainTask === true || parents.has(id) || !!task.alias && parents.has(text(task.alias));
    if (container && !waiting) continue;
    const view = views.get(id);
    const current = view?.assignee === assignee ? view : undefined;
    const submitted = current?.state === 'for_review' && current.report?.employeeId === assignee && current.report.status === 'submitted';
    if (current?.state === 'done' || status === 'done' && !submitted) continue;
    const title = text(task.title) || id;
    add(assignee, { id, title, kind: waiting ? 'owner-waiting' : submitted ? 'for-review' : status === 'blocked' ? 'blocked' : 'assigned' });
    if (submitted && workflow?.managerId && workflow.managerId !== assignee) add(workflow.managerId, { id, title, kind: 'reviewing' });
  }
  return assigned;
}

/** One wall-clock deadline per worker, independent of render frames, pauses,
 * CLI activity, unrelated assignments and scene remounts. */
export class WorkerPresenceClock {
  private byId: Record<string, WorkerPresence> = {};
  update(ids: readonly string[], assignments: Record<string, WorkerAssignment[]>, now: number): Record<string, WorkerPresence> {
    const next: Record<string, WorkerPresence> = {};
    for (const id of ids) {
      const prior = this.byId[id], work = assignments[id] ?? [], assigned = work.length > 0;
      const idleSince = assigned ? null : prior?.assigned ? now : prior?.idleSince ?? now;
      const keepAtDesk = assigned || now - idleSince! < DESK_IDLE_MS;
      if (prior && prior.assigned === assigned && prior.keepAtDesk === keepAtDesk && prior.idleSince === idleSince
        && JSON.stringify(prior.assignments) === JSON.stringify(work)) next[id] = prior;
      else next[id] = { assigned, assignments: work, keepAtDesk, idleSince, changedAt: now };
    }
    this.byId = next;
    return next;
  }
}
