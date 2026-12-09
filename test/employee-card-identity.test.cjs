const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const load = require('./load-ts.cjs');
const file = 'src/renderer/src/components/agentRow/employeeCardView.ts';
const view = fs.existsSync(file) ? load(file) : {};
const { OFFICE_ROLES } = load('src/shared/officeRoles.ts');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

function renderEmployee(surface, agent, activity, presence) {
  const relative = surface === 'card' ? 'AgentCard' : 'FullscreenTerminal';
  const filename = `src/renderer/src/components/${relative}.tsx`;
  let source = fs.readFileSync(filename, 'utf8');
  if (surface === 'sidebar') {
    const ast = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    source = ast.statements.filter(node => ts.isImportDeclaration(node) || ts.isVariableStatement(node) && node.declarationList.declarations.some(d => d.name.getText(ast) === 'SidebarRow')).map(node => node.getText(ast)).join('\n');
  }
  const noop = () => null;
  const empty = new Proxy({}, { get: () => noop });
  const state = { setAgentNote: noop, renameAgent: noop, openTaskDetail: noop };
  const req = id => {
    if (id === 'react') return { ...React, memo: fn => fn, useState: v => [v, noop], useRef: v => ({ current: v }), useCallback: fn => fn, useEffect: noop };
    if (id === 'react/jsx-runtime') return require(id);
    if (id === 'react-i18next') return { useTranslation: () => ({ t: key => key }) };
    if (id === './agentRow/employeeCardView') return fs.existsSync(file) ? load(file) : empty;
    if (id === './agentRow/officeActivityView') return load('src/renderer/src/components/agentRow/officeActivityView.ts');
    if (id === './agentRow/EmployeeDepartment') return { EmployeeDepartment: ({ department }) => React.createElement('span', null, department) };
    if (id === './PixelPanel') return { PixelPanel: ({ children }) => React.createElement('div', null, children) };
    if (id === './PixelBadge') return { PixelBadge: ({ label, status }) => React.createElement('span', null, label || status), labelKeyByStatus: { idle: 'Idle', working: 'Working' } };
    if (id === './terminalPool') return { useHasTerminalDraft: () => false };
    if (id === '@/store/useAgent') return { useAgent: () => agent };
    if (id === '@/store/officeActivity') return { useOfficeActivity: fn => fn({ byId: { [agent.id]: activity } }) };
    if (id === '@/store/workerPresence') return { useWorkerPresence: () => presence };
    if (id === '@/store/store') return { useStore: fn => fn(state) };
    if (id === '@/store/taskLedger') return { useTaskLedger: () => ({ tasks: [] }), ticketOf: () => undefined };
    if (id === '@/i18n/useDirection') return { useRtl: () => false };
    if (id === './terminalFontSize') return { useTerminalFontSize: () => 12 };
    if (id === '@shared/engine') return { ENGINE_NAME: { claude: 'Claude' } };
    if (id === '@/store/config') return { modelWord: () => 'Sonnet' };
    if (id === '@shared/floorActionWord') return { actionWords: value => value };
    if (id === './agentRow/ContextGauge') return { contextPercent: () => null, ContextGauge: noop };
    return empty;
  };
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const mod = { exports: {} }; new Function('module', 'exports', 'require', compiled)(mod, mod.exports, req);
  const props = surface === 'card'
    ? { ...agent, role: agent.description, officeActivity: load('src/renderer/src/components/agentRow/officeActivityView.ts').agentStatusView(agent, activity, false, presence), assignedWork: presence?.assigned }
    : { id: agent.id, drag: {}, scale: { name: 12, portrait: 28, portraitScale: 1 } };
  return renderToStaticMarkup(mod.exports[surface === 'card' ? 'AgentCard' : 'SidebarRow'](props));
}

test('employee cards identify every department and position using the canonical roster', () => {
  assert.equal(typeof view.employeeCardView, 'function');
  for (const role of OFFICE_ROLES) {
    const result = view.employeeCardView({ name: role.name, character: role.character }, { status: 'idle', label: 'Walking' });
    assert.equal(result.department, role.department);
    assert.equal(result.position, role.title);
    assert.equal(result.work, undefined);
  }
});

test('renamed employees keep their position and unknown hires do not get an invented department', () => {
  assert.equal(typeof view.employeeCardView, 'function');
  assert.equal(view.employeeCardView({ name: 'Renamed', character: 'custom:logica-lichty' }, { status: 'idle' }).position, 'Social Media Specialist');
  const custom = view.employeeCardView({ name: 'New hire', role: 'Customer Support' }, { status: 'idle' });
  assert.equal(custom.department, 'Team');
  assert.equal(custom.position, 'Customer Support');
  assert.equal(view.employeeCardView({}, { status: 'idle' }).position, 'Team member');
});

test('passive floor activities stay off employee cards while actual work and process problems remain visible', () => {
  assert.equal(typeof view.employeeCardView, 'function');
  for (const label of ['Walking', 'Playing', 'Pool', 'Chess', 'Checkers', 'Pantry', 'Sleeping', 'Waiting', 'Idle', 'At desk']) {
    assert.equal(view.employeeCardView({}, { status: label === 'Sleeping' ? 'sleeping' : 'idle', label, detail: 'Recreation' }).work, undefined);
  }
  for (const state of [
    { status: 'idle', label: 'Assigned', detail: 'Assigned: LVO-33' },
    { status: 'idle', label: 'Needs you' },
    { status: 'idle', label: 'For review' },
    { status: 'idle', label: 'Reviewing' },
    { status: 'working', detail: 'Editing slides' },
    { status: 'compacting' }, { status: 'typing' },
    { status: 'blocked', label: 'Crashed' }, { status: 'idle', label: 'Stopped' },
    { status: 'success', label: 'Finished' }, { status: 'idle', label: 'Waking' }
  ]) assert.deepEqual(view.employeeCardView({}, state).work, state);
});

for (const surface of ['card', 'sidebar']) {
  test(`${surface} renders department and position instead of idle recreation`, () => {
    const html = renderEmployee(surface, { id: 'lichty', name: 'Lichty', character: 'custom:logica-lichty', status: 'idle', ptyId: 'pty-l', project: 'Office', accent: 'lavender' }, { kind: 'billiards', phase: 'arrived', changedAt: 42 });
    assert.match(html, /Marketing/);
    assert.match(html, /Social Media Specialist/);
    assert.doesNotMatch(html, /Pool|Playing billiards/);
  });
  test(`${surface} keeps assignment status separate from department and position`, () => {
    const html = renderEmployee(surface, { id: 'lichty', name: 'Lichty', character: 'custom:logica-lichty', status: 'idle', ptyId: 'pty-l', project: 'Office', accent: 'lavender' }, undefined, { assigned: true, assignments: [{ kind: 'assigned', title: 'Publish Sunday' }], changedAt: 42 });
    assert.match(html, /Marketing/);
    assert.match(html, /Social Media Specialist/);
    assert.match(html, /Assigned/);
    assert.match(html, /Publish Sunday/);
  });
}
