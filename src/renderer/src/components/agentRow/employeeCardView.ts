import { officeRoleOf, type OfficeIdentity } from '@shared/officeRoles';
import type { OfficeActivityView } from './officeActivityView';

const passiveLabels = new Set(['Walking', 'Playing', 'Pool', 'Chess', 'Checkers', 'Pantry', 'Sleeping', 'Waiting', 'Idle', 'At desk']);

/** Identity stays visible in the roster; floor recreation stays on the floor.
 * Assignment, input, startup and process-error evidence remains separate. */
export function employeeCardView(member: OfficeIdentity, status: OfficeActivityView) {
  const role = officeRoleOf(member);
  const passive = ['idle', 'sleeping', 'success'].includes(status.status)
    && (!status.label || passiveLabels.has(status.label));
  return {
    department: role?.department ?? 'Team',
    position: role?.title ?? (member.role?.trim() || 'Team member'),
    work: passive ? undefined : status
  };
}
