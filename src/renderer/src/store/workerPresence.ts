import { useEffect } from 'react';
import { create } from 'zustand';
import { WorkerPresenceClock, workerAssignments, DESK_IDLE_MS, type WorkerPresence } from '@shared/workerPresence';
import { useStore } from './store';
import { readWorkLedger, retainTaskLedger, subscribeWorkLedger } from './taskLedger';

export const useWorkerPresenceStore = create<{ byId: Record<string, WorkerPresence> }>(() => ({ byId: {} }));
const clock = new WorkerPresenceClock();
let listeners = 0;
let stop: (() => void) | undefined;

/** Cards, focus mode and Pixi share one presence clock and the existing ledger
 * poll. A resource-paused AI is never woken merely to keep its avatar seated. */
export function retainWorkerPresence(): () => void {
  if (listeners++ === 0) {
    let deadline: ReturnType<typeof setTimeout> | undefined;
    const recompute = (): void => {
      if (deadline !== undefined) clearTimeout(deadline);
      const ledger = readWorkLedger();
      // Until the first successful ledger read, do not send anybody on a break.
      if (ledger.tasks === null) return;
      const now = Date.now();
      const next = clock.update(useStore.getState().agents.map(a => a.id), workerAssignments(ledger.tasks, ledger.workflow), now);
      const previous = useWorkerPresenceStore.getState().byId;
      if (Object.keys(next).length !== Object.keys(previous).length || Object.entries(next).some(([id, value]) => previous[id] !== value)) {
        useWorkerPresenceStore.setState({ byId: next });
      }
      const remaining = Object.values(next).filter(p => !p.assigned && p.keepAtDesk && p.idleSince !== null)
        .map(p => p.idleSince! + DESK_IDLE_MS - now);
      if (remaining.length) deadline = setTimeout(recompute, Math.max(1, Math.min(...remaining)));
    };
    const offLedger = subscribeWorkLedger(recompute);
    const offRoster = useStore.subscribe((state, previous) => {
      if (state.agents !== previous.agents && state.agents.map(a => a.id).join('\0') !== previous.agents.map(a => a.id).join('\0')) recompute();
    });
    const releasePoll = retainTaskLedger();
    recompute();
    stop = () => { offLedger(); offRoster(); releasePoll(); if (deadline !== undefined) clearTimeout(deadline); };
  }
  return () => { if (--listeners === 0) { stop?.(); stop = undefined; } };
}

export function useWorkerPresence(id: string): WorkerPresence | undefined {
  useEffect(retainWorkerPresence, []);
  return useWorkerPresenceStore(state => state.byId[id]);
}
