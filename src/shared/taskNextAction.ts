import type { TaskBag } from './taskBags';
export function taskNextAction(bag: Pick<TaskBag, 'state' | 'envelopes' | 'verifier' | 'posting' | 'archived'> & Partial<Pick<TaskBag, 'id'>>): { label: string; person: string; section: 'questions' | 'reports' | 'posting' | 'overview'; detail: string } {
  if (bag.archived) return { label: 'Archived', person: 'You', section: 'overview', detail: 'Restore the whole task to continue.' };
  if (bag.state === 'needs-answer') return { label: 'Kailangan ng sagot mo', person: 'You', section: 'questions', detail: 'Answer the pending question, then Continue to send it to the responsible employee.' };
  if (bag.state === 'verifying') return { label: 'For review', person: bag.verifier, section: 'reports', detail: 'The employee report is waiting for verification.' };
  if (bag.state === 'blocked') return { label: 'Blocked', person: bag.envelopes.find(e => e.status === 'blocked')?.employeeName || bag.verifier, section: 'reports', detail: 'Open the report blocker to see what the team needs next.' };
  if (bag.state === 'done' && bag.posting?.state === 'approved') return { label: 'Ready to post', person: 'You → Lichty', section: 'posting', detail: 'Approved package ready to assign. Lichty must recheck the selected accounts before publishing.' };
  if (bag.posting?.state === 'assigned') return { label: 'Posting assigned', person: 'Lichty', section: 'posting', detail: 'Waiting for the actual published receipt or a specific blocker. Assignment is not a published receipt.' };
  if (bag.state === 'done') return { label: bag.posting ? 'Review posting package' : 'For your review', person: 'You', section: bag.posting ? 'posting' : 'reports', detail: 'Employee outputs are verified. Review the result and choose your next action.' };
  const employees = bag.envelopes.filter(e => e.id !== bag.id);
  const active = employees.find(e => ['doing', 'working', 'changes_requested'].includes(e.status));
  const accepted = employees.find(e => e.status === 'accepted');
  const queued = employees.find(e => ['todo', 'awaiting_update'].includes(e.status));
  if (!employees.length) return { label: 'Waiting for delegation', person: bag.verifier, section: 'overview', detail: 'No employee assignment has been recorded yet.' };
  if (bag.state === 'not-started' || !active && !accepted) return { label: 'Waiting for employee update', person: queued?.employeeName || bag.verifier, section: 'overview', detail: 'No employee progress has been recorded yet.' };
  if (active) return { label: 'In progress', person: active.employeeName || bag.verifier, section: 'overview', detail: 'The assigned employee is preparing the next report.' };
  return { label: 'Assignment accepted', person: accepted!.employeeName || bag.verifier, section: 'overview', detail: 'The employee accepted the assignment; progress has not been reported yet.' };
}
