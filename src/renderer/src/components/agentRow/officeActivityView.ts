import type { StatusKind } from '../PixelBadge';
import type { TimedRoomActivity } from '@/store/officeActivity';
import type { WorkerPresence } from '@shared/workerPresence';

export interface OfficeActivityView {
  status: StatusKind; label?: string; detail?: string; aiPaused: boolean; changedAt?: number;
}
interface EngineState {
  status: StatusKind; ptyId?: string; sleeping?: boolean; waking?: boolean;
  exit?: { verdict?: string; exitCode?: number }; neverStarted?: boolean;
}
const roomNames = { sleeping: 'a free bed', pantry: 'pantry', playstation: 'PlayStation', billiards: 'billiards', boardgames: 'board games' };

/** Focus mode uses the same scene snapshots as the office cards. A dead process
 * cannot be idle/typing/playing; these labels never alter backend work status. */
export function agentStatusView(agent: EngineState, activity?: TimedRoomActivity, typing = false, presence?: WorkerPresence): {
  status: StatusKind; label?: string; detail?: string; aiPaused: boolean; changedAt?: number;
} {
  if (agent.exit) {
    const crashed = agent.exit.verdict === 'crashed';
    const finished = agent.exit.verdict === 'finished';
    return { status: crashed ? 'blocked' : finished ? 'success' : 'idle',
      label: crashed ? 'Crashed' : finished ? 'Finished' : 'Stopped',
      detail: agent.exit.exitCode === undefined ? 'AI process ended' : `AI process exited (${agent.exit.exitCode})`, aiPaused: false };
  }
  if (agent.waking) return { status: 'idle', label: 'Waking', detail: 'Starting AI engine', aiPaused: false };
  if (typing) return { status: 'typing', aiPaused: false };
  return officeActivityView(agent, activity, presence) ?? { status: agent.status, aiPaused: false };
}

/** UI precedence only: never write cosmetic visits back to an employee's status. */
export function officeActivityView(agent: EngineState, activity?: TimedRoomActivity, presence?: WorkerPresence): OfficeActivityView | undefined {
  if (agent.exit || agent.neverStarted || !agent.ptyId) return;
  if (agent.waking) return { status: 'idle', label: 'Waking', detail: 'Starting AI engine', aiPaused: false };
  const aiPaused = !!agent.sleeping || agent.status === 'sleeping';
  if (presence?.assigned) {
    const assignment = presence.assignments[0];
    const label = assignment.kind === 'owner-waiting' ? 'Needs you' : assignment.kind === 'blocked' ? 'Blocked'
      : assignment.kind === 'reviewing' ? 'Reviewing' : assignment.kind === 'for-review' ? 'For review' : 'Assigned';
    return { status: agent.status === 'sleeping' || agent.status === 'success' ? 'idle' : agent.status,
      label, detail: `${label}: ${assignment.title}${presence.assignments.length > 1 ? ` (+${presence.assignments.length - 1})` : ''}`,
      aiPaused, changedAt: presence.changedAt };
  }
  if (!['idle', 'success', 'sleeping'].includes(agent.status)) return;
  if (presence?.keepAtDesk) return { status: 'idle', label: 'At desk', detail: 'At desk · ready for a task', aiPaused, changedAt: presence.changedAt };
  if (!activity) return aiPaused ? { status: 'idle', label: 'Idle', detail: 'Ready for a task', aiPaused } : undefined;
  const base = { status: 'idle' as StatusKind, aiPaused, changedAt: activity.changedAt };
  if (activity.phase === 'walking') return { ...base, label: 'Walking', detail: `Heading to ${roomNames[activity.kind]}` };
  switch (activity.kind) {
    case 'sleeping': return { ...base, status: 'sleeping', label: 'Sleeping', detail: 'Sleeping in bed' };
    case 'pantry': return { ...base, label: 'Pantry', detail: 'Pantry break' };
    case 'playstation': return { ...base, label: 'Playing', detail: 'Playing PlayStation' };
    case 'billiards': return { ...base, label: 'Pool', detail: 'Playing billiards' };
    case 'boardgames': return activity.game
      ? { ...base, label: activity.game === 'chess' ? 'Chess' : 'Checkers', detail: `Playing ${activity.game}${activity.partner ? ` with ${activity.partner}` : ''}` }
      : { ...base, label: 'Waiting', detail: 'Waiting for a board-game partner' };
  }
}
