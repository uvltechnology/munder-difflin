import type { BrowserStatus } from '@shared/browserSession';

export interface BrowserStatusSnapshot { status: BrowserStatus | null; error: string }

/** One renderer cache for every social surface. Reads never inspect a browser account. */
export function createBrowserStatusStore(readStatus: () => Promise<BrowserStatus>, pollMs = 2000) {
  let snapshot: BrowserStatusSnapshot = { status: null, error: '' };
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inFlight: Promise<BrowserStatus | null> | undefined;
  let revision = 0, pollingGeneration = 0;
  const publish = (next: BrowserStatusSnapshot) => {
    snapshot = next;
    listeners.forEach(listener => listener());
  };
  const refresh = (): Promise<BrowserStatus | null> => {
    if (inFlight) return inFlight;
    const requestedRevision = revision;
    const reading = (async () => {
      try {
        const status = await readStatus();
        if (requestedRevision === revision) publish({ status, error: '' });
      } catch {
        if (requestedRevision === revision) publish({ status: null, error: 'Browser status is unavailable. Restart Logica if it was just updated.' });
      }
      return snapshot.status;
    })();
    inFlight = reading;
    void reading.finally(() => { if (inFlight === reading) inFlight = undefined; });
    return reading;
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    if (listeners.size === 1) {
      const generation = ++pollingGeneration;
      const poll = async () => {
        await refresh();
        if (listeners.size && generation === pollingGeneration) timer = setTimeout(() => { void poll(); }, pollMs);
      };
      void poll();
    }
    return () => {
      listeners.delete(listener);
      if (!listeners.size) { ++pollingGeneration; clearTimeout(timer); }
    };
  };
  return {
    getSnapshot: () => snapshot,
    subscribe,
    refresh,
    updateStatus: (status: BrowserStatus) => { ++revision; publish({ status, error: '' }); }
  };
}
