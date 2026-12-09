import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { TaskBag, TaskBagSnapshot, TaskEnvelope } from '@shared/taskBags';
import { reportDocumentPaths, reportDocumentTitle } from '@shared/officeReports';
import { MarkdownPreview } from '@/markdown/MarkdownPreview';
import { useStore } from '@/store/store';
import { AskMeTab } from '../AskMeTab';
import { ReportDocument } from './ReportsPanel';
import type { ReportLibraryState } from './useOfficeReportLibrary';
import { reportActionPrompt } from './reportRequests';
import { useReportFlow } from './reportFlowStore';
import { documentEntryKey, taskEntryKey } from './reportFlow';
import { taskNextAction } from '@shared/taskNextAction';
import { TaskPostingPanel } from './TaskPostingPanel';
import './taskBags.css';
const STATE = { 'needs-answer': 'Needs your answer', verifying: 'Waiting for verifier', working: 'In progress', blocked: 'Blocked · team action needed', done: 'Done · verified', 'not-started': 'Waiting for employee update' };
const ENVELOPE_STATE: Record<string, string> = { done: 'Done · accepted by verifier', for_review: 'Report submitted · waiting for verifier', 'reported-complete': 'Reported done · verification not recorded', awaiting_update: 'Waiting for employee update', accepted: 'Assignment accepted', working: 'In progress', doing: 'In progress', todo: 'Not started', blocked: 'Blocked', changes_requested: 'Changes requested by verifier' };
const summary = (text: string) => { const paragraph = text.trim().split(/\n\s*\n/)[0] ?? ''; return paragraph.length > 700 ? paragraph.slice(0, 697) + '…' : paragraph; };
function SeenDocument({ root, rel, library, onOpenDocument }: { root: string; rel: string; library: ReportLibraryState; onOpenDocument: (rel: string) => void }) {
  const [open, setOpen] = useState(false);
  return <details onToggle={e => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open); }}><summary>{reportDocumentTitle(rel)}</summary>{open && <ReportDocument root={root} rel={rel} onOpenDocument={onOpenDocument} onLoaded={() => { const doc = library.documents.find(d => d.rel === rel); if (doc) useReportFlow.getState().see(documentEntryKey(root, doc)); }} />}</details>;
}
type BagOperation = { bagId?: string; bagRevision?: string; status: string; version: string; rel: string; root: string; startedAt: string; error?: string };
export function TaskBagsPanel({ library }: { library: ReportLibraryState }) {
  const [data, setData] = useState<TaskBagSnapshot | null>(null), [selected, setSelected] = useState(''), [archived, setArchived] = useState(false);
  const [section, setSection] = useState<'overview' | 'reports' | 'questions' | 'posting' | 'all-questions' | 'references'>('overview');
  const [notice, setNotice] = useState(''), [busy, setBusy] = useState(false), [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false), [title, setTitle] = useState(''), [goal, setGoal] = useState(''), [target, setTarget] = useState(''), [groupIds, setGroupIds] = useState<string[]>([]);
  const [deletion, setDeletion] = useState<TaskBag | null>(null), [confirmation, setConfirmation] = useState('');
  const [document, setDocument] = useState('');
  const [expandedEnvelope, setExpandedEnvelope] = useState('');
  const alive = useRef(true), root = useRef(''), busyRef = useRef(false);
  const flow = useReportFlow(), reportRequest = useStore(s => s.officeReportRequest);
  const readState = (e: TaskEnvelope) => !e.report ? 'pending' : data && flow.seen[taskEntryKey(data.root, e)] ? 'read' : 'unread';
  const readBadge = (e: TaskEnvelope) => <span className="tb-read-state" data-read-state={readState(e)}>{!e.report ? 'No report yet' : readState(e) === 'read' ? 'Read' : 'Unread'}</span>;
  const unreadCount = (value: TaskBag) => value.envelopes.filter(e => readState(e) === 'unread').length;
  const bagReadBadge = (value: TaskBag) => {
    const unread = unreadCount(value), hasReports = value.envelopes.some(e => e.report);
    return <span className="tb-read-state" data-read-state={unread ? 'unread' : hasReports ? 'read' : 'pending'}>{unread ? `${unread} unread report${unread === 1 ? '' : 's'}` : hasReports ? 'All reports read' : 'No reports yet'}</span>;
  };
  const tabRequest = useStore(s => s.ccTabRequest);
  useEffect(() => { if (tabRequest?.tab === 'human') setSection('all-questions'); }, [tabRequest]);
  const handled = useRef<object | null>(null);
  // The panel lives in a side column, so its layout follows ITS width, not the window's: wide = list beside the
  // reader, stack = list above the reader, compact = phone-style single column.
  const panel = useRef<HTMLElement>(null), [width, setWidth] = useState<'wide' | 'stack' | 'compact'>('wide');
  useLayoutEffect(() => {
    if (section === 'reports' && expandedEnvelope) panel.current?.querySelector<HTMLElement>('.task-envelope[open]')?.scrollIntoView({ block: 'nearest' });
  }, [section, expandedEnvelope]);
  useLayoutEffect(() => {
    const el = panel.current; if (!el) return;
    const measure = (w: number) => setWidth(w >= 900 ? 'wide' : w >= 560 ? 'stack' : 'compact');
    measure(el.clientWidth);
    const watch = new ResizeObserver(entries => measure(entries[0].contentRect.width + 32));
    watch.observe(el); return () => watch.disconnect();
  }, []);
  useEffect(() => {
    alive.current = true; let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        if (typeof window.cth.hiveTaskBags !== 'function') throw new Error('Restart Logica to load the task workspace.');
        const next = await window.cth.hiveTaskBags();
        if (alive.current) {
          if (root.current && root.current !== next.root) { setSelected(''); setDeletion(null); setGroupIds([]); setDocument(''); setExpandedEnvelope(''); setSection('overview'); }
          root.current = next.root; setData(next);
        }
      } catch (error) { if (alive.current) setNotice(String(error).replace(/^Error:\s*/, '')); }
      finally { if (alive.current) timer = setTimeout(() => { void refresh(); }, 3000); }
    };
    void refresh(); return () => { alive.current = false; clearTimeout(timer); };
  }, []);
  useEffect(() => {
    if (!data || !reportRequest || handled.current === reportRequest) return;
    const bag = data.bags.find(b => b.taskIds.includes(reportRequest.taskId ?? ''));
    if (bag) { setSelected(bag.id); setArchived(bag.archived); setSection('reports'); const target = bag.envelopes.find(e => e.id === reportRequest.taskId); setExpandedEnvelope(target ? taskEntryKey(data.root, target) : ''); handled.current = reportRequest; }
    else if (reportRequest.taskId && data.ungrouped.some(e => e.id === reportRequest.taskId)) { setSelected('unlinked'); handled.current = reportRequest; }
    else if (!reportRequest.taskId) { setSection('references'); handled.current = reportRequest; }
  }, [data, reportRequest]);
  const run = async (fn: () => Promise<void>) => {
    if (busyRef.current) return; busyRef.current = true; setBusy(true); setNotice('');
    const office = root.current;
    try { await fn(); } catch (error) { if (alive.current && office === root.current) setNotice(String(error).replace(/^Error:\s*/, '')); }
    finally { busyRef.current = false; if (alive.current) setBusy(false); }
  };
  const bags = data?.bags.filter(b => b.archived === archived && (b.title + ' ' + b.id).toLowerCase().includes(query.toLowerCase())) ?? [];
  const bag = data?.bags.find(b => b.id === selected) ?? bags[0];
  const nextAction = bag ? taskNextAction(bag) : null;
  const questions = [...(data?.bags.filter(b => !b.archived).flatMap(b => b.envelopes) ?? []), ...(data?.ungrouped ?? [])].filter(e => e.needsAnswer).length;
  const choose = (id: string) => { setSelected(id); setSection('overview'); setDocument(''); setExpandedEnvelope(''); setNotice(''); };
  const archive = (value: TaskBag) => run(async () => {
    const next = await window.cth.hiveEditTaskBag(value.id, value.revision!, { kind: value.archived ? 'restore' : 'archive' });
    if (next.root !== root.current) return; setData(next); setSelected(''); setNotice(value.archived ? 'Main task and every report restored.' : 'Main task and every report archived.');
  });
  const save = (value: TaskBag) => run(async () => {
    const god = useStore.getState().agents.find(a => a.isGod && !a.exit); if (!god) throw new Error('Open the CEO session before saving this task to memory.');
    const source = await window.cth.hivePrepareTaskBagMemory(value.id, value.revision!);
    if (source.root !== root.current) return;
    const op = { ...source, requestId: crypto.randomUUID(), startedAt: new Date().toISOString(), status: 'pending' as const };
    const prompt = reportActionPrompt(source.root, source.rel, 'memory', { requestId: op.requestId, version: source.version, sourceRel: source.rel });
    if (!prompt) throw new Error('This task could not be prepared for memory.');
    flow.remember(op);
    try { useStore.getState().enqueueMessage(god.id, prompt); }
    catch { flow.remember({ ...op, status: 'error', error: 'Memory request could not be queued.' }); throw new Error('Memory request could not be queued. Try again.'); }
    setNotice('All task report envelopes were included. Waiting for the CEO’s actual memory-save confirmation.');
  });
  const group = () => run(async () => {
    let current = data; let id = target;
    if (!id) { const created = await window.cth.hiveCreateTaskBag(title, goal, root.current); current = created.snapshot; id = created.id; }
    const main = current?.bags.find(b => b.id === id); if (!main || current?.root !== root.current) throw new Error('Task changed. Refresh the list.');
    if (groupIds.length) current = await window.cth.hiveEditTaskBag(id, main.revision!, { kind: 'group', childIds: groupIds });
    if (current?.root !== root.current) return;
    setData(current); setSelected(id); setArchived(false); setCreateOpen(false); setTitle(''); setGoal(''); setGroupIds([]); setTarget(''); setNotice('Main task ready. Its assignments and reports are kept together.');
  });
  const latestMemory = (value: TaskBag) => (Object.values(flow.memory) as BagOperation[]).filter(op => op.root === data?.root && op.bagId === value.id).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  const download = (value: TaskBag, envelopeId?: string) => run(async () => {
    const result = await window.cth.hiveDownloadTaskBagPdf(data!.root, value.id, value.revision!, envelopeId);
    if (result.saved) setNotice('PDF saved: ' + result.path);
  });
  const envelope = (e: TaskEnvelope) => <details className="task-envelope" key={taskEntryKey(data!.root, e)} data-report-id={e.id} open={expandedEnvelope === taskEntryKey(data!.root, e)} onToggle={event => {
    if (event.target !== event.currentTarget || !data) return;
    const key = taskEntryKey(data.root, e);
    if (event.currentTarget.open) { setExpandedEnvelope(key); if (e.report) flow.see(key); }
    else setExpandedEnvelope(current => current === key ? '' : current);
  }}>
    <summary><span aria-hidden="true">✉</span> <strong>{e.employeeName}</strong> · {e.title}<small>{e.id} · {ENVELOPE_STATE[e.status] ?? e.status}</small>{readBadge(e)}</summary>
    {e.status === 'done' && bag?.taskIds.includes(e.id) && <button disabled={busy} onClick={() => { void download(bag, e.id); }}>Download report PDF</button>}
    {e.report ? <><MarkdownPreview source={e.report.summary} variant="card" />{e.report.blocker && <p><strong>Blocker:</strong> {e.report.blocker}</p>}{e.report.nextStep && <p><strong>Next:</strong> {e.report.nextStep}</p>}</> : <p>{e.result || 'No report has been submitted yet.'}</p>}
    {e.review ? <div className="task-bag-callout"><strong>Verifier report · {bag?.verifier}</strong><MarkdownPreview source={e.review.summary} variant="card" /></div> : <p className="task-bag-muted">Manager acceptance has not been recorded.</p>}
    {reportDocumentPaths(data?.root ?? '', e.report?.output ?? '').map(rel => <SeenDocument key={rel} root={data!.root} rel={rel} library={library} onOpenDocument={setDocument} />)}
    {!!e.questions.length && <details><summary>Questions &amp; answer history · {e.questions.length}</summary>{e.questions.map((q, i) => <div key={i}><MarkdownPreview source={q.q} variant="card" /><p><strong>Your answer:</strong> {q.a?.trim() || (q.dismissedAt ? 'Dismissed; no answer or approval was given.' : 'Required — awaiting your answer.')}</p></div>)}</details>}
    {e.answerDelivery && e.answerDelivery.state !== 'queued' && <div role="alert">Your answer is saved, but was not sent to the agent. <button disabled={busy} onClick={() => { void run(async () => { const sent = await window.cth.hiveRetryAnswerDelivery(e.id, data!.root); setNotice(sent.continued ? 'Saved answer sent. Verification is pending.' : sent.error ?? 'Delivery still pending.'); }); }}>Retry sending saved answer</button></div>}
  </details>;
  const memory = bag && latestMemory(bag), saving = memory?.status === 'pending' && Date.now()-Date.parse(memory.startedAt)<90000, saved = memory?.status === 'saved' && memory.bagRevision === bag?.revision;
  const filter = (nextArchived: boolean) => { setArchived(nextArchived); setSelected(''); setSection('overview'); setDocument(''); setExpandedEnvelope(''); };
  const activeCount = data?.bags.filter(b => !b.archived).length ?? 0, archivedCount = data?.bags.filter(b => b.archived).length ?? 0;
  const inQuestions = section === 'all-questions';
  return <section ref={panel} className="task-bags" data-width={width} aria-label="Main tasks and reports">
    <header className="task-bags-heading"><div><h2>Tasks &amp; reports</h2><p>One main task. Every assignment, report and decision inside.</p></div><button className="tb-primary" onClick={() => { setCreateOpen(true); setTarget(''); }} disabled={busy}>+ New main task / Group work</button></header>
    {notice && <p role="status" className="task-bag-callout">{notice}</p>}{data?.warning && <p role="alert">{data.warning}</p>}
    <div className="task-bags-toolbar"><div className="task-bags-filters" role="group" aria-label="Show tasks"><button aria-pressed={!archived && !inQuestions} onClick={() => filter(false)}>Active<span className="tb-count">{activeCount}</span></button><button aria-pressed={archived && !inQuestions} onClick={() => filter(true)}>Archived<span className="tb-count">{archivedCount}</span></button><button aria-pressed={inQuestions} onClick={() => { setSection('all-questions'); setDocument(''); }}>Needs your answer<span className="tb-count" data-alert={questions > 0 ? 'true' : undefined}>{questions}</span></button></div><input type="search" aria-label="Find a main task" placeholder="Find a main task…" value={query} onChange={e => setQuery(e.target.value)} /></div>
    {!data ? <p>Loading the task workspace…</p> : <div className="task-bags-layout"><nav aria-label="Main tasks">{bags.map(b => <button className="task-card" key={b.id} aria-pressed={bag?.id === b.id && selected !== 'unlinked' && section !== 'references' && !inQuestions} onClick={() => choose(b.id)}><strong>{b.title}</strong><span className="tb-pill" data-state={b.state}>{STATE[b.state]}</span><small>{b.id} · {b.accepted}/{b.total} accepted</small>{bagReadBadge(b)}{b.total > 0 && <span className="tb-meter" aria-hidden="true"><i style={{ width: Math.round(b.accepted / b.total * 100) + '%' }} /></span>}</button>)}{!bags.length && <p className="task-bag-muted">No {archived ? 'archived' : 'active'} main tasks.</p>}{!!data.ungrouped.length && <button className="task-card task-card-plain" aria-pressed={selected === 'unlinked'} onClick={() => choose('unlinked')}><strong>Unlinked existing work</strong><small>{data.ungrouped.length} {data.ungrouped.length === 1 ? 'task' : 'tasks'} · not grouped yet</small></button>}<button className="task-card task-card-plain" aria-pressed={section === 'references'} onClick={() => { setSection('references'); setDocument(''); }}><strong>Shared references</strong><small>{library.documents.length} documents</small></button></nav>
      <main className="task-bag-reader">{section === 'all-questions' ? <><h2>Questions &amp; decisions</h2><p>Answer here to continue the related task. Your answer goes to the responsible agent; verification follows their report.</p><AskMeTab /></> : section === 'references' ? <><h3>Shared reference documents</h3><p>Shared sources can belong to more than one task. Deleting a task keeps these files and saved knowledge.</p>{library.documents.map(d => <SeenDocument key={d.rel} root={library.root} rel={d.rel} library={library} onOpenDocument={setDocument} />)}</> : selected === 'unlinked' ? <><h3>Unlinked existing work</h3><p>These records need a main-task link. Existing reports are preserved. New Logica assignments are grouped automatically.</p><button onClick={() => setCreateOpen(true)}>Group selected work</button>{data.ungrouped.map(envelope)}</> : bag ? <>
        <header><small>Main task · {bag.id}</small><h2>{bag.title}</h2><div className="task-bag-status" data-state={bag.state}><span className="tb-pill" data-state={bag.state}>{STATE[bag.state]}</span><span>Verifier: {bag.verifier}</span><span>{bag.accepted}/{bag.total} employee outputs verified</span>{bag.total > 0 && <span className="tb-meter" role="progressbar" aria-label="Verified employee outputs" aria-valuemin={0} aria-valuemax={bag.total} aria-valuenow={bag.accepted}><i style={{ width: Math.round(bag.accepted / bag.total * 100) + '%' }} /></span>}</div></header>
        {nextAction && <div className="task-next-action" role="status"><div><strong>{nextAction.label}</strong><small>Responsible: {nextAction.person}</small><p>{nextAction.detail}</p></div><button onClick={() => setSection(nextAction.section)}>Open next action</button></div>}
        <div className="task-bag-actions">{bag.state === 'done' && <button disabled={busy} onClick={() => { void download(bag); }}>Download whole task PDF</button>}<button disabled={busy} onClick={() => { void archive(bag); }}>{bag.archived ? 'Restore whole task' : 'Archive whole task'}</button><button className={saved ? undefined : 'tb-primary'} disabled={busy || saving || saved} onClick={() => { void save(bag); }}>{saving ? 'Saving all reports…' : saved ? 'Saved to memory' : 'Save all to memory'}</button>{memory?.status === 'saved' && <button disabled={busy || saving} onClick={() => { void save(bag); }}>Update saved memory</button>}{memory?.status === 'error' && <button disabled={busy} onClick={() => { void save(bag); }}>Retry memory save</button>}<button disabled={busy} className="task-bag-danger" onClick={() => { setDeletion(structuredClone(bag)); setConfirmation(''); }}>Delete whole task…</button></div>
        {saving && <p role="status">Waiting for the CEO’s verified save confirmation. Saved memory has its own separate delete action.</p>}{memory?.status === 'error' && <p role="alert">{memory.error || 'Memory save was not confirmed.'}</p>}{saved && <p role="status">All report envelopes in this saved revision were confirmed in memory. Search indexing is separate.</p>}
        <div className="task-bag-tabs"><button aria-pressed={section === 'overview'} onClick={() => setSection('overview')}>Overview</button><button aria-pressed={section === 'reports'} onClick={() => setSection('reports')}>Report envelopes · {bag.envelopes.filter(e => e.id !== bag.id || e.report || e.result || e.questions.length).length}{unreadCount(bag) > 0 && <span className="tb-count" data-unread="true">{unreadCount(bag)} unread</span>}</button><button aria-pressed={section === 'questions'} onClick={() => setSection('questions')}>Questions &amp; Continue</button><button aria-pressed={section === 'posting'} onClick={() => setSection('posting')}>Posting</button></div>
        {section === 'posting' && <TaskPostingPanel key={data.root + bag.id} root={data.root} bag={bag} onChange={setData} />}
        {section === 'overview' && <><h3>Goal</h3><MarkdownPreview source={summary(bag.description.split(/\s+(?:OUTPUT|SOURCES|ACCEPTANCE|BOUNDARIES):/)[0]) || 'No separate goal was recorded.'} variant="card" />{bag.description.length > 700 || /(?:OUTPUT|SOURCES|ACCEPTANCE|BOUNDARIES):/.test(bag.description) ? <details><summary>Full task instructions</summary><MarkdownPreview source={bag.description} variant="card" /></details> : null}<h3>Summary</h3><MarkdownPreview source={summary(bag.summary) || 'A consolidated summary has not been submitted yet. Open the report envelopes for the available results.'} variant="card" /><p>{bag.accepted} of {bag.total} employee outputs accepted by the verifier.</p><h3>Assignments &amp; progress</h3><div className="task-bag-assignments">{bag.envelopes.filter(e => e.id !== bag.id).map(e => <button key={e.id} onClick={() => { setExpandedEnvelope(taskEntryKey(data!.root, e)); setSection('reports'); setDocument(''); }}><strong>{e.employeeName}</strong><span>{e.title}</span><small className="task-assignment-meta"><span>{ENVELOPE_STATE[e.status] ?? e.status}</span>{readBadge(e)}</small></button>)}</div>{bag.state === 'needs-answer' && <div className="task-bag-callout">This task is waiting on a question or answer delivery. <button onClick={() => setSection('questions')}>Answer &amp; Continue</button></div>}</>}
        {section === 'reports' && <><p>Open an envelope for the full employee report, supporting documents and verifier notes.</p>{bag.envelopes.filter(e => e.id !== bag.id || e.report || e.result || e.questions.length).map(envelope)}</>}
        {section === 'questions' && (bag.archived ? <p>Restore this whole task before answering pending questions.</p> : <><p>Your answer is required. Continue saves it and sends it to the responsible agent; verification remains pending until they report back.</p><AskMeTab taskIds={bag.taskIds} />{bag.envelopes.filter(e => e.answerDelivery && e.answerDelivery.state !== 'queued').map(envelope)}</>)}
      </> : <p>Create a main task or group your existing work to begin.</p>}{document && <details open><summary>Linked document</summary><button onClick={() => setDocument('')}>Close document</button><ReportDocument root={data.root} rel={document} onOpenDocument={setDocument} onLoaded={() => { const doc = library.documents.find(d => d.rel === document); if (doc) flow.see(documentEntryKey(data.root, doc)); }} /></details>}</main>
    </div>}
    {createOpen && <div className="task-bag-modal-backdrop"><div role="dialog" aria-modal="true" aria-label="Create or group a main task" className="task-bag-modal"><h2>Keep related work in one main task</h2><label>Main task<select value={target} onChange={e => setTarget(e.target.value)}><option value="">Create a new main task</option>{data?.bags.filter(b => !b.archived).map(b => <option value={b.id} key={b.id}>{b.title}</option>)}</select></label>{!target && <><label>Task title<input maxLength={200} value={title} onChange={e => setTitle(e.target.value)} /></label><label>Goal<textarea maxLength={12000} rows={3} value={goal} onChange={e => setGoal(e.target.value)} /></label></>}<fieldset><legend>Existing assignments and reports to include</legend>{data?.ungrouped.map(e => <label className="task-bag-check" key={e.id}><input type="checkbox" checked={groupIds.includes(e.id)} onChange={event => setGroupIds(ids => event.target.checked ? [...ids, e.id] : ids.filter(id => id !== e.id))} />{e.employeeName} · {e.title}</label>)}</fieldset><p>Grouping keeps the original IDs, reports, questions and saved knowledge.</p><div className="task-bag-actions"><button disabled={busy || (!target && (!title.trim() || !goal.trim()))} onClick={() => { void group(); }}>Create / Group task</button><button disabled={busy} onClick={() => setCreateOpen(false)}>Cancel</button></div></div></div>}
    {deletion && <div className="task-bag-modal-backdrop"><div role="dialog" aria-modal="true" aria-label="Delete whole task permanently" className="task-bag-modal"><h2>Delete “{deletion.title}”?</h2><p>This permanently removes <strong>{deletion.taskIds.length} task records</strong>, their stored reports, questions and verifier records from the office. New reports for those deleted IDs will not recreate them.</p><p><strong>Kept:</strong> saved memory/knowledge, shared source files and conversation/audit history. Delete saved knowledge separately from Memory.</p><p>You cannot restore this task using the app. Archive whole task if you want to keep it for later.</p><label>Type {deletion.id} to confirm<input autoFocus value={confirmation} onChange={e => setConfirmation(e.target.value)} /></label><div className="task-bag-actions"><button className="task-bag-danger" disabled={busy || confirmation !== deletion.id} onClick={() => { void run(async () => { const next = await window.cth.hiveEditTaskBag(deletion.id, deletion.revision!, { kind: 'delete' }); if (next.root !== root.current) return; setData(next); setSelected(''); setDeletion(null); setNotice('Main task and its report records deleted. Saved memory was kept.'); }); }}>Permanently delete whole task</button><button disabled={busy} onClick={() => setDeletion(null)}>Keep task</button></div></div></div>}
  </section>;
}
