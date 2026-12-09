import { createHash } from 'node:crypto';
import { taskBagMembers, type RawBagTask } from '../shared/taskBags';
export type TaskBagEdit = { kind: 'archive' | 'restore' | 'delete' } | { kind: 'group'; childIds: string[] };
export function taskBagRevision(tasks: readonly RawBagTask[], rootId: string): string {
  return createHash('sha256').update(JSON.stringify(taskBagMembers(tasks, rootId))).digest('hex');
}
export function editTaskBag(tasks: readonly RawBagTask[], rootId: string, revision: string, edit: TaskBagEdit): RawBagTask[] {
  if (taskBagRevision(tasks, rootId) !== revision) throw new Error('This task changed. Review it again.');
  const group = taskBagMembers(tasks, rootId), ids = new Set(group.map(t => t.id)), aliases = new Set(group.flatMap(t => [t.id, t.alias].filter(Boolean)));
  if (edit.kind === 'delete') {
    if (tasks.some(t => !ids.has(t.id) && [t.dependsOn, t.deps, t.blockedBy].some(values => (Array.isArray(values) ? values : [values]).some(id => aliases.has(id))))) throw new Error('Another task depends on this task. Resolve that dependency before deleting.');
    return tasks.filter(t => !ids.has(t.id));
  }
  if (edit.kind === 'group') {
    if (!Array.isArray(edit.childIds) || edit.childIds.length > 200) throw new Error('Choose tasks to group');
    const selected = new Set(edit.childIds);
    if (selected.has(rootId) || [...selected].some(id => !tasks.some(t => t.id === id))) throw new Error('Invalid task grouping');
    for (const id of selected) if (taskBagMembers(tasks, id).some(t => t.id === rootId)) throw new Error('Task grouping would create a cycle');
    return tasks.map(t => t.id === rootId ? { ...t, isMainTask: true } : selected.has(t.id) ? { ...t, parentTaskId: rootId, taskBagArchivedAt: group[0].taskBagArchivedAt ?? null } : t);
  }
  const stamp = edit.kind === 'archive' ? new Date().toISOString() : null;
  return tasks.map(t => ids.has(t.id) ? { ...t, isMainTask: t.id === rootId ? true : t.isMainTask, taskBagArchivedAt: stamp } : t);
}
