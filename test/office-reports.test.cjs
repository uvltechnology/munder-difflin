const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const load = require('./load-ts.cjs');

test('an old Electron bridge gives a clear restart instruction without hiding trusted employee reports', async () => {
  const { loadOfficeReportLibrary, readOfficeReport } = load('src/renderer/src/components/reports/reportLibrary.ts');
  const snapshot={tasks:[{id:'LVO-1',report:{output:'reports/a.md'}}]};
  const library=await loadOfficeReportLibrary('D:/Office',snapshot,{});
  assert.equal(library.tasks.length,1);assert.match(library.warning,/Restart Logica Virtual Office/);
  const result=await readOfficeReport('D:/Office','reports/a.md',{});
  assert.equal(result.ok,false);assert.match(result.error,/Restart Logica Virtual Office/);
});

test('report references preserve spaces and split multiple outputs and section annotations', () => {
  const { reportDocumentPaths } = load('src/shared/officeReports.ts');
  assert.deepEqual(reportDocumentPaths('D:/Logica Virtual Office', 'D:/Logica Virtual Office/product-briefs/findings/e-invitation.md; D:\\Logica Virtual Office\\product-briefs\\findings\\yamcontools.md (section 9)'),
    ['product-briefs/findings/e-invitation.md', 'product-briefs/findings/yamcontools.md']);
  assert.deepEqual(reportDocumentPaths('/office', 'reports/findings.md\n/office/reports/second.txt'), ['reports/findings.md', 'reports/second.txt']);
});

test('report reader rejects traversal, other roots, private engine files and non-document outputs', () => {
  const { reportDocumentPaths, reportRelativePath } = load('src/shared/officeReports.ts');
  for (const value of ['../secret.md','reports/../../secret.md','C:/outside/secret.md','D:/Logica Virtual Office2/a.md',
    'hive/agents/god/memory.md','palace/data.md','.codex/memory.md','reports/.env','reports/run.exe','reports/secret-store.md','reports/a.md:secret','https://example.test/a.md']) {
    assert.equal(reportRelativePath('D:/Logica Virtual Office', value), null, value);
  }
  assert.deepEqual(reportDocumentPaths('D:/Logica Virtual Office', 'No file yet'), []);
});

test('report library combines real employee evidence with shared briefs without marking them owner-approved', async () => {
  const { loadOfficeReportLibrary } = load('src/renderer/src/components/reports/reportLibrary.ts');
  const calls=[];
  const snapshot={members:[],managerId:'manager',tasks:[{id:'LVO-2',title:'Repo findings',state:'done',report:{messageId:'actual-worker-report',employeeId:'ian',status:'submitted',summary:'Findings ready',output:'D:/Office/product-briefs/findings/repo.md'},review:{decision:'accepted'}}]};
  const result=await loadOfficeReportLibrary('D:/Office',snapshot,{
    officeReportFiles:async(root)=>{calls.push(root);return {ok:true,entries:[{rel:'product-briefs/e-invitation.md',size:200,mtime:123},{rel:'product-briefs/missing-info.md',size:100,mtime:124},{rel:'product-briefs/.private.md'}]};}
  });
  assert.equal(result.tasks[0].report.messageId,'actual-worker-report');
  assert.equal(result.documents.length,2);
  assert.equal(result.documents[0].rel,'product-briefs/e-invitation.md');
  assert.deepEqual(result.taskDocuments['LVO-2'],['product-briefs/findings/repo.md']);
  assert.equal(result.count,3);
  assert.deepEqual(calls,['D:/Office']);
  assert.doesNotMatch(JSON.stringify(result.documents),/owner.approved/i);
});

test('read-only report loading preserves content and refuses unconfined paths before IPC', async () => {
  const { readOfficeReport } = load('src/renderer/src/components/reports/reportLibrary.ts');
  const calls=[];
  const api={officeReportRead:async(root,rel)=>{calls.push([root,rel]);return {ok:true,content:'# Findings\n\n**Ready**',version:'a'.repeat(64),canonicalRoot:root,rel};}};
  assert.equal((await readOfficeReport('D:/Office','product-briefs/report.md',api)).content,'# Findings\n\n**Ready**');
  assert.equal((await readOfficeReport('D:/Office','../secret.md',api)).ok,false);
  assert.equal(calls.length,1);
});

test('report actions request choices or a sourced memory update without assuming owner answers', () => {
  const {reportActionPrompt}=load('src/renderer/src/components/reports/reportRequests.ts');
  assert.equal(reportActionPrompt('D:/Office','../secret.md','memory'),null);
  const choices=reportActionPrompt('D:/Office','product-briefs/missing-info.md','questions');
  assert.match(choices,/humanQA.options/);assert.match(choices,/custom-answer field/);assert.match(choices,/preserve all past questions/);assert.match(choices,/separate owner-review task/);
  const memory=reportActionPrompt('D:/Office','product-briefs/e-invitation.md','memory');
  assert.match(memory,/unapproved prices/);assert.match(memory,/does not approve/);assert.match(memory,/If indexing is not verified, say pending/);
});

test('business findings lead the report while generated provenance stays available separately', () => {
  const {reportPresentation}=load('src/renderer/src/components/reports/reportLibrary.ts');
  const source='# E-Invitation brief\n\nPrepared by Sumeragi, from report `worker-id`.\n\nReference commit: `abc123`\n\n---\n\n## What it does\n\nA shareable event invitation.';
  const view=reportPresentation(source);
  assert.match(view.body,/# E-Invitation brief/);assert.match(view.body,/## What it does/);
  assert.doesNotMatch(view.body,/worker-id|abc123/);assert.match(view.sources,/worker-id/);assert.match(view.sources,/abc123/);
  const ordinary='# A report\n\nA decision needed before work.\n\n## Findings\nDetails.';
  assert.deepEqual(reportPresentation(ordinary),{body:ordinary,sources:''});
});

test('canonical private paths cannot be exposed through a workspace junction alias', async () => {
  const {loadOfficeReportLibrary,readOfficeReport}=load('src/renderer/src/components/reports/reportLibrary.ts');
  const library=await loadOfficeReportLibrary('D:/Office',{members:[],tasks:[],managerId:null},{officeReportFiles:async()=>({ok:true,entries:[{rel:'hive/agents/god/memory.md',mtime:0}]})});
  assert.equal(library.documents.length,0);
  const read=await readOfficeReport('D:/Office','reports/alias.md',{officeReportRead:async()=>({ok:true,canonicalRoot:'D:/Office',rel:'hive/agents/god/memory.md',content:'private notes',version:'a'.repeat(64)})});
  assert.equal(read.ok,false);assert.doesNotMatch(JSON.stringify(read),/private notes/);
});
