import { officeRoleOf, type OfficeIdentity } from './officeRoles';

export interface OfficeMember extends OfficeIdentity { id: string; name: string }
export type OfficeMembers = Record<string, OfficeMember>;
export type OfficeTask = Record<string, unknown>;
export interface OfficeMessage { id: string; from: string; to: string; act: string; body: string; work?: string; created_at: string }
export interface OfficeReport {
  messageId: string; employeeId: string; status: 'accepted' | 'working' | 'blocked' | 'submitted';
  summary: string; nextStep: string; blocker: string; output: string; createdAt: string; receivedAt: string;
}
export interface OfficeReview { messageId: string; reviewerId: string; reportId: string; decision: 'accepted' | 'changes_requested'; summary: string; createdAt: string; receivedAt: string }
export type OfficeState = 'awaiting_update' | 'accepted' | 'working' | 'blocked' | 'for_review' | 'changes_requested' | 'done';
export interface OfficeTaskView {
  id: string; title: string; description: string; assignee: string; employeeName: string; createdAt: string;
  state: OfficeState; report: OfficeReport | null; review: OfficeReview | null; followUp: { key: string; at: string } | null;
}
export interface OfficeFollowUp { taskId: string; from: string; to: string; key: string; reason: string }
export interface OfficeSnapshot { members: OfficeMember[]; managerId: string | null; tasks: OfficeTaskView[] }
export const OFFICE_FOLLOW_UP_MS = 15 * 60 * 1000;
export function officeMessageKind(body: string): 'status' | 'review' | null {
  const marker = /^(LOGICA_STATUS|LOGICA_REVIEW)\r?\n/.exec(body)?.[1];
  return marker === 'LOGICA_STATUS' ? 'status' : marker === 'LOGICA_REVIEW' ? 'review' : null;
}
const text = (value: unknown, max = 4000): string => typeof value === 'string' ? value.trim().slice(0, max) : '';
const object = (value: unknown): Record<string, unknown> | null => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;

export function officeManager(members: OfficeMembers): OfficeMember | undefined {
  const managers = Object.values(members).filter((m) => !m.archived && !m.isAssistant && officeRoleOf(m)?.id === 'office-manager');
  return managers.length === 1 ? managers[0] : undefined;
}
function employee(members: OfficeMembers, id: string): OfficeMember | undefined {
  const member = members[id];
  const role = member && officeRoleOf(member)?.id;
  return member && !member.archived && !member.isGod && !member.isAssistant && role !== 'office-manager' && role !== 'ceo' ? member : undefined;
}
function readReport(value: unknown, assignee: string): OfficeReport | null {
  const row = object(value);
  if (!row || row.employeeId !== assignee || !text(row.messageId) || !['accepted', 'working', 'blocked', 'submitted'].includes(String(row.status))
    || !text(row.summary) || !Number.isFinite(Date.parse(String(row.createdAt))) || !Number.isFinite(Date.parse(String(row.receivedAt)))) return null;
  return row as unknown as OfficeReport;
}
/** Called only for a successfully delivered message, whose from is set by the router. */
export function applyOfficeMessage(tasks: OfficeTask[], message: OfficeMessage, members: OfficeMembers, receivedAt: string): OfficeTask[] {
  const kind = officeMessageKind(message.body);
  const reportMessage = kind === 'status';
  const reviewMessage = kind === 'review';
  if ((!reportMessage && !reviewMessage) || !['inform', 'done', 'note'].includes(message.act)) return tasks;
  let body: Record<string, unknown> | null;
  try { body = object(JSON.parse(message.body.slice(message.body.indexOf('\n') + 1))); } catch { return tasks; }
  const taskId = text(body?.taskId, 200);
  const index = tasks.findIndex((task) => task.id === taskId || task.alias === taskId);
  if (!body || !taskId || index < 0 || !text(message.id) || !message.work) return tasks;
  const task = tasks[index];
  if (message.work !== task.id && message.work !== task.alias) return tasks;
  const manager = officeManager(members);
  const sourceAt = Date.parse(message.created_at);
  const receipt = Date.parse(receivedAt);
  if (!Number.isFinite(sourceAt) || !Number.isFinite(receipt) || sourceAt > receipt + 5 * 60_000) return tasks;
  const assignee = text(task.assignee);
  const previous = readReport(task.officeReport, assignee);
  let patch: OfficeTask;
  if (reportMessage) {
    if (!employee(members, message.from) || message.from !== assignee || !manager || message.to !== manager.id
      || !['accepted', 'working', 'blocked', 'submitted'].includes(String(body.status)) || !text(body.summary)
      || (body.status === 'blocked' && !text(body.blocker))) return tasks;
    if (previous && (previous.messageId === message.id || sourceAt < Date.parse(previous.createdAt))) return tasks;
    const report: OfficeReport = { messageId: message.id, employeeId: message.from, status: body.status as OfficeReport['status'],
      summary: text(body.summary), nextStep: text(body.nextStep), blocker: text(body.blocker), output: text(body.output),
      createdAt: message.created_at, receivedAt };
    patch = { workflow: 'logica', officeReport: report, status: report.status === 'blocked' ? 'blocked' : 'doing' };
  } else {
    const ceo = Object.values(members).find((m) => m.isGod && !m.archived);
    if (!manager || message.from !== manager.id || !ceo || message.to !== ceo.id || !previous || previous.status !== 'submitted'
      || (body.decision === 'accepted' && !text(previous.output)) || body.reportId !== previous.messageId || !['accepted', 'changes_requested'].includes(String(body.decision))
      || !text(body.summary) || sourceAt < Date.parse(previous.createdAt)) return tasks;
    const priorReview = object(task.officeReview);
    if (priorReview?.messageId === message.id || (priorReview?.reportId === previous.messageId
      && sourceAt < Date.parse(String(priorReview.createdAt)))) return tasks;
    const review: OfficeReview = { messageId: message.id, reviewerId: message.from, reportId: previous.messageId,
      decision: body.decision as OfficeReview['decision'], summary: text(body.summary), createdAt: message.created_at, receivedAt };
    patch = { officeReview: review, status: review.decision === 'accepted' ? 'done' : 'doing' };
  }
  return tasks.map((row, at) => at === index ? { ...row, ...patch } : row);
}
/** A raw task label is never used as proof of employee progress or acceptance. */
export function officeTaskViews(tasks: OfficeTask[], members: OfficeMembers): OfficeTaskView[] {
  return tasks.filter((t) => t.workflow === 'logica' && typeof t.id === 'string').map((task) => {
    const assignee = text(task.assignee);
    const report = readReport(task.officeReport, assignee);
    const manager = officeManager(members);
    const rawReview = object(task.officeReview);
    const review = report?.status === 'submitted' && rawReview?.reportId === report.messageId
      && rawReview.reviewerId === manager?.id && (rawReview.decision === 'changes_requested' || (rawReview.decision === 'accepted' && !!text(report.output)))
      ? rawReview as unknown as OfficeReview : null;
    const state: OfficeState = review ? review.decision === 'accepted' ? 'done' : 'changes_requested'
      : !report ? 'awaiting_update' : report.status === 'blocked' ? 'blocked' : report.status === 'submitted' ? 'for_review' : report.status === 'accepted' ? 'accepted' : 'working';
    const followUp = object(task.officeFollowUp);
    return { id: text(task.id), title: text(task.title), description: text(task.description), assignee, employeeName: members[assignee]?.name ?? assignee,
      createdAt: text(task.createdAt), state, report, review,
      followUp: followUp && text(followUp.key) && text(followUp.at) ? { key: text(followUp.key), at: text(followUp.at) } : null };
  });
}
export function officeFollowUps(tasks: OfficeTask[], members: OfficeMembers, now: number): OfficeFollowUp[] {
  const manager = officeManager(members);
  if (!manager) return [];
  const ceo = Object.values(members).find((m) => m.isGod && !m.archived);
  return officeTaskViews(tasks, members).flatMap((task) => {
    if (task.state === 'done' || !employee(members, task.assignee)) return [];
    const lastAt = Date.parse(task.report?.receivedAt ?? task.createdAt);
    if (!Number.isFinite(lastAt) || now - lastAt < OFFICE_FOLLOW_UP_MS) return [];
    const key = `${task.assignee}:${task.state}:${task.report?.messageId ?? task.createdAt}`;
    if (task.followUp?.key === key) return [];
    const needsManager = task.state === 'for_review' || task.state === 'blocked';
    if (needsManager && !ceo) return [];
    return [{ taskId: task.id, from: needsManager ? ceo!.id : manager.id, to: needsManager ? manager.id : task.assignee, key,
      reason: needsManager ? `Resolve the ${task.state === 'for_review' ? 'pending output review' : 'employee blocker'} for ${task.id}. Preserve the employee source and report the outcome to Setsuna.`
        : `Follow up on ${task.id}: report actual progress, a blocker, or a submitted output to Sumeragi using LOGICA_STATUS. The owner is not the source of this update.` }];
  });
}
