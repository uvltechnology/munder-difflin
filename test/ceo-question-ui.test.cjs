const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const load = require('./load-ts.cjs');

function moduleOf(file, extra = {}) {
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {fileName:file, compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  new Function('module','exports','require',code)(mod,mod.exports,name => {
    if (name in extra) return extra[name];
    return require(name);
  });
  return mod.exports;
}

test('a pending CEO question explains where to answer and preserves queued instructions', () => {
  const { PendingQuestionNotice } = moduleOf('src/renderer/src/components/PendingQuestionNotice.tsx');
  let opened = 0;
  const node = React.createElement(PendingQuestionNotice,{name:'Setsuna',queued:1,answering:false,onAnswer:()=>opened++});
  const html = renderToStaticMarkup(node);
  assert.match(html,/Kailangan ng sagot mo/);
  assert.match(html,/Setsuna/);
  assert.match(html,/Sagutin ang tanong/);
  assert.match(html,/1 instruction/);
  assert.match(html,/hindi pa naipadala/);
  assert.equal(opened,0,'rendering cannot answer or approve anything');
  const rendered = PendingQuestionNotice(node.props);
  const children = React.Children.toArray(rendered.props.children);
  children.find(child=>child.type==='button').props.onClick();
  assert.equal(opened,1,'the single primary action opens the actual question');
});

test('the answer view clearly points to the native question, not the queue', () => {
  const { PendingQuestionNotice } = moduleOf('src/renderer/src/components/PendingQuestionNotice.tsx');
  const html = renderToStaticMarkup(React.createElement(PendingQuestionNotice,{name:'Setsuna',queued:0,answering:true,onAnswer:()=>assert.fail()}));
  assert.match(html,/Dito sasagot/);
  assert.match(html,/panel sa ibaba/);
  assert.doesNotMatch(html,/<button/,'already looking at the question: do not offer another destination');
});

test('the question notice distinguishes a paused floor from delivery after answering', () => {
  const { PendingQuestionNotice } = moduleOf('src/renderer/src/components/PendingQuestionNotice.tsx');
  const html=renderToStaticMarkup(React.createElement(PendingQuestionNotice,{name:'Setsuna',queued:1,answering:false,deliveryPaused:true,onAnswer:()=>{}}));
  assert.match(html,/Naka-pause/);
  assert.match(html,/Auto: paused/);
  assert.doesNotMatch(html,/Ipapadala ang mga ito pagkatapos/);
});

test('terminal silence cannot replace an unanswered question with Idle', () => {
  const { OpenQuestionTracker } = load('src/shared/openQuestion.ts');
  const openQuestions = new OpenQuestionTracker();
  const agent={id:'god',isGod:true,provider:'claude',status:'working',action:'tool'};
  const timers=[];
  const state={agents:[agent],updateAgent:(_id,patch)=>Object.assign(agent,patch),pushFeed:()=>{}};
  const useStore=select=>select(state); useStore.getState=()=>state;
  const {usePtyParser}=moduleOf('src/renderer/src/hooks/usePtyParser.ts',{
    react:{useCallback:fn=>fn,useEffect:()=>{},useRef:current=>({current})},
    '@/store/store':{useStore}, '@/store/openQuestions':{openQuestions},
    '@/components/ansiText':load('src/renderer/src/components/ansiText.ts'),
    '../../../shared/agentProvider':load('src/shared/agentProvider.ts')
  });
  const old=global.window;
  global.window={setTimeout:fn=>{timers.push(fn);return timers.length;},clearTimeout:()=>{}};
  try {
    const parser=usePtyParser('god');
    parser('A previous turn finished');
    openQuestions.note('god','PreToolUse','AskUserQuestion');
    Object.assign(agent,{status:'blocked',action:'asking a question'});
    timers.forEach(fn=>fn());
    assert.equal(agent.status,'blocked','a timer started before the question must not make it idle');
    parser('esc to interrupt');
    assert.equal(agent.status,'blocked','a terminal repaint must not override the question hook');
  } finally { global.window=old; }
});

test('failed question validation closes only its own question hold', () => {
  const { OpenQuestionTracker } = load('src/shared/openQuestion.ts');
  const questions = new OpenQuestionTracker();
  questions.note('god','PreToolUse','AskUserQuestion');
  questions.note('god','PostToolUseFailure','Read');
  assert.equal(questions.isOpen('god'),true,'another tool says nothing about the question');
  questions.note('god','PostToolUseFailure','AskUserQuestion');
  assert.equal(questions.isOpen('god'),false,'invalid question input must not strand the queue');
});

test('hook status keeps the question authoritative and resumes after its own validation failure', () => {
  const { OpenQuestionTracker } = load('src/shared/openQuestion.ts');
  const openQuestions = new OpenQuestionTracker();
  const agent={id:'god',provider:'claude',isGod:true,status:'idle'};
  const state={agents:[agent],updateAgent:(_id,patch)=>Object.assign(agent,patch),bumpToolCount:()=>{}};
  const useStore={getState:()=>state};
  let event;
  const source=fs.readFileSync('src/renderer/src/hooks/useHive.ts','utf8');
  const handler=source.slice(source.indexOf('  // 2) Drive avatars'),source.indexOf('  // Main has typed the first byte'));
  const js=ts.transpileModule(handler,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  const bindings={useEffect:fn=>fn(),window:{cth:{onHiveHookEvent:fn=>{event=fn;}}},useStore,openQuestions,
    inferAgentProvider:()=> 'claude',breakerLevel:{current:{}},compactTypedAt:{current:{}},handoffInBox:{current:{}},compactAtTurnEnd:{current:undefined},codexSizeDue:{current:new Set()},stationForTool:()=>({station:'desk'})};
  new Function(...Object.keys(bindings),js)(...Object.values(bindings));
  const note=(name,tool)=>event({agentId:'god',event:name,tool});
  note('PreToolUse','AskUserQuestion');
  assert.equal(agent.status,'blocked');
  note('PostToolUse','Read');
  assert.equal(agent.status,'blocked');
  note('SubagentStop');
  assert.equal(agent.status,'blocked');
  note('PostToolUseFailure','AskUserQuestion');
  assert.equal(agent.status,'working','the model is processing the failed call; there is no unanswered menu');
  note('Stop');
  assert.equal(agent.status,'idle');
});

test('Chat exposes the answer tab and overrides a cosmetic Idle badge', t => {
  const oldWindow=global.window;
  global.window={cth:{platform:'win32'}};
  t.after(()=>{global.window=oldWindow;});
  const noop=()=>{};
  const agent={id:'god',name:'Setsuna',ptyId:'pty-god',isGod:true,accent:'lilac',status:'idle',character:'michael'};
  const state={messageQueues:{god:[{id:'original',text:'Continue existing LVO-33, FB only'}]}};
  const fallback=new Proxy({}, {get:()=>()=>null});
  const overrides={
    react:React, 'react/jsx-runtime':require('react/jsx-runtime'),
    'react-i18next':{useTranslation:()=>({t:key=>key})},
    '@/store/store':{useStore:select=>select(state),triggerHistoryVisible:()=>false},
    '@/store/openQuestions':{useQuestionOpen:()=>true},
    '@/store/officeActivity':{useOfficeActivity:()=>null},
    './agentRow/officeActivityView':{officeActivityView:()=>({status:'idle',label:'Idle',detail:'Ready for a task'})},
    './reports/useOfficeReportLibrary':{useOfficeReportLibrary:()=>({root:'office'})},
    './reports/reportFlowStore':{useReportFlow:()=>({})},
    './reports/reportUnread':{unreadReportCount:()=>0},
    '@/hooks/usePtyParser':{usePtyParser:()=>noop},
    './PixelPanel':{PixelPanel:({children})=>React.createElement('main',null,children)},
    './PixelButton':{PixelButton:({children,onClick})=>React.createElement('button',{onClick},children)},
    './PixelBadge':{PixelBadge:({status,label})=>React.createElement('span',{'data-status':status},label)},
    './MessageQueueComposer':{MessageQueueComposer:()=>React.createElement('div',{'data-staged-instruction':'same-composer'})},
    './PendingQuestionNotice':moduleOf('src/renderer/src/components/PendingQuestionNotice.tsx')
  };
  const file='src/renderer/src/components/CommandCenterPanel.tsx';
  const mod={exports:{}};
  const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  new Function('module','exports','require',code)(mod,mod.exports,name=>overrides[name]??fallback);
  const html=renderToStaticMarkup(React.createElement(mod.exports.CommandCenterPanel,{agent}));
  assert.match(html,/data-status="blocked"/);
  assert.match(html,/Kailangan ng sagot mo/);
  assert.match(html,/Sagutin ang tanong/);
  assert.doesNotMatch(html,/Ready for a task|>Idle</);
  assert.equal(state.messageQueues.god[0].id,'original');
  const answerView=renderToStaticMarkup(React.createElement(mod.exports.CommandCenterPanel,{agent,fullscreen:true}));
  assert.match(answerView,/hidden=""[^>]*><div data-staged-instruction="same-composer"/,
    'an incoming question hides the same mounted composer, preserving its staged attachment state');
});

test('the queue composer labels new instructions and never disguises them as an answer', () => {
  const fallback=new Proxy({}, {get:()=>()=>null});
  const state={messageQueues:{god:[{id:'kept',text:'Continue existing LVO-33, Facebook only'}]},drafts:{}};
  const file='src/renderer/src/components/MessageQueueComposer.tsx';
  const mod={exports:{}};
  const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const overrides={
    react:{...React,useLayoutEffect:()=>{}},'react/jsx-runtime':require('react/jsx-runtime'),
    'react-i18next':{useTranslation:()=>({t:key=>key})},
    '@/store/store':{useStore:select=>select(state)}, '@/store/openQuestions':{useQuestionOpen:()=>true},
    '@/i18n/useDirection':{useRtl:()=>false}, './terminalFontSize':{useTerminalFontSize:()=>12},
    './useChatReset':{useChatReset:()=>({sendBlockedReason:undefined}),chatSubmissionBlock:()=>undefined},
    '@shared/attachDialog':{attachWants:()=>[]},
    './PixelButton':{PixelButton:({children,disabled})=>React.createElement('button',{disabled},children)}
  };
  new Function('module','exports','require',code)(mod,mod.exports,name=>overrides[name]??fallback);
  const old=global.window; global.window={cth:{platform:'win32'}};
  try {
    const html=renderToStaticMarkup(React.createElement(mod.exports.MessageQueueComposer,{agent:{id:'god',name:'Setsuna',isGod:true,ptyId:'pty-god',status:'idle'}}));
    assert.match(html,/NAKA-QUEUE NA INSTRUCTIONS/);
    assert.match(html,/Hindi pa naipadala/);
    assert.match(html,/New instruction for Setsuna/);
    assert.match(html,/I-queue ang instruction/);
    assert.doesNotMatch(html,/is busy/);
    assert.equal(state.messageQueues.god[0].id,'kept');
  } finally {global.window=old;}
});

test('main recovers the pending-question indicator only for the terminal owner', () => {
  let read;
  const source=fs.readFileSync('src/main/index.ts','utf8');
  const start=source.indexOf("ipcMain.handle('pty:list'");
  const handler=source.slice(start,source.indexOf('/** How each agent',start));
  const bindings={ipcMain:{handle:(_name,fn)=>{read=fn;}},ptyManager:{list:()=>[{id:'pty-god'},{id:'pty-worker'}]},
    ptyToAgent:new Map([['pty-god','god'],['pty-worker','worker']]),hookServer:{proof:{askOpen:id=>id==='god'}},workerWake:{waitsOnPerson:id=>id==='god'}};
  const js=ts.transpileModule(handler,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  new Function(...Object.keys(bindings),js)(...Object.values(bindings));
  assert.deepEqual(read(),[{id:'pty-god',questionOpen:true},{id:'pty-worker',questionOpen:false}]);
});

test('main recovery follows the same question lifecycle as queue delivery', () => {
  const {WorkerWakeWatchdog}=load('src/main/workerWake.ts');
  const {HookProofRecord}=load('src/main/hookProof.ts');
  const workerWake=new WorkerWakeWatchdog(),proof=new HookProofRecord(()=>100);
  let read;
  const source=fs.readFileSync('src/main/index.ts','utf8'),start=source.indexOf("ipcMain.handle('pty:list'");
  const code=ts.transpileModule(source.slice(start,source.indexOf('/** How each agent',start)),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  const bindings={workerWake,hookServer:{proof},ipcMain:{handle:(_name,fn)=>{read=fn;}},ptyManager:{list:()=>[{id:'pty-god'}]},ptyToAgent:new Map([['pty-god','god']])};
  new Function(...Object.keys(bindings),code)(...Object.values(bindings));
  const note=(event,tool)=>{workerWake.noteHook('god',event,undefined,100,tool);proof.note('god',event,undefined,{tool});};
  note('PreToolUse','AskUserQuestion');note('PostToolUse','Read');
  assert.equal(read()[0].questionOpen,true,'an unrelated tool cannot hide the native question after refresh');
  note('Stop');
  assert.equal(read()[0].questionOpen,false,'a completed turn must not leave a stale question banner');
  note('PreToolUse','ExitPlanMode');
  assert.equal(read()[0].questionOpen,true,'plan approval has the same pending-person behavior');
  note('PostToolUseFailure','ExitPlanMode');
  assert.equal(read()[0].questionOpen,false);
});

test('a resolved hookless permission still returns to Idle', () => {
  const agent={id:'god',isGod:true,provider:'custom',command:'my-agent',status:'idle'};
  const timers=[];const state={agents:[agent],updateAgent:(_id,p)=>Object.assign(agent,p),pushFeed:()=>{}};
  const useStore=s=>s(state);useStore.getState=()=>state;
  const {usePtyParser}=moduleOf('src/renderer/src/hooks/usePtyParser.ts',{
    react:{useCallback:fn=>fn,useEffect:()=>{},useRef:current=>({current})},'@/store/store':{useStore},
    '@/store/openQuestions':{openQuestions:{isOpen:()=>false}},'@/components/ansiText':load('src/renderer/src/components/ansiText.ts'),
    '../../../shared/agentProvider':load('src/shared/agentProvider.ts')
  });
  const old=global.window;global.window={setTimeout:fn=>{timers.push(fn);return 1;},clearTimeout:()=>{}};
  try {const parse=usePtyParser('god');parse('Do you want to proceed?');assert.equal(agent.status,'blocked');
    parse('Permission denied. Ready for another request.');timers.forEach(fn=>fn());assert.equal(agent.status,'idle');
  } finally {global.window=old;}
});

test('a reloaded Chat recovers a pending question and keeps it visible across a failed poll', async () => {
  let observed=null,cleanup,tick,pending=true,fail=false;
  const oldWindow=global.window,oldInterval=global.setInterval,oldClear=global.clearInterval;
  global.window={cth:{listPtys:async()=>{if(fail)throw Error('IPC unavailable');return [{id:'pty-god',questionOpen:pending}];}}};
  global.setInterval=fn=>{tick=fn;return 1;}; global.clearInterval=()=>{};
  try {
    const {useQuestionOpen}=moduleOf('src/renderer/src/store/openQuestions.ts',{
      react:{useEffect:fn=>{if(!cleanup)cleanup=fn();},useState:()=>[observed,value=>{observed=value;}],useSyncExternalStore:()=>false},
      '../../../shared/openQuestion':load('src/shared/openQuestion.ts'),
      '@/components/terminalPool':{terminalScreenLines:()=>null},
      '@shared/providerAutomation':load('src/shared/providerAutomation.ts')
    });
    assert.equal(useQuestionOpen('god','pty-god'),false);
    await Promise.resolve();await Promise.resolve();
    assert.equal(useQuestionOpen('god','pty-god'),true);
    fail=true;tick();await Promise.resolve();await Promise.resolve();
    assert.equal(useQuestionOpen('god','pty-god'),true,'an unavailable status is not an answer');
    fail=false;pending=false;tick();await Promise.resolve();await Promise.resolve();
    assert.equal(useQuestionOpen('god','pty-god'),false);
    assert.equal(useQuestionOpen('worker','pty-worker'),false,'never show a previous agent’s question');
  } finally {cleanup?.();global.window=oldWindow;global.setInterval=oldInterval;global.clearInterval=oldClear;}
});
