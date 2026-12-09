import { documentEntryKey, taskEntryKey, reportVisibility, type ReportVisibility } from './reportFlow';
type ReportTask = Parameters<typeof taskEntryKey>[1];
type ReportDoc = Parameters<typeof documentEntryKey>[1];
export function unreadReportCount(library: { root: string; tasks: ReportTask[]; documents: ReportDoc[] }, flow: { seen: Record<string, true>; visibility: Record<string, ReportVisibility> }): number {
  return [...library.tasks.map(t => taskEntryKey(library.root, t)), ...library.documents.map(d => documentEntryKey(library.root, d))]
    .filter(key => !flow.seen[key] && reportVisibility(flow.visibility, key) === 'active').length;
}
