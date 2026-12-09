import { switchClearCommand } from '@shared/providerAutomation';
import { inferAgentProvider, type AgentProvider } from '@shared/agentProvider';
import type { HistoryWindow } from './historyModel';

export interface ChatBoundary { fileId: string; end: number; at: number; queueId: string; confirmed?: true }
interface ChatAgent {
  id: string; cwd: string; status: string; provider?: AgentProvider; command?: string;
  ptyId?: string; exit?: unknown; neverStarted?: boolean; waking?: boolean;
}
export function chatScope(agent: Pick<ChatAgent, 'cwd' | 'id'>, platform: string): string {
  const cwd = platform === 'win32' ? agent.cwd.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
    : agent.cwd.length > 1 ? agent.cwd.replace(/\/+$/, '') : agent.cwd;
  return `cth.new-task-chat.v1:${encodeURIComponent(cwd)}:${encodeURIComponent(agent.id)}`;
}
export function parseChatBoundary(value: string | null): ChatBoundary | null {
  try {
    const item = JSON.parse(value ?? 'null');
    return item && typeof item.fileId === 'string' && item.fileId.length <= 256
      && Number.isSafeInteger(item.end) && item.end >= 0 && Number.isFinite(item.at) && item.at > 0
      && typeof item.queueId === 'string' && item.queueId.length > 0 && item.queueId.length <= 256
      ? { fileId: item.fileId, end: item.end, at: item.at, queueId: item.queueId, ...(item.confirmed === true ? { confirmed: true as const } : {}) } : null;
  } catch { return null; }
}
export function newTaskAvailability(agent: ChatAgent, queued: number, question: boolean, terminalDraft: boolean): { command: string | null; reason?: string } {
  const command = switchClearCommand(inferAgentProvider(agent.command, agent.provider));
  const reason = !command ? 'This AI engine cannot confirm a fresh conversation through Chat. Use its own terminal controls.'
    : agent.exit || agent.neverStarted || !agent.ptyId ? 'Start the CEO AI before clearing its conversation.'
    : question ? 'Answer the waiting question before starting another task.'
    : agent.waking || !['idle', 'success', 'sleeping'].includes(agent.status) ? 'Wait for the current reply to finish.'
    : queued > 0 ? 'Finish or withdraw the queued messages first.'
    : terminalDraft ? 'Finish the text or selection open in the terminal first.' : undefined;
  return { command, reason };
}
/** Keep polling cursors on the original window; only the displayed rows change. */
export function chatAfterBoundary(win: HistoryWindow, boundary?: Pick<ChatBoundary, 'fileId' | 'end'> | null): HistoryWindow {
  if (!boundary?.fileId || win.fileId !== boundary.fileId) return win;
  return { ...win, items: win.items.filter(item => item.offset >= boundary.end), atStart: true };
}
