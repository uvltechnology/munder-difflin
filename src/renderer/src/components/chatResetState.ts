import { parseChatBoundary, type ChatBoundary } from './newTaskChatModel';
import type { SentEntry } from '@shared/inboxThread';

interface ResetSnapshot { boundary: ChatBoundary | null; preparing: string | null }
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Shared by every ordinary composer, including docked and focus-mode views. */
export function createChatResetStore(storage: () => Storage) {
  const entries = new Map<string, ResetSnapshot>();
  const listeners = new Map<string, Set<() => void>>();
  let generation = 0;
  const snapshot = (scope: string): ResetSnapshot => {
    if (!entries.has(scope)) {
      let boundary: ChatBoundary | null = null;
      try { boundary = parseChatBoundary(storage().getItem(scope)); } catch { /* memory-only view */ }
      entries.set(scope, { boundary, preparing: null });
    }
    return entries.get(scope)!;
  };
  const update = (scope: string, patch: Partial<ResetSnapshot>) => {
    entries.set(scope, { ...snapshot(scope), ...patch });
    listeners.get(scope)?.forEach(notify => notify());
  };
  return {
    snapshot,
    subscribe(scope: string, notify: () => void) {
      if (!listeners.has(scope)) listeners.set(scope, new Set());
      listeners.get(scope)!.add(notify);
      return () => { listeners.get(scope)?.delete(notify); };
    },
    begin(scope: string) {
      if (snapshot(scope).preparing) return null;
      const owner = String(++generation); update(scope, { preparing: owner }); return owner;
    },
    end(scope: string, owner: string) {
      if (snapshot(scope).preparing === owner) update(scope, { preparing: null });
    },
    publish(scope: string, boundary: ChatBoundary | null) {
      let saved = true;
      try {
        if (boundary) storage().setItem(scope, JSON.stringify(boundary));
        else storage().removeItem(scope);
      } catch { saved = false; }
      update(scope, { boundary }); return saved;
    }
  };
}
export const chatResets = createChatResetStore(() => window.localStorage);

export function chatResetView(snapshot: ResetSnapshot, queue: readonly { id: string }[], receipt?: Pick<SentEntry, 'status'>) {
  const { boundary, preparing } = snapshot;
  const queued = !!boundary && queue.some(item => item.id === boundary.queueId);
  const confirmed = !!boundary?.confirmed || receipt?.status === 'delivered';
  const canRecover = !!boundary && !confirmed && !queued && !preparing;
  const status = queued ? 'Chat view cleared. AI reset is queued; wait before sending your new task.'
    : confirmed ? 'New task ready. Write your instructions below.'
    : boundary ? 'AI reset is not confirmed. Use the current conversation or try New task again.' : '';
  const sendBlockedReason = preparing ? 'Preparing a fresh conversation.'
    : boundary && !confirmed ? queued ? 'Wait for the AI reset, or withdraw it using the queue controls below.'
      : 'Reset is not confirmed. Choose Use current conversation or retry New task in Chat.' : undefined;
  return { boundary, preparing: !!preparing, queued, confirmed, canRecover, status, sendBlockedReason };
}
