import { useEffect } from 'react';
import { reportRelativePath } from '@shared/officeReports';
import { memoryReceiptConfirmed, memoryReceiptError, receiptPath, validMemoryOperation } from './reportFlow';
import { useReportFlow } from './reportFlowStore';

/** Reads only app-requested receipt ids and the CEO's one known memory file.
 * A queued request alone never becomes a Saved indicator. */
export function MemoryReceiptWatcher({ root }: { root: string }) {
  useEffect(() => {
    if (!root) return;
    let alive = true, busy = false;
    const check = async () => {
      if (busy) return;
      busy = true;
      try {
        const pending = Object.entries(useReportFlow.getState().memory).filter(([, op]) => validMemoryOperation(op) && op.root === root && op.status === 'pending' && reportRelativePath(root, op.rel));
        for (const [key, op] of pending) {
          const result = await window.cth.readFile(root, receiptPath(op)!);
          if (!result.ok) continue;
          let receipt: unknown;
          try { receipt = JSON.parse(result.content); } catch { continue; }
          const failure = memoryReceiptError(op, receipt);
          if (failure) {
            const current = await window.cth.getConfig();
            if (alive && current.harnessHome === root) useReportFlow.getState().memoryError(key, op.requestId, failure);
            continue;
          }
          const notes = await window.cth.readFile(root, 'hive/agents/god/memory.md');
          const config = await window.cth.getConfig();
          if (alive && config.harnessHome === root && notes.ok && memoryReceiptConfirmed(op, receipt, notes.content)) {
            useReportFlow.getState().memorySaved(key, op.requestId, (receipt as { savedAt: string }).savedAt);
          }
        }
      } catch { /* Missing/offline receipts remain pending, never falsely saved. */ }
      finally { busy = false; }
    };
    void check();
    const timer = setInterval(() => { void check(); }, 5000);
    return () => { alive = false; clearInterval(timer); };
  }, [root]);
  return null;
}
