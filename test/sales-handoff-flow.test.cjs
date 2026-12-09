const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),React=require('react'),load=require('./load-ts.cjs');
const {renderToStaticMarkup}=require('react-dom/server');
const model=load('src/shared/salesInbox.ts'),navigation=load('src/renderer/src/components/sales/salesNavigation.ts');
const row={psid:'123',clientName:'Client Name',role:'inquiries',owner:'ai',state:'waiting',version:1,client_at:1000,updated_at:1000,due_at:301000,review_required:0,reason:'',lastMessage:'Pricing?',lastMessageAt:1000,lastInboundSeq:1,seenInboundSeq:0,unread:1};
function harness(api,strict=false){
  let index=0,dirty=true,tree,role='inquiries';const slots=[],effects=[],timers=new Map();let timer=0;
  const fakeReact={...React,useState(initial){const i=index++;if(!(i in slots))slots[i]=initial;return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v;dirty=true;}];},useRef(initial){const i=index++;return slots[i]??(slots[i]={current:initial});},useEffect(fn,deps){const i=index++,old=slots[i];if(!old||deps.some((v,j)=>!Object.is(v,old.deps[j]))){old?.cleanup?.();slots[i]={deps,fn};effects.push(()=>{slots[i].cleanup=fn();});}}};
  const inbox={connected:true,status:{roles:['inquiries','quotes'],unread:{inquiries:1,quotes:1},mode:'auto',ready:true,serverNow:1000}};
  const office={agents:[{id:'feldt',name:'Feldt'}],fullscreenAgentId:null,select(){},refocusFullscreen(){},setSidebarTab(){}};
  const req=id=>id==='react'?fakeReact:id==='react/jsx-runtime'?require(id):id==='@shared/salesInbox'?model:id.endsWith('useSalesInbox')?{useSalesInbox:()=>inbox,refreshSalesInbox:async()=>{}}:id==='../../store/store'?{useStore:{getState:()=>office}}:id==='./salesNavigation'?navigation:{};
  const code=ts.transpileModule(fs.readFileSync('src/renderer/src/components/sales/SalesConversations.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,m={exports:{}};
  const doc={hidden:false,hasFocus:()=>false,addEventListener(){},removeEventListener(){}},win={cth:api,addEventListener(){},removeEventListener(){}};
  new Function('module','exports','require','setInterval','clearInterval','document','window','requestAnimationFrame','cancelAnimationFrame',code)(m,m.exports,req,(fn,ms)=>{timers.set(++timer,{fn,ms});return timer;},id=>timers.delete(id),doc,win,()=>1,()=>{});
  const nodes=(node,out=[])=>{if(node&&typeof node==='object'){out.push(node);React.Children.forEach(node.props?.children,child=>nodes(child,out));}return out;};
  let replayed=false;
  return {async flush(nextRole=role){if(nextRole!==role)dirty=true;role=nextRole;for(let i=0;i<12;i++){if(dirty){dirty=false;index=0;tree=m.exports.SalesConversations({role});for(const run of effects.splice(0))run();if(strict&&!replayed){replayed=true;for(const s of slots)s?.cleanup?.();for(const s of slots)if(s?.fn)s.cleanup=s.fn();}}await new Promise(r=>setImmediate(r));if(!dirty&&!effects.length)break;}},html:()=>renderToStaticMarkup(tree),click(match){const node=nodes(tree).find(n=>n.type==='button'&&match(n));assert.ok(node,'button exists');node.props.onClick();},poll(){for(const t of timers.values())if(t.ms===10000)t.fn();},close(){for(const s of slots)s?.cleanup?.();}};
}
test('actual component clears a moved selection, stops polling it and opens the same client under Feldt',async()=>{
  let moved=false,seen=0;const requests=[];
  const h=harness({salesQueue:async role=>({conversations:role==='inquiries'&&moved?[]:[{...row,role}],total:role==='inquiries'&&moved?0:1,nextCursor:null}),salesDetail:async(role,id)=>{requests.push([role,id]);return role==='inquiries'&&moved?{movedToRole:'quotes'}:{conversation:{...row,role},messages:[],draft:'',receipts:[],nextMessageCursor:null};},salesSeen:async()=>{seen++;}});
  try{
    await h.flush();h.click(n=>n.props.className?.includes('sales-thread'));await h.flush();assert.match(h.html(),/<h3>Client Name/);
    moved=true;h.poll();await h.flush();assert.match(h.html(),/now assigned to Feldt/);assert.doesNotMatch(h.html(),/Error invoking|role="alert"/);
    const count=requests.length;h.poll();await h.flush();assert.equal(requests.length,count,'old inbox no longer polls moved client');
    h.click(n=>React.Children.toArray(n.props.children).join('').includes('Open Feldt'));await h.flush('quotes');assert.deepEqual(requests.at(-1),['quotes','123']);assert.match(h.html(),/Assigned: Feldt/);assert.equal(seen,0);
  }finally{h.close();}
});

test('StrictMode effect replay preserves the requested handoff client while invalidating stale requests',async()=>{
  navigation.openSalesRole({agents:[{id:'feldt',name:'Feldt'}],fullscreenAgentId:null,select(){},refocusFullscreen(){},setSidebarTab(){}},'quotes','123');
  const requests=[],h=harness({salesQueue:async()=>({conversations:[{...row,role:'quotes'}],total:1,nextCursor:null}),salesDetail:async(role,id)=>{requests.push([role,id]);return {conversation:{...row,role},messages:[],draft:'',receipts:[],nextMessageCursor:null};}},true);
  try{await h.flush('quotes');assert.match(h.html(),/<h3>Client Name/);assert.ok(requests.length>=2);}finally{h.close();}
});
