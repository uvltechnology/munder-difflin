const test=require('node:test');
const assert=require('node:assert/strict');
const load=require('./load-ts.cjs');
const fs=require('node:fs');
const ts=require('typescript');
function freshStore(json='{}'){
  let persisted=json;
  global.window={localStorage:{getItem:()=>persisted,setItem:(_key,value)=>{persisted=value;}}};
  const code=ts.transpileModule(fs.readFileSync('src/renderer/src/components/reports/reportFlowStore.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod={exports:{}};new Function('module','exports','require',code)(mod,mod.exports,id=>id==='./reportFlow'?load('src/renderer/src/components/reports/reportFlow.ts'):require(id));
  return {store:mod.exports.useReportFlow,persisted:()=>persisted};
}

test('archiving and removal are scoped to the office and report revision',()=>{
  const {reportEntryKey,reportVisibility}=load('src/renderer/src/components/reports/reportFlow.ts');
  const a=reportEntryKey('D:/Office','document','product-briefs/a.md','revision-1');
  const other=reportEntryKey('D:/Other','document','product-briefs/a.md','revision-1');
  const newer=reportEntryKey('D:/Office','document','product-briefs/a.md','revision-2');
  assert.equal(reportVisibility({[a]:'archived'},a),'archived');
  assert.equal(reportVisibility({[a]:'archived'},other),'active');
  assert.equal(reportVisibility({[a]:'removed'},newer),'active');
});

test('seen reports stay read after reload and only a new report or review becomes unread',()=>{
  const {taskEntryKey}=load('src/renderer/src/components/reports/reportFlow.ts');
  const {unreadReportCount}=load('src/renderer/src/components/reports/reportUnread.ts');
  const a=freshStore(),task={id:'LVO-25',report:{messageId:'report-1'},review:{messageId:'review-1'}};
  const library={root:'D:/Office',documents:[],tasks:[task]};
  assert.equal(unreadReportCount(library,a.store.getState()),1);
  a.store.getState().see(taskEntryKey(library.root,task));
  const b=freshStore(a.persisted());assert.equal(unreadReportCount(library,b.store.getState()),0);
  assert.equal(unreadReportCount({...library,root:'D:/Other'},b.store.getState()),1);
  assert.equal(unreadReportCount({...library,tasks:[{...task,review:{messageId:'review-2'}}]},b.store.getState()),1);
});

test('report flow reloads archive and saved status; malformed storage and superseded receipts cannot corrupt status',()=>{
  const {memoryOperationKey}=load('src/renderer/src/components/reports/reportFlow.ts');
  const a=freshStore('{"visibility":{"good":"archived","bad":null},"memory":{"bad":null}}');
  assert.deepEqual(a.store.getState().visibility,{good:'archived'});assert.deepEqual(a.store.getState().memory,{});
  const op={root:'D:/Office',rel:'product-briefs/a.md',version:'a'.repeat(64),requestId:'12345678-1234-1234-1234-123456789abc',startedAt:'2026-12-05T15:00:00Z',status:'pending'};
  const key=memoryOperationKey(op.root,op.rel);a.store.getState().remember(op);
  a.store.getState().memorySaved(key,op.requestId,'2026-12-05T15:01:00Z');
  const b=freshStore(a.persisted());assert.equal(b.store.getState().memory[key].status,'saved');assert.equal(b.store.getState().visibility.good,'archived');
  b.store.getState().remember({...op,requestId:'22345678-1234-1234-1234-123456789abc'});
  b.store.getState().memorySaved(key,op.requestId,'2026-12-05T15:02:00Z');assert.equal(b.store.getState().memory[key].status,'pending');
});

test('receipt watcher verifies actual notes and current office before confirming a pending save',async(t)=>{
  const {memoryOperationKey}=load('src/renderer/src/components/reports/reportFlow.ts');
  const h=freshStore();const store=h.store;
  const op={root:'D:/Office',rel:'product-briefs/a.md',version:'a'.repeat(64),requestId:'12345678-1234-1234-1234-123456789abc',startedAt:'2026-12-05T15:00:00Z',status:'pending'};
  const key=memoryOperationKey(op.root,op.rel);store.getState().remember(op);
  let notes='',root='D:/Other';
  const receipt={requestId:op.requestId,sourceRel:op.rel,sha256:op.version,savedAt:'2026-12-05T15:01:00Z',memoryPath:'hive/agents/god/memory.md'};
  window.cth={getConfig:async()=>({harnessHome:root}),readFile:async(_root,rel)=>({ok:true,content:rel.endsWith('.json')?JSON.stringify(receipt):notes})};
  let effect;const code=ts.transpileModule(fs.readFileSync('src/renderer/src/components/reports/MemoryReceiptWatcher.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod={exports:{}};new Function('module','exports','require',code)(mod,mod.exports,id=>id==='react'?{useEffect:fn=>{effect=fn;}}:id==='./reportFlowStore'?{useReportFlow:store}:id==='./reportFlow'?load('src/renderer/src/components/reports/reportFlow.ts'):load('src/shared/officeReports.ts'));
  const run=async()=>{mod.exports.MemoryReceiptWatcher({root:op.root});const cleanup=effect();await new Promise(resolve=>setImmediate(resolve));cleanup();};
  await run();assert.equal(store.getState().memory[key].status,'pending');
  notes=`Source ${op.rel}\nActual notes.\n<!-- LOGICA_REPORT_MEMORY ${op.requestId} ${op.version} -->`;
  await run();assert.equal(store.getState().memory[key].status,'pending');
  root=op.root;await run();assert.equal(store.getState().memory[key].status,'saved');
  const next={...op,requestId:'22345678-1234-1234-1234-123456789abc',savedAt:receipt.savedAt,savedVersion:op.version};
  store.getState().remember(next);Object.assign(receipt,{requestId:next.requestId,status:'error',error:'Source changed before save.'});
  await run();assert.equal(store.getState().memory[key].status,'error');assert.equal(store.getState().memory[key].savedAt,receipt.savedAt);
});

test('queued memory is not saved until matching receipt and actual notes are present',()=>{
  const {memoryReceiptConfirmed}=load('src/renderer/src/components/reports/reportFlow.ts');
  const op={root:'D:/Office',rel:'product-briefs/a.md',version:'a'.repeat(64),requestId:'12345678-1234-1234-1234-123456789abc',startedAt:'2026-12-05T15:00:00Z',status:'pending'};
  const receipt={requestId:op.requestId,sourceRel:op.rel,sha256:op.version,savedAt:'2026-12-05T15:01:00Z',memoryPath:'hive/agents/god/memory.md'};
  const notes=`Source: ${op.rel}\nVerified facts.\n<!-- LOGICA_REPORT_MEMORY ${op.requestId} ${op.version} -->`;
  assert.equal(memoryReceiptConfirmed(op,receipt,notes),true);
  assert.equal(memoryReceiptConfirmed(op,null,notes),false);
  assert.equal(memoryReceiptConfirmed(op,receipt,''),false);
  assert.equal(memoryReceiptConfirmed(op,{...receipt,sha256:'b'.repeat(64)},notes),false);
  assert.equal(memoryReceiptConfirmed(op,{...receipt,requestId:'other'},notes),false);
  assert.equal(memoryReceiptConfirmed(op,{...receipt,savedAt:'2026-12-04T15:01:00Z'},notes),false);
});
