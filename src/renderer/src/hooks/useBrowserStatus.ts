import { useSyncExternalStore } from 'react';
import { createBrowserStatusStore } from './browserStatusStore';

const browserStatusStore = createBrowserStatusStore(() => window.cth.browserStatus());

/** Subscribes only to cached IPC state. Account checks remain explicit UI actions. */
export function useBrowserStatus() {
  const snapshot = useSyncExternalStore(browserStatusStore.subscribe, browserStatusStore.getSnapshot, browserStatusStore.getSnapshot);
  return { ...snapshot, refresh: browserStatusStore.refresh, updateStatus: browserStatusStore.updateStatus };
}
