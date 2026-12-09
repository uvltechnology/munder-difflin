const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const load=require('./load-ts.cjs');

function readerHarness(componentFile='ReportsPanel'){
  let slots=[],cursor=0,effects=[],previous=[],cleanup=[];
  const hooks={useState(initial){const at=cursor++;if(!(at in slots))slots[at]=typeof initial==='function'?initial():initial;return[slots[at],value=>{slots[at]=typeof value==='function'?value(slots[at]):value;}];},useRef(initial){return hooks.useState({current:initial})[0];},
    useEffect(fn,deps){const at=cursor++;if(!previous[at]||deps.some((value,i)=>value!==previous[at][i])){cleanup[at]?.();previous[at]=deps;effects.push(()=>{cleanup[at]=fn();});}}};
  const state={officeReportRequest:null,agents:[],enqueueMessage:()=>{},requestCommandCenterTab:()=>{}};
  const store=selector=>selector(state);store.getState=()=>state;
  const flow={visibility:{},memory:{},seen:{},see(key){flow.seen[key]=true;},move(key,value){flow.visibility={...flow.visibility,[key]:value};},remember(op){flow.memory={...flow.memory,[requireFlow.memoryOperationKey(op.root,op.rel)]:op};}};
  const requireFlow=load('src/renderer/src/components/reports/reportFlow.ts');
  const jsx=require('react/jsx-runtime');
  const read={...load('src/renderer/src/components/reports/reportLibrary.ts')};
  const mock=new Proxy({},{get:()=>()=>null});
  const req=id=>{
    if(id==='react')return {...hooks,useLayoutEffect:hooks.useEffect};if(id==='react/jsx-runtime')return jsx;
    if(id==='@/store/store')return {useStore:store};
    if(id==='@shared/officeReports')return load('src/shared/officeReports.ts');
    if(id==='./reportLibrary')return read;
    if(id==='./reportRequests')return load('src/renderer/src/components/reports/reportRequests.ts');
    if(id==='./reportFlow')return requireFlow;
    if(id==='./reportFlowStore'){const hook=()=>flow;hook.getState=()=>flow;return {useReportFlow:hook};}
    if(id==='./ReportsPanel')return {ReportDocument:function ReportDocument(){return null;}};
    if(id==='@/markdown/MarkdownPreview')return {MarkdownPreview:function MarkdownPreview(){return null;}};
    return mock;
  };
  const code=ts.transpileModule(fs.readFileSync(`src/renderer/src/components/reports/${componentFile}.tsx`,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const mod={exports:{}};new Function('module','exports','require',code)(mod,mod.exports,req);
  return {...mod.exports,state,flow,render:async(Component,props)=>{cursor=0;effects=[];const tree=Component(props);effects.forEach(fn=>fn());await Promise.resolve();return tree;},dispose:()=>cleanup.forEach(fn=>fn?.())};
}
function nodes(tree){if(!tree||typeof tree!=='object')return[];if(Array.isArray(tree))return tree.flatMap(nodes);return[tree,...nodes(tree.props?.children)];}
function text(tree){if(typeof tree==='string'||typeof tree==='number')return String(tree);if(Array.isArray(tree))return tree.map(text).join(' ');return tree?.props?text(tree.props.children):'';}

function readStatusFixture(){
 const envelope=(id,name)=>({id,title:`${name} output`,employeeName:name,status:'done',result:'',questions:[],report:{summary:`${name} report`,messageId:`${id}-report`},review:{summary:'Accepted',messageId:`${id}-review`}});
 const bag={id:'main',revision:'rev',title:'Sunday',description:'Draft',summary:'Ready',state:'done',verifier:'Sumeragi',total:2,accepted:2,archived:false,taskIds:['main','first','second'],envelopes:[envelope('first','Lichty'),envelope('second','Marina')]};
 const snapshot={root:'D:/Office',bags:[bag],ungrouped:[]};
 global.window={cth:{hiveTaskBags:async()=>snapshot}};
 return{bag,snapshot,props:{library:{root:snapshot.root,documents:[]}}};
}

test('assignment rows show read state and open only the chosen report without acknowledging an overview',async(t)=>{
 const h=readerHarness('TaskBagsPanel');t.after(h.dispose);const f=readStatusFixture();
 await h.render(h.TaskBagsPanel,f.props);let tree=await h.render(h.TaskBagsPanel,f.props);
 const rows=nodes(tree).filter(n=>n.type==='button'&&nodes(n).some(c=>c.props?.className==='tb-read-state'));
 const first=rows.find(n=>text(n).includes('Lichty output'));
 assert.ok(first,'an assignment row must have an explicit read badge');assert.match(text(first),/Unread/);
 assert.match(text(tree),/2 unread reports/);assert.deepEqual(h.flow.seen,{},'a visible summary must not mark employee reports read');
 first.props.onClick();tree=await h.render(h.TaskBagsPanel,f.props);
 let envelopes=nodes(tree).filter(n=>n.type==='details'&&n.props.className==='task-envelope');
 assert.equal(envelopes.find(n=>n.props['data-report-id']==='first').props.open,true);
 assert.equal(envelopes.find(n=>n.props['data-report-id']==='second').props.open,false);
 assert.deepEqual(h.flow.seen,{},'acknowledgement waits for the envelope to actually open');
 const current={open:true};envelopes.find(n=>n.props['data-report-id']==='first').props.onToggle({target:current,currentTarget:current});
 tree=await h.render(h.TaskBagsPanel,f.props);assert.match(text(tree),/1 unread report/);
 const key=load('src/renderer/src/components/reports/reportFlow.ts').taskEntryKey;
 assert.equal(h.flow.seen[key(f.snapshot.root,f.bag.envelopes[0])],true);
 assert.equal(h.flow.seen[key(f.snapshot.root,f.bag.envelopes[1])],undefined);
 nodes(tree).find(n=>n.type==='button'&&text(n)==='Overview').props.onClick();tree=await h.render(h.TaskBagsPanel,f.props);
 const row=nodes(tree).find(n=>n.type==='button'&&text(n).includes('Lichty output'));
 assert.ok(nodes(row).some(n=>n.props?.['data-read-state']==='read'&&text(n)==='Read'));
});

test('pending assignments are not called read and new review revisions become unread again',async(t)=>{
 const h=readerHarness('TaskBagsPanel');t.after(h.dispose);const f=readStatusFixture();
 f.bag.envelopes[1]={...f.bag.envelopes[1],report:null,review:null,status:'working'};
 const key=load('src/renderer/src/components/reports/reportFlow.ts').taskEntryKey;
 h.flow.seen[key(f.snapshot.root,f.bag.envelopes[0])]=true;
 await h.render(h.TaskBagsPanel,f.props);let tree=await h.render(h.TaskBagsPanel,f.props);
 let row=nodes(tree).find(n=>n.type==='button'&&text(n).includes('Marina output'));
 assert.match(text(row),/No report yet/);assert.ok(nodes(row).some(n=>n.props?.['data-read-state']==='pending'));
 assert.match(text(tree),/All reports read/);
 f.bag.envelopes[0]={...f.bag.envelopes[0],review:{summary:'Rechecked',messageId:'new-review'}};
 tree=await h.render(h.TaskBagsPanel,f.props);
 row=nodes(tree).find(n=>n.type==='button'&&text(n).includes('Lichty output'));
 assert.match(text(row),/Unread/);assert.match(text(tree),/1 unread report/);
});

test('a linked report request opens its own envelope and does not mark unrelated reports read',async(t)=>{
 const h=readerHarness('TaskBagsPanel');t.after(h.dispose);const f=readStatusFixture();h.state.officeReportRequest={taskId:'second',seq:1};
 await h.render(h.TaskBagsPanel,f.props);await h.render(h.TaskBagsPanel,f.props);const tree=await h.render(h.TaskBagsPanel,f.props);
 const envelopes=nodes(tree).filter(n=>n.type==='details'&&n.props.className==='task-envelope');
 assert.equal(envelopes.find(n=>n.props['data-report-id']==='second').props.open,true);
 assert.equal(envelopes.find(n=>n.props['data-report-id']==='first').props.open,false);
 assert.deepEqual(h.flow.seen,{});
});

test('Active exits the question mode and restores the main task actions',async(t)=>{
 const h=readerHarness('TaskBagsPanel');t.after(h.dispose);
 const bag={id:'main',revision:'rev',title:'Sunday',description:'Draft',summary:'Ready',state:'done',verifier:'Sumeragi',total:1,accepted:1,archived:false,taskIds:['main','child'],envelopes:[]};
 global.window={cth:{hiveTaskBags:async()=>({root:'D:/Office',bags:[bag],ungrouped:[]})}};
 const props={library:{root:'D:/Office',documents:[]}};
 await h.render(h.TaskBagsPanel,props);let tree=await h.render(h.TaskBagsPanel,props);
 nodes(tree).find(n=>n.type==='button'&&text(n).startsWith('Needs your answer')).props.onClick();tree=await h.render(h.TaskBagsPanel,props);assert.match(text(tree),/Questions & decisions/);
 nodes(tree).find(n=>n.type==='button'&&text(n).startsWith('Active')).props.onClick();tree=await h.render(h.TaskBagsPanel,props);assert.ok(nodes(tree).some(n=>n.type==='button'&&text(n)==='Archive whole task'));
});

test('opening a linked report document acknowledges the document revision after it loads',async(t)=>{
 const h=readerHarness('TaskBagsPanel');t.after(h.dispose);
 const doc={rel:'product-briefs/result.md',modifiedAt:42};global.window={cth:{hiveTaskBags:async()=>({root:'D:/Office',bags:[],ungrouped:[]})}};
 const props={library:{root:'D:/Office',documents:[doc]}};await h.render(h.TaskBagsPanel,props);let tree=await h.render(h.TaskBagsPanel,props);
 nodes(tree).find(n=>n.type==='button'&&text(n).startsWith('Shared references')).props.onClick();tree=await h.render(h.TaskBagsPanel,props);
 nodes(tree).find(n=>n.props?.rel===doc.rel).props.onOpenDocument(doc.rel);tree=await h.render(h.TaskBagsPanel,props);
 const reader=nodes(tree).find(n=>n.type?.name==='ReportDocument'&&n.props.rel===doc.rel);assert.equal(typeof reader.props.onLoaded,'function');reader.props.onLoaded('hash');
 assert.equal(h.flow.seen[load('src/renderer/src/components/reports/reportFlow.ts').documentEntryKey(props.library.root,doc)],true);
});

test('full document reader discards late responses and reports missing files without showing the old document',async(t)=>{
  const h=readerHarness();t.after(h.dispose);const pending={};
  global.window={cth:{officeReportRead:(root,rel)=>new Promise(resolve=>pending[rel]=value=>resolve({...value,canonicalRoot:root,rel,version:'a'.repeat(64)}))}};
  await h.render(h.ReportDocument,{root:'D:/Office',rel:'reports/old.md'});
  await h.render(h.ReportDocument,{root:'D:/Office',rel:'reports/new.md'});
  pending['reports/new.md']({ok:true,content:'# New report',size:12});await new Promise(resolve=>setImmediate(resolve));
  let tree=await h.render(h.ReportDocument,{root:'D:/Office',rel:'reports/new.md'});
  assert.equal(tree.props.source,'# New report');
  pending['reports/old.md']({ok:true,content:'# Old report',size:12});await new Promise(resolve=>setImmediate(resolve));
  tree=await h.render(h.ReportDocument,{root:'D:/Office',rel:'reports/new.md'});assert.equal(tree.props.source,'# New report');
  await h.render(h.ReportDocument,{root:'D:/Office',rel:'reports/missing.md'});
  pending['reports/missing.md']({ok:false,error:'ENOENT'});await new Promise(resolve=>setImmediate(resolve));
  tree=await h.render(h.ReportDocument,{root:'D:/Office',rel:'reports/missing.md'});
  assert.equal(tree.props.role,'alert');assert.match(text(tree),/missing|could not be opened/);assert.doesNotMatch(text(tree),/# New report/);
});

test('task report request opens the actual employee report with all output documents and matching review',async(t)=>{
  const h=readerHarness();t.after(h.dispose);h.state.officeReportRequest={taskId:'LVO-2',seq:1};
  const library={root:'D:/Office',loading:false,error:'',warning:'',count:1,documents:[],tasks:[{id:'LVO-2',title:'Repo findings',employeeName:'Ian',state:'done',report:{summary:'Two findings files',employeeId:'ian',messageId:'source-2',createdAt:'2026-12-05T15:00:00Z'},review:{summary:'Both files checked'}}],taskDocuments:{'LVO-2':['reports/one.md','reports/two.md']}};
  await h.render(h.ReportsPanel,{library});let tree=await h.render(h.ReportsPanel,{library});
  assert.match(text(tree),/Ian/);assert.match(text(tree),/Accepted by manager/);assert.match(text(tree),/source-2/);
  const files=nodes(tree).filter(n=>n.type==='button'&&['One','Two'].includes(text(n)));assert.equal(files.length,2);
  files[1].props.onClick();tree=await h.render(h.ReportsPanel,{library});
  assert.ok(nodes(tree).some(n=>n.props?.rel==='reports/two.md'));
});

test('View report follows an archived task into Archived without restoring it to Active',async(t)=>{
  const h=readerHarness();t.after(h.dispose);h.state.officeReportRequest={taskId:'LVO-2',seq:2};
  const task={id:'LVO-2',title:'Archived result',employeeName:'Ian',state:'done',report:{summary:'Done',messageId:'source-2'}};
  const library={root:'D:/Office',loading:false,error:'',warning:'',count:1,documents:[],tasks:[task],taskDocuments:{}};
  const key=load('src/renderer/src/components/reports/reportFlow.ts').taskEntryKey(library.root,task);h.flow.visibility[key]='archived';
  await h.render(h.ReportsPanel,{library});const tree=await h.render(h.ReportsPanel,{library});
  assert.match(text(tree),/Archived result/);assert.ok(nodes(tree).find(n=>n.type==='button'&&text(n)==='Restore report'));
  assert.equal(h.flow.visibility[key],'archived');
});

test('View report can still read a removed task while keeping it out of both lists',async(t)=>{
  const h=readerHarness();t.after(h.dispose);h.state.officeReportRequest={taskId:'LVO-2',seq:99};
  const task={id:'LVO-2',title:'Retained result',employeeName:'Ian',state:'done',report:{summary:'Done',messageId:'source-2'}};
  const library={root:'D:/Office',loading:false,error:'',warning:'',count:1,documents:[],tasks:[task],taskDocuments:{'LVO-2':['reports/a.md']}};
  const key=load('src/renderer/src/components/reports/reportFlow.ts').taskEntryKey(library.root,task);h.flow.visibility[key]='removed';
  await h.render(h.ReportsPanel,{library});const tree=await h.render(h.ReportsPanel,{library});
  assert.ok(nodes(tree).some(n=>n.props?.rel==='reports/a.md'));assert.equal(h.flow.visibility[key],'removed');
  assert.match(text(tree),/Active ·\s+0/);assert.match(text(tree),/Archived ·\s+0/);
  assert.equal(nodes(tree).some(n=>n.type==='button'&&['Archive report','Restore report','Remove from list'].includes(text(n))),false);
});

test('a new authenticated task report reloads the same output path before allowing a memory update',async(t)=>{
  const h=readerHarness();t.after(h.dispose);const task={id:'LVO-2',title:'Result',employeeName:'Ian',state:'done',report:{summary:'Report A',messageId:'report-A'}};
  const library={root:'D:/Office',loading:false,error:'',warning:'',count:1,documents:[],tasks:[task],taskDocuments:{'LVO-2':['product-briefs/findings/qa.md']}};
  const memoryKey=load('src/renderer/src/components/reports/reportFlow.ts').memoryOperationKey(library.root,library.taskDocuments['LVO-2'][0]);
  h.flow.memory[memoryKey]={root:library.root,rel:library.taskDocuments['LVO-2'][0],version:'a'.repeat(64),savedVersion:'a'.repeat(64),savedAt:'2026-12-05T15:01:00Z',status:'saved'};
  let tree=await h.render(h.ReportsPanel,{library});let doc=nodes(tree).find(n=>n.props?.onLoaded);doc.props.onLoaded('a'.repeat(64));tree=await h.render(h.ReportsPanel,{library});const oldKey=doc.key;
  library.tasks=[{...task,report:{summary:'Report B',messageId:'report-B'}}];
  tree=await h.render(h.ReportsPanel,{library});tree=await h.render(h.ReportsPanel,{library});doc=nodes(tree).find(n=>n.props?.onLoaded);
  assert.notEqual(doc.key,oldKey,'new report evidence must remount the reader even at the same path');
  assert.equal(nodes(tree).find(n=>n.type==='button'&&text(n)==='Update memory').props.disabled,true);
  const child=readerHarness();t.after(child.dispose);let reads=0;
  global.window={cth:{officeReportRead:async(root,rel)=>{reads++;return {ok:true,content:'# Version B',version:'b'.repeat(64),canonicalRoot:root,rel};}}};
  await child.render(child.ReportDocument,doc.props);await new Promise(resolve=>setImmediate(resolve));const content=await child.render(child.ReportDocument,doc.props);
  assert.equal(content.props.source,'# Version B');assert.equal(reads,1);
  tree=await h.render(h.ReportsPanel,{library});const update=nodes(tree).find(n=>n.type==='button'&&text(n)==='Update memory · newer report');assert.ok(update);assert.equal(update.props.disabled,false);
  update.props.onClick();tree=await h.render(h.ReportsPanel,{library});assert.equal(nodes(tree).find(n=>n.type==='button'&&text(n)==='Send memory update').props.disabled,false);
});

test('delivery status clearly names running, paused and unknown without claiming an AI is working',()=>{
  const code=ts.transpileModule(fs.readFileSync('src/renderer/src/components/DeliveryStatus.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const mod={exports:{}};new Function('module','exports','require',code)(mod,mod.exports,id=>id.endsWith('.css')?{}:require(id));
  for(const [paused,state,label]of[[false,'running','Auto: running'],[true,'paused','Auto: paused'],[null,'unknown','Checking delivery…']]){
    const html=renderToStaticMarkup(React.createElement(mod.exports.DeliveryStatus,{paused}));
    assert.match(html,new RegExp(`data-delivery-state="${state}"`));assert.ok(html.includes(label));assert.doesNotMatch(html,/AI working/);
  }
});

test('report choices and memory actions send only after a click and clearly remain queued',async(t)=>{
  const h=readerHarness();t.after(h.dispose);const sent=[];
  h.state.agents=[{id:'god',isGod:true}];h.state.enqueueMessage=(id,prompt)=>sent.push({id,prompt});
  const library={root:'D:/Office',loading:false,error:'',warning:'',count:1,documents:[{rel:'product-briefs/missing-info.md',title:'Questions for owner'}],tasks:[],taskDocuments:{}};
  global.window={cth:{getConfig:async()=>({harnessHome:library.root}),officeReportRead:async(root,rel)=>({ok:true,content:'# Questions',canonicalRoot:root,rel,version:'a'.repeat(64)})}};
  let tree=await h.render(h.ReportsPanel,{library});assert.equal(sent.length,0);
  assert.equal(nodes(tree).find(n=>text(n)==='Save to memory').props.disabled,true);
  nodes(tree).find(n=>n.props?.onLoaded).props.onLoaded('a'.repeat(64));tree=await h.render(h.ReportsPanel,{library});
  await nodes(tree).find(n=>n.type==='button'&&text(n)==='Create answer choices').props.onClick();
  assert.equal(sent.length,1);assert.match(sent[0].prompt,/humanQA.options/);
  tree=await h.render(h.ReportsPanel,{library});assert.match(text(tree),/Request queued/);
  await nodes(tree).find(n=>n.type==='button'&&text(n)==='Create answer choices').props.onClick();assert.equal(sent.length,1);
  await nodes(tree).find(n=>n.type==='button'&&text(n)==='Save to memory').props.onClick();assert.equal(sent.length,2);
  tree=await h.render(h.ReportsPanel,{library});assert.match(text(tree),/not saved yet/);
  assert.match(sent[1].prompt,/unapproved prices/);
  assert.equal(nodes(tree).find(n=>n.type==='button'&&/^Saving to memory/.test(text(n))).props.disabled,true);
  const op=Object.values(h.flow.memory)[0];op.status='saved';op.savedAt=new Date().toISOString();
  tree=await h.render(h.ReportsPanel,{library});
  assert.equal(nodes(tree).find(n=>n.type==='button'&&text(n)==='Saved to memory').props.disabled,true);
  nodes(tree).find(n=>n.type==='button'&&text(n)==='Update memory').props.onClick();tree=await h.render(h.ReportsPanel,{library});
  nodes(tree).find(n=>n.type==='textarea').props.onChange({target:{value:'Additional detail: bookings confirmed by owner.'}});tree=await h.render(h.ReportsPanel,{library});
  await nodes(tree).find(n=>n.type==='button'&&text(n)==='Send memory update').props.onClick();
  assert.equal(sent.length,3);assert.match(sent[2].prompt,/Additional detail: bookings confirmed by owner/);assert.match(sent[2].prompt,/preserve|Preserve/);
  assert.notEqual(Object.values(h.flow.memory)[0].requestId,op.requestId);
});

test('reviewed reports can be archived and restored; Remove appears only in Archived and does not mutate outputs',async(t)=>{
  const h=readerHarness();t.after(h.dispose);
  const library={root:'D:/Office',loading:false,error:'',warning:'',count:1,documents:[{rel:'product-briefs/a.md',title:'Brief',modifiedAt:10}],tasks:[],taskDocuments:{}};
  let tree=await h.render(h.ReportsPanel,{library});
  const button=(label)=>nodes(tree).find(n=>n.type==='button'&&text(n).replace(/\s+/g,' ')===label);
  assert.equal(button('Remove from list'),undefined);button('Archive report').props.onClick();
  tree=await h.render(h.ReportsPanel,{library});assert.match(text(tree),/Active ·\s+0/);assert.equal(button('Archive report'),undefined);
  button('Archived · 1').props.onClick();tree=await h.render(h.ReportsPanel,{library});assert.ok(button('Remove from list'));
  button('Restore report').props.onClick();tree=await h.render(h.ReportsPanel,{library});
  button('Active · 1').props.onClick();tree=await h.render(h.ReportsPanel,{library});button('Archive report').props.onClick();
  tree=await h.render(h.ReportsPanel,{library});button('Archived · 1').props.onClick();tree=await h.render(h.ReportsPanel,{library});button('Remove from list').props.onClick();
  tree=await h.render(h.ReportsPanel,{library});assert.match(text(tree),/Archived ·\s+0/);assert.equal(library.documents.length,1);
  library.documents[0].modifiedAt=11;button('Active · 0').props.onClick();tree=await h.render(h.ReportsPanel,{library});assert.match(text(tree),/Active ·\s+1/);
});

test('changed or missing source and cross-office actions never enqueue a request',async(t)=>{
  const h=readerHarness();t.after(h.dispose);let sent=0;h.state.agents=[{id:'god',isGod:true}];h.state.enqueueMessage=()=>sent++;
  const library={root:'D:/Office',loading:false,error:'',warning:'',count:1,documents:[{rel:'product-briefs/a.md',title:'Brief'}],tasks:[],taskDocuments:{}};
  let current='D:/Office',version='b'.repeat(64),ok=true;
  global.window={cth:{getConfig:async()=>({harnessHome:current}),officeReportRead:async(root,rel)=>ok?{ok:true,content:'x',canonicalRoot:root,rel,version}:{ok:false,error:'ENOENT'}}};
  let tree=await h.render(h.ReportsPanel,{library});const ready=async()=>{nodes(tree).find(n=>n.props?.onLoaded).props.onLoaded('a'.repeat(64));tree=await h.render(h.ReportsPanel,{library});};
  await ready();await nodes(tree).find(n=>n.type==='button'&&text(n)==='Save to memory').props.onClick();tree=await h.render(h.ReportsPanel,{library});assert.match(text(tree),/report changed/);assert.equal(sent,0);
  version='a'.repeat(64);current='D:/Other';await ready();await nodes(tree).find(n=>n.type==='button'&&text(n)==='Save to memory').props.onClick();assert.equal(sent,0);
  current='D:/Office';ok=false;await ready();await nodes(tree).find(n=>n.type==='button'&&text(n)==='Save to memory').props.onClick();assert.equal(sent,0);
});

test('an unconfirmed memory request can be retried with its original additions without a duplicate immediate send',async(t)=>{
  const h=readerHarness();t.after(h.dispose);const sent=[];h.state.agents=[{id:'god',isGod:true}];h.state.enqueueMessage=(_id,prompt)=>sent.push(prompt);
  const library={root:'D:/Office',loading:false,error:'',warning:'',count:1,documents:[{rel:'product-briefs/a.md',title:'Brief'}],tasks:[],taskDocuments:{}};
  const key=load('src/renderer/src/components/reports/reportFlow.ts').memoryOperationKey(library.root,library.documents[0].rel);
  h.flow.memory[key]={root:library.root,rel:library.documents[0].rel,version:'a'.repeat(64),requestId:'12345678-1234-1234-1234-123456789abc',startedAt:new Date(Date.now()-600000).toISOString(),status:'pending',ownerNote:'Keep this addition on retry.'};
  global.window={cth:{getConfig:async()=>({harnessHome:library.root}),officeReportRead:async(root,rel)=>({ok:true,content:'# Brief',canonicalRoot:root,rel,version:'a'.repeat(64)})}};
  let tree=await h.render(h.ReportsPanel,{library});nodes(tree).find(n=>n.props?.onLoaded).props.onLoaded('a'.repeat(64));tree=await h.render(h.ReportsPanel,{library});
  const retry=nodes(tree).find(n=>n.type==='button'&&text(n)==='Retry memory request');assert.ok(retry);
  await retry.props.onClick();tree=await h.render(h.ReportsPanel,{library});assert.equal(sent.length,1);assert.match(sent[0],/Keep this addition on retry/);
  assert.equal(nodes(tree).some(n=>n.type==='button'&&text(n)==='Retry memory request'),false);
});

test('View report redirects a focused worker to the CEO report reader without leaving focus mode',()=>{
  const source=fs.readFileSync('src/renderer/src/store/store.ts','utf8');
  const ast=ts.createSourceFile('store.ts',source,ts.ScriptTarget.Latest,true);
  let action;function visit(node){if(ts.isPropertyAssignment(node)&&node.name.getText(ast)==='openOfficeReport')action=node.initializer.getText(ast);ts.forEachChild(node,visit);}visit(ast);
  assert.ok(action);
  const state={agents:[{id:'god',isGod:true},{id:'ian'}],selectedId:'ian',fullscreenAgentId:'ian',prefersFocusMode:true,taskDetailId:'LVO-2',officeReportRequest:null,ccTabRequest:null};
  state.select=id=>{state.selectedId=id;};state.refocusFullscreen=id=>{state.fullscreenAgentId=id;};
  const invoke=new Function('get','set',`return (${action});`)(()=>state,updater=>Object.assign(state,typeof updater==='function'?updater(state):updater));
  invoke('LVO-2');assert.equal(state.selectedId,'god');assert.equal(state.fullscreenAgentId,'god');assert.equal(state.prefersFocusMode,true);
  assert.equal(state.ccTabRequest.tab,'reports');assert.equal(state.officeReportRequest.taskId,'LVO-2');assert.equal(state.taskDetailId,null);
});
