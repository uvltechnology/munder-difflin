import { useEffect, useRef, useState } from 'react';
import { useStore, type Agent } from '@/store/store';
import { useQuestionOpen } from '@/store/openQuestions';
import { useHasTerminalDraft } from './terminalPool';
import { HistoryView } from './HistoryView';
import { MessageQueueComposer, requestComposerFocus } from './MessageQueueComposer';
import { PixelButton } from './PixelButton';
import { chatScope, newTaskAvailability, type ChatBoundary } from './newTaskChatModel';
import { chatResets } from './chatResetState';
import { useChatReset } from './useChatReset';
const EMPTY_QUEUE: { id: string }[] = [];

/** The existing queue owns reset delivery, including its idle, picker and draft
 * gates. A clean Chat view is never evidence that the AI took the command. */
export function NewTaskChat({ agent }: { agent: Agent }) {
  const reset = useChatReset(agent), { scope, boundary } = reset;
  const starting = reset.preparing;
  const [error, setError] = useState('');
  const queue = useStore(s => s.messageQueues[agent.id]) ?? EMPTY_QUEUE;
  const question = useQuestionOpen(agent.id, agent.exit ? undefined : agent.ptyId);
  const terminalDraft = useHasTerminalDraft(agent.ptyId);
  const alive = useRef(true), running = useRef<string | null>(null);
  const latest = useRef({ scope, question, terminalDraft });
  latest.current = { scope, question, terminalDraft };
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (running.current) chatResets.end(scope, running.current);
    };
  }, [scope]);
  const availability = newTaskAvailability(agent, queue.length, question, terminalDraft);
  const publish = (next: ChatBoundary | null) => {
    if (!chatResets.publish(scope, next)) setError('The chat view could not be saved for the next app launch.');
  };

  const start = async () => {
    if (running.current || availability.reason || reset.queued) return;
    const owner = chatResets.begin(scope);
    if (!owner) return;
    running.current = owner; setError('');
    try {
      const page = await window.cth.historyPage({ agentId: agent.id });
      if (!alive.current || latest.current.scope !== scope) return;
      if (!page.ok && !['no-transcript', 'unsupported-provider'].includes(page.reason)) throw new Error('The current chat could not be read. No reset was queued; try again.');
      const state = useStore.getState(), current = state.agents.find(item => item.id === agent.id);
      if (!current || chatScope(current, window.cth.platform) !== scope) return;
      const allowed = newTaskAvailability(current, state.messageQueues[agent.id]?.length ?? 0, latest.current.question, latest.current.terminalDraft);
      if (allowed.reason || !allowed.command) throw new Error(allowed.reason || 'No supported reset command.');
      const before = new Set((state.messageQueues[agent.id] ?? []).map(entry => entry.id));
      state.enqueueMessage(agent.id, allowed.command, { fromHuman: true });
      const inserted = useStore.getState().messageQueues[agent.id]?.find(entry => !before.has(entry.id) && entry.text === allowed.command);
      if (!inserted) throw new Error('The reset could not be queued. Your current chat is still shown.');
      const next: ChatBoundary = { fileId: page.ok ? page.fileId : '', end: page.ok ? page.end : 0, at: Date.now(), queueId: inserted.id };
      publish(next);
      requestComposerFocus(agent.id);
    } catch (cause) { if (alive.current && latest.current.scope === scope) setError(String(cause).replace(/^Error:\s*/, '')); }
    finally { chatResets.end(scope, owner); running.current = null; }
  };
  return <>
    <div data-new-task-toolbar style={{ flexShrink: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '6px 12px', padding: '8px 10px', background: 'var(--cth-cream-100)', borderBottom: '1px solid var(--cth-ink-100)' }}>
      <span style={{ flex: '1 1 220px', fontSize: 12, lineHeight: 1.4, color: 'var(--cth-ink-700)' }}>Start a fresh conversation. Task reports and saved memory are kept.</span>
      <PixelButton size="sm" variant="secondary" disabled={starting || reset.queued || !!availability.reason} title={availability.reason || 'Clear this conversation and start your next task'} onClick={start}>{starting ? 'Preparing new chat…' : 'New task / Clear chat'}</PixelButton>
      {reset.canRecover && <PixelButton size="sm" variant="secondary" onClick={() => { setError(''); publish(null); requestComposerFocus(agent.id); }}>Use current conversation</PixelButton>}
      {(starting || reset.queued || availability.reason || reset.status) && <small role="status" style={{ flexBasis: '100%', color: 'var(--cth-ink-500)', lineHeight: 1.4 }}>{starting ? 'Reading the current chat before starting fresh…' : reset.queued ? reset.status : availability.reason || reset.status}</small>}
      {error && <small role="alert" style={{ flexBasis: '100%', color: 'var(--cth-coral)' }}>{error}</small>}
    </div>
    <HistoryView key={boundary ? `${scope}:${boundary.at}` : scope} agentId={agent.id} startAfter={boundary} />
    <MessageQueueComposer agent={agent} />
  </>;
}
