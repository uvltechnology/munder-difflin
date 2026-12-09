import { create } from 'zustand';
import { memoryOperationKey, validMemoryOperation, type MemoryOperation, type ReportVisibility } from './reportFlow';

const KEY = 'cth.officeReportFlow.v1';
interface FlowData { visibility: Record<string, ReportVisibility>; memory: Record<string, MemoryOperation>; seen: Record<string, true> }
interface Flow extends FlowData {
  move: (key: string, visibility: ReportVisibility) => void;
  see: (key: string) => void;
  remember: (operation: MemoryOperation) => void;
  memorySaved: (key: string, requestId: string, savedAt: string) => void;
  memoryError: (key: string, requestId: string, error: string) => void;
}
function initial(): FlowData {
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY) ?? '{}');
    const entries = (input: unknown): [string, unknown][] => input && typeof input === 'object' && !Array.isArray(input) ? Object.entries(input) : [];
    return {
      seen: Object.fromEntries(entries(value?.seen).filter(([, v]) => v === true)) as Record<string, true>,
      visibility: Object.fromEntries(entries(value?.visibility).filter(([, v]) => ['active', 'archived', 'removed'].includes(String(v)))) as FlowData['visibility'],
      memory: Object.fromEntries(entries(value?.memory).filter(([key, op]) => validMemoryOperation(op) && key === memoryOperationKey(op.root, op.rel))) as FlowData['memory']
    };
  } catch { return { visibility: {}, memory: {}, seen: {} }; }
}
function persist(data: FlowData): void { try { window.localStorage.setItem(KEY, JSON.stringify({ visibility: data.visibility, memory: data.memory, seen: data.seen })); } catch { /* session state still works */ } }
export const useReportFlow = create<Flow>((set) => ({ ...initial(),
  see: key => set(state => { if (state.seen[key]) return state; const next = { ...state, seen: { ...state.seen, [key]: true as const } }; persist(next); return next; }),
  move: (key, visibility) => set(state => { const next = { ...state, visibility: { ...state.visibility, [key]: visibility } }; persist(next); return next; }),
  remember: operation => set(state => { const next = { ...state, memory: { ...state.memory, [memoryOperationKey(operation.root, operation.rel)]: operation } }; persist(next); return next; }),
  memorySaved: (key, requestId, savedAt) => set(state => {
    const op = state.memory[key];
    if (!op || op.requestId !== requestId || op.status !== 'pending') return state;
    const next = { ...state, memory: { ...state.memory, [key]: { ...op, status: 'saved' as const, savedAt, savedVersion: op.version } } }; persist(next); return next;
  }),
  memoryError: (key, requestId, error) => set(state => {
    const op = state.memory[key];
    if (!op || op.requestId !== requestId || op.status !== 'pending') return state;
    const next = { ...state, memory: { ...state.memory, [key]: { ...op, status: 'error' as const, error } } }; persist(next); return next;
  })
}));
