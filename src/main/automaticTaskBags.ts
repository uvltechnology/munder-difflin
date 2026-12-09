import type { RawBagTask } from '../shared/taskBags';

/** Only the Logica assignment protocol opts into automatic bags. Explicit
 * membership wins; dependencies are never interpreted as ownership. */
export function automaticTaskBags(cards: unknown[], godId: string, savedIds: ReadonlySet<string> = new Set()): unknown[] {
  const rows = cards.filter((t): t is RawBagTask => !!t && typeof t === 'object' && !Array.isArray(t));
  const roots = rows.filter(t => t.isMainTask === true && !t.parentTaskId);
  const next = cards.slice();
  for (const task of rows) {
    if (task.workflow !== 'logica' || typeof task.id !== 'string' || task.parentTaskId || task.isMainTask
      || task.legacyMemoryArchivedAt || task.taskBagArchivedAt || task.archivedAt || savedIds.has(task.id)
      || rows.some(t => t.parentTaskId === task.id || (task.alias && t.parentTaskId === task.alias))) continue;
    if (task.assignee === godId || task.assignee === 'god') {
      const root = { ...task, isMainTask: true }; next[next.indexOf(task)] = root; roots.push(root); continue;
    }
    const work = typeof task.work === 'string' ? task.work.trim() : '';
    const matches = work ? roots.filter(t => t.taskBagWork === work && !t.taskBagArchivedAt && !t.archivedAt) : [];
    let root = matches.length === 1 ? matches[0] : undefined;
    if (!root) {
      const id = 'main-' + task.id;
      // Never adopt an unrelated record on an ID collision.
      if (rows.some(t => t.id === id || t.alias === id)) continue;
      root = { id, title: task.title, description: task.description, assignee: godId, isMainTask: true,
        taskBagAutomatic: true, ...(work ? { taskBagWork: work } : {}), status: 'todo', dependsOn: [], priority: task.priority ?? 3, createdAt: task.createdAt };
      next.push(root); roots.push(root);
    }
    next[next.indexOf(task)] = { ...task, parentTaskId: root.id };
  }
  return next;
}
