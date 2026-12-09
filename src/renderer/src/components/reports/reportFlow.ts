export type ReportVisibility = 'active' | 'archived' | 'removed';
export interface MemoryOperation {
  root: string; rel: string; version: string; requestId: string; startedAt: string;
  status: 'pending' | 'saved' | 'error'; savedAt?: string; savedVersion?: string; error?: string; ownerNote?: string;
}
export function reportEntryKey(root: string, kind: string, id: string, version: string): string {
  const normalized = root.replace(/\\/g, '/').replace(/\/$/, '');
  return JSON.stringify([/^[a-z]:/i.test(normalized) ? normalized.toLowerCase() : normalized, kind, id, version]);
}
export function reportVisibility(records: Record<string, ReportVisibility>, key: string): ReportVisibility { return records[key] ?? 'active'; }
export function memoryOperationKey(root: string, rel: string): string { return reportEntryKey(root, 'memory', rel, ''); }
export function validMemoryOperation(value: unknown): value is MemoryOperation {
  if (!value || typeof value !== 'object') return false;
  const op = value as MemoryOperation;
  return typeof op.root === 'string' && typeof op.rel === 'string' && !!op.root && !!op.rel
    && typeof op.requestId === 'string' && typeof op.version === 'string'
    && typeof op.startedAt === 'string' && Number.isFinite(Date.parse(op.startedAt))
    && ['pending', 'saved', 'error'].includes(op.status) && !!receiptPath(op)
    && (op.ownerNote === undefined || typeof op.ownerNote === 'string')
    && (op.savedVersion === undefined || /^[a-f0-9]{64}$/i.test(op.savedVersion))
    && (op.status !== 'saved' || (typeof op.savedAt === 'string' && Number.isFinite(Date.parse(op.savedAt))));
}
export function memoryReceiptError(op: MemoryOperation, value: unknown): string | null {
  if (!value || typeof value !== 'object' || !receiptPath(op)) return null;
  const r = value as Record<string, unknown>;
  return r.requestId === op.requestId && r.sourceRel === op.rel && r.sha256 === op.version
    && r.status === 'error' && typeof r.error === 'string' && !!r.error.trim()
    ? r.error.slice(0, 1000) : null;
}
export function documentEntryKey(root: string, doc: { rel: string; modifiedAt?: number }): string {
  return reportEntryKey(root, 'document', doc.rel, String(doc.modifiedAt));
}
export function taskEntryKey(root: string, task: { id: string; report?: { messageId?: string } | null; review?: { messageId?: string } | null }): string {
  return reportEntryKey(root, 'task', task.id, `${task.report?.messageId}:${task.review?.messageId ?? ''}`);
}
export function receiptPath(op: MemoryOperation): string | null {
  return /^[a-f0-9-]{36}$/i.test(op.requestId) && /^[a-f0-9]{64}$/i.test(op.version)
    ? `reports/.memory-receipts/${op.requestId}.json` : null;
}
export function memoryReceiptConfirmed(op: MemoryOperation, value: unknown, notes: string): boolean {
  if (!value || typeof value !== 'object' || !receiptPath(op)) return false;
  const r = value as Record<string, unknown>;
  return r.requestId === op.requestId && r.sourceRel === op.rel && r.sha256 === op.version
    && r.memoryPath === 'hive/agents/god/memory.md' && typeof r.savedAt === 'string'
    && Number.isFinite(Date.parse(r.savedAt)) && Date.parse(r.savedAt) >= Date.parse(op.startedAt)
    && notes.includes(op.rel) && notes.includes(`<!-- LOGICA_REPORT_MEMORY ${op.requestId} ${op.version} -->`);
}
