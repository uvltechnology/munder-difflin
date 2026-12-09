import { useEffect, useRef, useState } from 'react';
import { MarkdownPreview } from '@/markdown/MarkdownPreview';
import { useStore } from '@/store/store';
import { reportDocumentTitle, reportRelativePath } from '@shared/officeReports';
import { readOfficeReport, reportPresentation } from './reportLibrary';
import { reportActionPrompt } from './reportRequests';
import type { ReportLibraryState } from './useOfficeReportLibrary';
import './reports.css';
import { useReportFlow } from './reportFlowStore';
import { documentEntryKey, taskEntryKey, memoryOperationKey, reportVisibility } from './reportFlow';

export function ReportDocument({ root, rel, onOpenDocument, onLoaded }: { root: string; rel: string; onOpenDocument?: (rel: string) => void; onLoaded?: (version: string) => void }) {
  const [result, setResult] = useState<{ loading: boolean; content: string; error: string }>({ loading: true, content: '', error: '' });
  const loadedCallback = useRef(onLoaded); loadedCallback.current = onLoaded;
  useEffect(() => {
    let alive = true;
    setResult({ loading: true, content: '', error: '' });
    void readOfficeReport(root, rel, window.cth).then(next => {
      if (alive) { setResult(next.ok ? { loading: false, content: next.content, error: '' } : { loading: false, content: '', error: next.error }); if (next.ok) loadedCallback.current?.(next.version); }
    });
    return () => { alive = false; };
  }, [root, rel]);
  if (result.loading) return <p role="status">Loading document…</p>;
  if (result.error) return <p role="alert" className="office-report-warning">{result.error}</p>;
  const presentation = reportPresentation(result.content);
  const previewProps = { root, baseRel: rel, onOpenMarkdownLink: (path: string) => {
    const safe = reportRelativePath(root, path);
    if (safe) onOpenDocument?.(safe);
  } };
  const body = <MarkdownPreview source={presentation.body} {...previewProps} />;
  return presentation.sources ? <>{body}<details className="office-report-sources"><summary>Sources &amp; report details</summary><MarkdownPreview source={presentation.sources} {...previewProps} /></details></> : body;
}

const STATE: Record<string, string> = { done: 'Accepted by manager', for_review: 'For manager review', working: 'Employee working', accepted: 'Assignment accepted', blocked: 'Blocked', changes_requested: 'Changes requested' };

export function ReportsPanel({ library }: { library: ReportLibraryState }) {
  const request = useStore(s => s.officeReportRequest);
  const flow = useReportFlow();
  const [selected, setSelected] = useState('');
  const [file, setFile] = useState('');
  const [linkedDocument, setLinkedDocument] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [actionNotice, setActionNotice] = useState('');
  const [archiveView, setArchiveView] = useState<'active' | 'archived'>('active');
  const [loaded, setLoaded] = useState<{ root: string; rel: string; version: string; revision: string } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [updateOpen, setUpdateOpen] = useState(false);
  const [ownerNote, setOwnerNote] = useState('');
  const [reload, setReload] = useState(0);
  const [now, setNow] = useState(Date.now());
  const alive = useRef(true);
  const busy = useRef(false);
  const actionEpoch = useRef(0);
  const handledRequest = useRef<object | null>(null);
  const previousRoot = useRef(library.root);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (previousRoot.current && previousRoot.current !== library.root) {
      actionEpoch.current++; handledRequest.current = request;
      setSelected(''); setFile(''); setLinkedDocument(null); setLoaded(null);
      setArchiveView('active'); setExpanded(false); setActionNotice(''); setUpdateOpen(false); setOwnerNote('');
    }
    previousRoot.current = library.root;
  }, [library.root]);
  const queued = useRef(new Set<string>());
  const focusBefore = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!request || handledRequest.current === request) return;
    const target = library.tasks.find(item => item.id === request.taskId);
    if (request.taskId && !target) return;
    handledRequest.current = request;
    setArchiveView(target && reportVisibility(flow.visibility, taskEntryKey(library.root, target)) === 'archived' ? 'archived' : 'active');
    setSelected(request.taskId ? `task:${request.taskId}` : ''); setFile(''); setLinkedDocument(null); setLoaded(null);
  }, [request, library.tasks, library.root, flow.visibility]);
  useEffect(() => {
    if (!expanded) return;
    focusBefore.current = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.stopPropagation(); setExpanded(false); }
      if (event.key === 'Tab') {
        const parent = closeRef.current?.closest('[role="dialog"]');
        const focusable = parent?.querySelectorAll<HTMLElement>('button, a[href], [tabindex="0"]');
        if (!focusable?.length) return;
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('keydown', key, true); focusBefore.current?.focus(); };
  }, [expanded]);
  const docKey = (doc: ReportLibraryState['documents'][number]) => documentEntryKey(library.root, doc);
  const taskKey = (task: ReportLibraryState['tasks'][number]) => taskEntryKey(library.root, task);
  const documents = library.documents.filter(doc => reportVisibility(flow.visibility, docKey(doc)) === archiveView);
  const tasks = library.tasks.filter(task => reportVisibility(flow.visibility, taskKey(task)) === archiveView);
  const activeCount = library.documents.filter(doc => reportVisibility(flow.visibility, docKey(doc)) === 'active').length + library.tasks.filter(task => reportVisibility(flow.visibility, taskKey(task)) === 'active').length;
  const archivedCount = library.documents.filter(doc => reportVisibility(flow.visibility, docKey(doc)) === 'archived').length + library.tasks.filter(task => reportVisibility(flow.visibility, taskKey(task)) === 'archived').length;
  const defaultKey = documents[0] ? `doc:${documents[0].rel}` : tasks[0] ? `task:${tasks[0].id}` : '';
  const key = selected || defaultKey;
  const shared = documents.find(doc => `doc:${doc.rel}` === key);
  // Explicit task-history navigation remains readable after list-only removal.
  // Defaults still come only from the visible list.
  const task = library.tasks.find(task => `task:${task.id}` === key);
  const files = task ? library.taskDocuments[task.id] ?? [] : [];
  const rel = linkedDocument ?? shared?.rel ?? (files.includes(file) ? file : files[0]);
  const readerRevision = JSON.stringify([library.documents.find(doc => doc.rel === rel)?.modifiedAt ?? null, task?.report?.messageId ?? null, task?.review?.messageId ?? null]);
  const context = useRef(''); context.current = `${library.root}:${rel}:${readerRevision}`;
  useEffect(() => { actionEpoch.current++; setLoaded(null); }, [library.root, rel, readerRevision]);
  const entryKey = shared ? docKey(shared) : task ? taskKey(task) : null;
  const entryVisibility = entryKey ? reportVisibility(flow.visibility, entryKey) : null;
  const memory = rel ? flow.memory[memoryOperationKey(library.root, rel)] : undefined;
  const currentLoaded = loaded?.root === library.root && loaded?.rel === rel && loaded?.revision === readerRevision;
  const canAct = !!rel && !!loaded && currentLoaded && !actionBusy;
  const saved = !!memory?.savedAt;
  const newer = saved && !!loaded && currentLoaded && loaded.version !== (memory.savedVersion ?? memory.version);
  const saving = memory?.status === 'pending';
  const retryAllowed = saving && now - Date.parse(memory.startedAt) >= 120_000;
  useEffect(() => {
    if (!saving) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, [saving, memory?.requestId]);
  const choose = (value: string) => { actionEpoch.current++; setReload(value => value + 1); setSelected(value); setFile(''); setLinkedDocument(null); setActionNotice(''); setLoaded(null); setUpdateOpen(false); setOwnerNote(''); };
  const move = (visibility: 'active' | 'archived' | 'removed') => {
    if (!entryKey) return;
    flow.move(entryKey, visibility); choose('');
  };
  const requestAction = async (action: 'questions' | 'memory', retry = false) => {
    if (!rel || !canAct || busy.current || (action === 'memory' && saving && !(retry && retryAllowed))) return;
    busy.current = true;
    const epoch = actionEpoch.current;
    const sourceContext = context.current;
    const sourceRoot = library.root;
    const sourceRel = rel;
    setActionBusy(true);
    try {
      const source = await readOfficeReport(sourceRoot, sourceRel, window.cth);
      const config = await window.cth.getConfig();
      if (!alive.current || actionEpoch.current !== epoch || context.current !== sourceContext || config.harnessHome !== sourceRoot) return;
      if (!source.ok) { setActionNotice(source.error); return; }
      if (source.version !== loaded?.version) { setActionNotice('This report changed. Read the latest version before continuing.'); setLoaded(null); setReload(value => value + 1); return; }
    const state = useStore.getState();
    const god = state.agents.find(agent => agent.isGod && !agent.exit);
    const key = `${sourceRoot}:${sourceRel}:${source.version}:${action}`;
    if (!god) { setActionNotice('Setsuna is not connected. Open the CEO workspace, then try again.'); return; }
    if (action === 'questions' && queued.current.has(key)) { setActionNotice('This request is already queued for Setsuna. Check the CEO chat for the result.'); return; }
    const note = retry ? memory?.ownerNote ?? '' : ownerNote;
    const operation = action === 'memory' ? { root: sourceRoot, rel: sourceRel, version: source.version, requestId: crypto.randomUUID(), startedAt: new Date().toISOString(), status: 'pending' as const, ownerNote: note, savedAt: memory?.savedAt, savedVersion: memory?.savedVersion ?? (memory?.status === 'saved' ? memory.version : undefined) } : undefined;
    const prompt = reportActionPrompt(source.canonicalRoot, source.rel, action, operation ? { requestId: operation.requestId, version: operation.version, sourceRel, ownerNote: note } : undefined);
    if (!prompt) return;
    if (operation) flow.remember(operation);
    try {
    state.enqueueMessage(god.id, prompt);
    } catch { if (operation) flow.remember({ ...operation, status: 'error', error: 'Request could not be queued.' }); setActionNotice('Request could not be queued. Please try again.'); return; }
    queued.current.add(key);
    setUpdateOpen(false); setOwnerNote('');
    setActionNotice(action === 'questions' ? 'Request queued for Setsuna. Click Questions to answer once the choices are ready.' : 'Memory request queued for Setsuna. The CEO will confirm which notes were saved; it is not saved yet.');
    } catch { if (alive.current && actionEpoch.current === epoch) setActionNotice('Request could not be prepared. Please try again.'); }
    finally { busy.current = false; if (alive.current) setActionBusy(false); }
  };
  const panel = <section className={`office-reports${expanded ? ' is-expanded' : ''}`} role={expanded ? 'dialog' : undefined} aria-modal={expanded || undefined} aria-label="Reports and outputs">
    <header className="office-reports-heading">
      <div><h2>Reports &amp; outputs</h2><p>Read the results, supporting files, and employee reports here.</p></div>
      <button ref={closeRef} type="button" onClick={() => setExpanded(value => !value)}>{expanded ? 'Close full view' : 'Expand reader'}</button>
    </header>
    {library.error && <p role="alert" className="office-report-warning">{library.error}</p>}
    {library.warning && <p role="status" className="office-report-warning">{library.warning}</p>}
    <div className="office-report-actions office-report-filters"><button type="button" aria-pressed={archiveView === 'active'} onClick={() => { setArchiveView('active'); choose(''); }}>Active · {activeCount}</button><button type="button" aria-pressed={archiveView === 'archived'} onClick={() => { setArchiveView('archived'); choose(''); }}>Archived · {archivedCount}</button></div>
    {library.loading ? <p role="status">Loading reports…</p> : !library.count ? <p>No reports yet. Employee reports will appear here after they send an update.</p> : <div className="office-reports-layout">
      <nav className="office-reports-list" aria-label="Available reports">
        {!!documents.length && <h3>Shared product briefs</h3>}
        {documents.map(doc => <button key={doc.rel} type="button" aria-pressed={key === `doc:${doc.rel}`} onClick={() => choose(`doc:${doc.rel}`)}><strong>{doc.title}</strong><small>Shared document · {archiveView === 'archived' ? 'archived' : 'for your review'}</small></button>)}
        {!!tasks.length && <h3>Employee reports</h3>}
        {tasks.map(item => <button key={item.id} type="button" aria-pressed={key === `task:${item.id}`} onClick={() => choose(`task:${item.id}`)}><strong>{item.id} · {item.title}</strong><small>{item.employeeName} · {STATE[item.state] ?? item.state}</small></button>)}
        {!documents.length && !tasks.length && <p>{archiveView === 'archived' ? 'No archived reports.' : 'All reports have been reviewed or removed from this list.'}</p>}
      </nav>
      <main className="office-report-reader" key={`${library.root}:${key}`}>
        {shared && <><div className="office-report-meta">Shared document · review copy</div><p className="office-report-path">{rel}</p></>}
        {task && <>
          <h2>{task.title}</h2>
          <p className="office-report-meta">{task.id} · {task.employeeName} · {STATE[task.state] ?? task.state}</p>
          {task.report && <><MarkdownPreview source={task.report.summary} variant="card" />
            {task.report.blocker && <p><strong>Blocker:</strong> {task.report.blocker}</p>}
            {task.report.nextStep && <p><strong>Next step:</strong> {task.report.nextStep}</p>}
            <details><summary>Report source</summary><p>{task.report.employeeId} · {task.report.messageId}<br />Reported {new Date(task.report.createdAt).toLocaleString()}</p></details>
          </>}
          {task.review && <details><summary>Manager review</summary><MarkdownPreview source={task.review.summary} variant="card" /></details>}
          {files.length ? <div className="office-report-files" aria-label="Report documents">{files.map(path => <button key={path} type="button" aria-pressed={rel === path} onClick={() => { choose(key); setFile(path); }}>{reportDocumentTitle(path)}</button>)}</div>
            : <p>This report has no previewable workspace document. {task.report?.output}</p>}
        </>}
        {entryVisibility === 'removed' ? <p className="office-report-meta">Removed from report lists. Its source and task history are kept.</p> : entryKey && <div className="office-report-actions">
          {entryVisibility === 'active' ? <button type="button" onClick={() => move('archived')}>Archive report</button> : <><button type="button" onClick={() => move('active')}>Restore report</button><button type="button" onClick={() => move('removed')} title="Remove the archived entry from this list. The source file, task history and saved knowledge are kept.">Remove from list</button></>}
        </div>}
        {rel && reportRelativePath(library.root, rel) && <>
          <div className="office-report-actions">
            {linkedDocument && <button type="button" onClick={() => choose(key)}>Back to report</button>}
            <button type="button" disabled={!canAct} onClick={() => requestAction('questions')}>Create answer choices</button>
            <button type="button" disabled={!canAct || saving || saved} onClick={() => requestAction('memory')} title="Ask Setsuna to save confirmed facts and source references; unresolved decisions stay unresolved.">{saving ? saved ? 'Updating memory…' : 'Saving to memory…' : saved ? 'Saved to memory' : 'Save to memory'}</button>
            {saved && <button type="button" disabled={!canAct || saving} onClick={() => { setUpdateOpen(value => !value); setOwnerNote(memory?.status === 'error' ? memory.ownerNote ?? '' : ''); }}>{newer ? 'Update memory · newer report' : 'Update memory'}</button>}
            {retryAllowed && <button type="button" disabled={!canAct} onClick={() => requestAction('memory', true)}>Retry memory request</button>}
            <button type="button" onClick={() => { setExpanded(false); useStore.getState().requestCommandCenterTab('human'); }}>Questions</button>
          </div>
          {updateOpen && <div className="office-report-memory-update"><label>Additional details or corrections<textarea value={ownerNote} onChange={event => setOwnerNote(event.target.value)} placeholder="Add what should change in the saved knowledge…" /></label><button type="button" disabled={!canAct || saving || (!newer && !ownerNote.trim())} onClick={() => requestAction('memory')}>Send memory update</button></div>}
          {saving && <p role="status">Waiting for Setsuna’s save confirmation. {saved ? 'Earlier saved notes are kept.' : 'Notes are not marked saved until verified.'} {retryAllowed ? 'No confirmation yet. Check the CEO chat or retry this request.' : ''}</p>}
          {memory?.status === 'error' && <p role="alert">{memory.error ?? 'Memory save was not confirmed. Try again.'}</p>}
          {saved && <p role="status">Saved notes confirmed{memory.savedAt ? ` · ${new Date(memory.savedAt).toLocaleString()}` : ''}. {newer ? 'The report has changed; update memory when ready.' : 'You can archive this report or add an update later.'} Search indexing is separate.</p>}
          {actionNotice && <p role="status" className="office-report-action-notice">{actionNotice}</p>}
          <ReportDocument key={`${library.root}:${rel}:${readerRevision}:${reload}`} root={library.root} rel={rel} onLoaded={version => setLoaded({ root: library.root, rel, version, revision: readerRevision })} onOpenDocument={path => { choose(key); setLinkedDocument(path); }} />
        </>}
        {!shared && !task && <p>Select a report from the list.</p>}
      </main>
    </div>}
  </section>;
  return expanded ? <div className="office-reports-backdrop">{panel}</div> : panel;
}
