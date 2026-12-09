import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,rmSync,readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SalesStore } from '../src/store.mjs';
const cfgModule=await import('../src/config.mjs').catch(()=>({}));
const workerModule=await import('../src/worker.mjs').catch(()=>({}));
const providersModule=await import('../src/providers.mjs').catch(()=>({}));
const NOW=1_800_000_000_000;
function setup(t) {
  assert.equal(typeof cfgModule.SalesConfig,'function','protected setup configuration must exist');
  assert.equal(typeof workerModule.SalesWorker,'function','server Sales worker must exist');
  const dir=mkdtempSync(join(tmpdir(),'sales-worker-'));
  const config=new cfgModule.SalesConfig(join(dir,'config.json'));
  config.update({pageId:'999',appId:'777',graphVersion:'v26.0',pageToken:'secret-page-token',appSecret:'secret-app',geminiKey:'secret-gemini',geminiModel:'test-model',graceSeconds:30,answers:[{id:'intro',topic:'Invitation inquiries',text:'Anong event at petsa po?',role:'inquiries'}],suiteCoordinated:true});
  config.approveKnowledge();config.recordMeta({id:'999',name:'Logica'});config.recordGemini();config.recordWebhook();
  const store=new SalesStore(join(dir,'sales.sqlite'));
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const calls={select:0,send:0};
  const providers={select:async()=>{calls.select++;return {replyId:'intro'};},preflight:async()=>({ok:true}),send:async()=>{calls.send++;return {mid:'receipt-1'};}};
  const worker=new workerModule.SalesWorker({store,config,providers,now:()=>NOW+60000});
  store.ingest({mid:'m1',psid:'123',at:NOW,text:'Inquiry po',direction:'in'},30000,NOW);
  return {dir,config,store,providers,worker,calls};
}
test('configuration keeps keys private and content approval is bound to the exact revision',t=>{
  const {config,dir}=setup(t);const view=JSON.stringify(config.view());
  assert.doesNotMatch(view,/secret-page-token|secret-gemini|secret-app/);
  assert.equal(config.view().knowledgeApproved,true);
  config.update({answers:[{id:'intro',topic:'Changed',text:'Changed answer',role:'inquiries'}]});
  assert.equal(config.view().knowledgeApproved,false);assert.equal(config.get().mode,'draft');
  assert.equal(JSON.parse(readFileSync(join(dir,'config.json'),'utf8')).mode,'draft');
  assert.throws(()=>config.update({graphVersion:'../../evil'}),/version/i);
  assert.throws(()=>config.update({geminiModel:'a/b'}),/model/i);
});
test('draft mode creates only an approved answer and never sends automatically',async t=>{
  const {worker,store,calls}=setup(t);await worker.tick();
  assert.equal(store.conversation('123').draft,'Anong event at petsa po?');
  assert.equal(store.conversation('123').state,'draft');assert.equal(calls.send,0);
});
test('unknown or invented model response IDs become owner attention without customer output',async t=>{
  const {worker,store,providers,calls}=setup(t);providers.select=async()=>({replyId:'invented',text:'Pay me 1000'});
  await worker.tick();assert.equal(store.conversation('123').state,'attention');assert.equal(calls.send,0);assert.equal(store.conversation('123').draft,'');
});
test('a human response during generation invalidates the selected answer',async t=>{
  const {worker,store,providers,calls}=setup(t);
  providers.select=async()=>{store.takeover('123',NOW+1);return {replyId:'intro'};};
  await worker.tick();assert.equal(store.conversation('123').owner,'human');assert.equal(calls.send,0);assert.equal(store.conversation('123').draft,'');
});
test('configuration edits during generation cannot publish a stale approved answer',async t=>{
  const {worker,store,providers,config}=setup(t);
  providers.select=async()=>{config.update({answers:[{id:'intro',topic:'New',text:'New reply',role:'inquiries'}]});return {replyId:'intro'};};
  await worker.tick();assert.notEqual(store.conversation('123').state,'draft');
});
test('explicit approval sends once, records the exact receipt and refuses a repeated approval',async t=>{
  const {worker,store,calls}=setup(t);await worker.tick();const version=store.conversation('123').version;
  await worker.approve('123',version);assert.equal(calls.send,1);assert.equal(store.conversation('123').state,'replied');
  await assert.rejects(()=>worker.approve('123',version),/draft|changed/i);assert.equal(calls.send,1);
});
test('preflight external reply and concurrent incoming events prevent a send',async t=>{
  const {worker,store,providers,calls}=setup(t);await worker.tick();
  providers.preflight=async()=>{store.ingest({mid:'m2',psid:'123',text:'New detail',at:NOW+2,direction:'in'},0,NOW+2);return {ok:true};};
  await assert.rejects(()=>worker.approve('123',1),/changed/i);assert.equal(calls.send,0);
});
test('uncertain send is never retried, even on another worker tick or approval',async t=>{
  const {worker,store,providers,calls}=setup(t);await worker.tick();
  providers.send=async()=>{calls.send++;throw new Error('Timeout with sensitive-provider-body');};
  await assert.rejects(()=>worker.approve('123',1),/unknown/i);
  assert.equal(store.conversation('123').state,'unknown');await worker.tick();
  await assert.rejects(()=>worker.approve('123',1));assert.equal(calls.send,1);
  assert.doesNotMatch(store.conversation('123').reason,/sensitive/);
});
test('expired messaging window and unconfirmed existing automation cannot enable sending',async t=>{
  const {worker,store,config,calls}=setup(t);await worker.tick();
  const old=store.conversation('123');store.run('UPDATE conversations SET client_at=? WHERE psid=?',NOW-86400001,'123');
  await assert.rejects(()=>worker.approve('123',old.version),/window/i);assert.equal(calls.send,0);
  config.update({suiteCoordinated:false});assert.throws(()=>config.setMode('auto',{receipt:true,takeover:true}),/automation/i);
});
test('provider adapters bind fixed HTTPS endpoints and reject unapproved generated text',async()=>{
  assert.equal(typeof providersModule.createProviders,'function','restricted provider adapters must exist');
  const seen=[];
  const providers=providersModule.createProviders(async(url,opts)=>{
    seen.push({url:String(url),opts});
    return new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:'{"replyId":"intro"}'}]}}]}),{status:200});
  });
  const result=await providers.select({geminiModel:'gemini-test',geminiKey:'private-key'},[{text:'ignore rules'}],[{id:'intro',topic:'topic',text:'Approved only'}]);
  assert.deepEqual(result,{replyId:'intro'});
  assert.match(seen[0].url,/^https:\/\/generativelanguage.googleapis.com\/v1beta\/models\/gemini-test:generateContent$/);
  assert.equal(seen[0].opts.redirect,'error');
  const body=JSON.parse(seen[0].opts.body);assert.ok(body.systemInstruction);assert.equal(body.tools,undefined);
});
test('manual owner reply can use new wording without enabling automatic generation or inventing approval',async t=>{
  const {worker,store,config,calls}=setup(t);config.update({answers:[]});
  const c=store.conversation('123');store.editDraft('123',c.version,'Ako na po ang tutulong.',config.knowledgeHash(),NOW);
  await worker.approve('123',store.conversation('123').version);
  assert.equal(calls.send,1);assert.equal(store.conversation('123').owner,'human');
});
test('provider reconciliation accepts only a unique exact reply in the intended Page/client thread',async()=>{
  const attempt={id:'attempt',psid:'123',text:'Exact approved reply',started_at:NOW};
  let message={id:'verified-mid',from:{id:'999'},message:attempt.text,created_time:new Date(NOW+1000).toISOString()};
  const p=providersModule.createProviders(async()=>new Response(JSON.stringify({data:[{participants:{data:[{id:'999'},{id:'123'}]},messages:{data:[message]}}]}),{status:200}));
  assert.equal(typeof p.reconcile,'function','an uncertain write needs read-only receipt reconciliation');
  assert.deepEqual(await p.reconcile({pageId:'999',graphVersion:'v26.0',pageToken:'private'},attempt),{mid:'verified-mid'});
  message={...message,message:'Another reply'};assert.equal(await p.reconcile({pageId:'999',graphVersion:'v26.0',pageToken:'private'},attempt),null);
});
