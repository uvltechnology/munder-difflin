import { useEffect, useSyncExternalStore } from 'react';
import { useStore, type Agent } from '@/store/store';
import { chatScope } from './newTaskChatModel';
import { chatResets, chatResetView } from './chatResetState';

const EMPTY_QUEUE: { id: string }[] = [];
export function chatSubmissionBlock(agent: Pick<Agent, 'id' | 'cwd'>) {
  const scope = chatScope(agent, window.cth.platform), snapshot = chatResets.snapshot(scope);
  const state = useStore.getState();
  const receipt = state.sentLog[agent.id]?.find(item => item.id === snapshot.boundary?.queueId);
  return chatResetView(snapshot, state.messageQueues[agent.id] ?? EMPTY_QUEUE, receipt).sendBlockedReason;
}
export function useChatReset(agent: Pick<Agent, 'id' | 'cwd'>) {
  const scope = chatScope(agent, window.cth.platform);
  const snapshot = useSyncExternalStore(notify => chatResets.subscribe(scope, notify), () => chatResets.snapshot(scope));
  const queue = useStore(s => s.messageQueues[agent.id]) ?? EMPTY_QUEUE;
  const receipt = useStore(s => s.sentLog[agent.id]?.find(item => item.id === snapshot.boundary?.queueId));
  useEffect(() => {
    if (snapshot.boundary && !snapshot.boundary.confirmed && receipt?.status === 'delivered') {
      chatResets.publish(scope, { ...snapshot.boundary, confirmed: true });
    }
  }, [scope, snapshot.boundary, receipt?.status]);
  return { scope, ...chatResetView(snapshot, queue, receipt) };
}
