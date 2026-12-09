import { useEffect, useState } from 'react';
import { OFFICE_ROLES, officeRoleOf, type OfficeRole } from '@shared/officeRoles';
import type { OfficeSnapshot, OfficeState, OfficeTaskView } from '@shared/officeWorkflow';
import { useStore } from '@/store/store';
import { PixelButton } from './PixelButton';
import './officeWorkflow.css';

const LABEL: Record<OfficeState, string> = {
  awaiting_update: 'Awaiting employee update', accepted: 'Assignment accepted', working: 'Working',
  blocked: 'Blocked', for_review: 'For manager review', changes_requested: 'Changes requested', done: 'Accepted output'
};
const when = (value: string): string => Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString() : 'Time unavailable';

/** Business reporting flow, distinct from the office floor and memory graph. */
export function OfficeWorkflowPanel() {
  const [snapshot, setSnapshot] = useState<OfficeSnapshot | null>(null);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState('ceo');
  const agents = useStore((state) => state.agents);
  const select = useStore((state) => state.select);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const next = await window.cth.officeWorkflow();
        if (alive) { setSnapshot(next); setError(false); }
      } catch { if (alive) setError(true); }
      finally { if (alive) timer = setTimeout(() => { void refresh(); }, 5000); }
    };
    void refresh();
    return () => { alive = false; clearTimeout(timer); };
  }, []);

  const members = snapshot?.members.filter((member) => !member.archived && !member.isAssistant) ?? [];
  const roleMembers = (role: OfficeRole) => members.filter((member) => officeRoleOf(member)?.id === role.id);
  const role = OFFICE_ROLES.find((item) => item.id === selected) ?? OFFICE_ROLES[0];
  const staff = roleMembers(role);
  const allTasks = snapshot?.tasks ?? [];
  const tasks = role.department === 'Management' ? allTasks : allTasks.filter((task) => staff.some((member) => member.id === task.assignee));

  const node = (item: OfficeRole) => {
    const actual = roleMembers(item);
    const owned = item.department === 'Management' ? allTasks : allTasks.filter((task) => actual.some((member) => member.id === task.assignee));
    const pending = owned.filter((task) => task.state !== 'done').length;
    const blocked = owned.filter((task) => task.state === 'blocked').length;
    return (
      <button key={item.id} type="button" className="logica-flow-node" aria-pressed={selected === item.id} onClick={() => setSelected(item.id)}>
        <strong>{actual.length === 1 ? actual[0].name : item.name}</strong>
        <span>{item.title}</span>
        <small>{!snapshot ? 'Loading staff…' : actual.length ? `${actual.length} registered · ${pending} pending${blocked ? ` · ${blocked} blocked` : ''}` : 'Not staffed'}</small>
      </button>
    );
  };

  return (
    <section className="logica-workflow" aria-label="Office workflow">
      <header className="logica-flow-header">
        <strong>Work &amp; reporting flow</strong>
        <p>Select a role to see its job, assigned work and employee reports.</p>
      </header>
      {error && <p role="alert" className="logica-flow-warning">Workflow could not refresh. {snapshot ? 'Showing the last received data; retrying automatically.' : 'Retrying automatically.'}</p>}
      {!error && !snapshot && <p role="status">Loading actual staff and tasks…</p>}
      <div className="logica-flow-chart" aria-label="Owner delegates to CEO, CEO to Office Manager, Office Manager to employees">
        <div className="logica-flow-owner"><strong>You · Owner</strong><span>Goals, business inputs &amp; decisions</span></div>
        <div className="logica-flow-arrow" aria-hidden="true">↓ goals / ↑ reports</div>
        {node(OFFICE_ROLES[0])}
        <div className="logica-flow-arrow" aria-hidden="true">↓ priorities / ↑ consolidated reports</div>
        {node(OFFICE_ROLES[1])}
        <div className="logica-flow-arrow" aria-hidden="true">↓ assignments / ↑ employee reports</div>
        <div className="logica-flow-departments">
          {(['Sales', 'Marketing', 'Production'] as const).map((department) => (
            <div className="logica-flow-department" key={department}>
              <h3>{department}</h3>
              {OFFICE_ROLES.filter((item) => item.department === department).map(node)}
            </div>
          ))}
        </div>
        <p className="logica-flow-note">Production handoff: Mileina → Louise → Marina / Ian → Graham → Sumeragi. Employees report their own work to Sumeragi.</p>
      </div>

      {snapshot && !snapshot.managerId && <p className="logica-flow-warning">{roleMembers(OFFICE_ROLES[1]).length > 1 ? 'Multiple Office Managers are registered. Keep one accountable Sumeragi for report routing.' : 'Sumeragi is not registered yet. The CEO needs an Office Manager before employee reports can be consolidated.'}</p>}
      <section className="logica-flow-job" aria-label={`${role.name} job description`}>
        <h3>{role.name} · {role.title}</h3>
        <p>{role.description}</p>
        <p><strong>Required output:</strong> {role.output}</p>
        <p><strong>Reports to:</strong> {role.id === 'ceo' ? 'You, the owner' : role.id === 'office-manager' ? 'Setsuna, CEO' : 'Sumeragi, Office Manager'}</p>
        {snapshot && !staff.length && <p className="logica-flow-note">This role has no registered worker yet. Its job description will be applied when hired.</p>}
        {staff.map((member) => {
          const engine = agents.find((agent) => agent.id === member.id);
          const engineLabel = engine?.waking ? 'Engine waking'
            : engine?.sleeping || engine?.status === 'sleeping' ? 'Registered; engine sleeping'
              : engine?.exit ? `Engine ended (${engine.exit.verdict})`
                : engine?.ptyId ? 'Engine connected' : 'Registered; engine not connected';
          return <div key={member.id} className="logica-flow-worker">
            <span>{member.name} · {engineLabel}<small>{member.id}</small></span>
            {engine && !engine.isGod && <button type="button" onClick={() => select(member.id)}>Open employee</button>}
          </div>;
        })}
      </section>

      <section aria-label="Employee sourced task status">
        <h3>{role.department === 'Management' ? 'Office tasks' : `${role.name} tasks`} · {tasks.length}</h3>
        <p className="logica-flow-note">Status comes from the assigned employee’s routed report. A submitted output needs Sumeragi’s acceptance before completion.</p>
        {snapshot && !tasks.length && <p>No workflow tasks {role.department === 'Management' ? 'assigned yet' : 'assigned to this role'}. Existing tasks appear here when assigned through the Logica workflow.</p>}
        {tasks.map((task) => <WorkflowTask key={task.id} task={task} />)}
      </section>
    </section>
  );
}

function WorkflowTask({ task }: { task: OfficeTaskView }) {
  const openReport = useStore(s => s.openOfficeReport);
  return (
    <article className="logica-flow-task">
      <div className="logica-flow-task-heading"><strong>{task.id} · {task.title}</strong><span data-state={task.state}>{LABEL[task.state]}</span></div>
      <p><strong>Accountable employee:</strong> {task.employeeName || 'Not assigned'}</p>
      {task.description && <details><summary>Brief &amp; acceptance criteria</summary><p className="logica-flow-text">{task.description}</p></details>}
      {task.report ? <>
        <PixelButton size="sm" variant="secondary" onClick={() => openReport(task.id)}>View report</PixelButton>
        <p className="logica-flow-text">{task.report.summary}</p>
        {task.report.blocker && <p className="logica-flow-text"><strong>Blocker:</strong> {task.report.blocker}</p>}
        {task.report.nextStep && <p className="logica-flow-text"><strong>Next:</strong> {task.report.nextStep}</p>}
        {task.report.output && <p className="logica-flow-text"><strong>Output reference:</strong> {task.report.output}</p>}
        <small className="logica-flow-source">Employee source: {task.report.employeeId} · {task.report.messageId}<br />Reported {when(task.report.createdAt)} · received {when(task.report.receivedAt)}</small>
      </> : <p>Awaiting the assigned employee’s first report. An assignment alone is not evidence of progress.</p>}
      {task.review && <p className="logica-flow-text"><strong>Manager review:</strong> {task.review.summary}<small className="logica-flow-source">{task.review.reviewerId} · {task.review.messageId} · {when(task.review.receivedAt)}</small></p>}
      {task.followUp && <small className="logica-flow-source">Follow-up requested {when(task.followUp.at)}</small>}
    </article>
  );
}
