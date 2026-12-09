import { create } from 'zustand';
import type { RoomActivity } from '@/scene/office/officeActivities';

export interface TimedRoomActivity extends RoomActivity { changedAt: number }
/** Ephemeral scene view. Nothing here is persisted to agents or employee reports. */
export const useOfficeActivity = create<{ byId: Record<string, TimedRoomActivity> }>(() => ({ byId: {} }));
let owner: object | undefined;

/** Old asynchronous scene callbacks cannot overwrite or clear a newer scene. */
export function startOfficeActivitySession() {
  const token = {};
  owner = token;
  useOfficeActivity.setState({ byId: {} });
  return {
    publish(id: string, activity: RoomActivity | undefined) {
      if (owner !== token) return;
      const previous = useOfficeActivity.getState().byId[id];
      if (!activity && !previous) return;
      if (activity && previous && activity.kind === previous.kind && activity.phase === previous.phase
        && activity.game === previous.game && activity.partner === previous.partner) return;
      const byId = { ...useOfficeActivity.getState().byId };
      if (activity) byId[id] = { ...activity, changedAt: Date.now() };
      else delete byId[id];
      useOfficeActivity.setState({ byId });
    },
    dispose() {
      if (owner !== token) return;
      owner = undefined;
      useOfficeActivity.setState({ byId: {} });
    }
  };
}
