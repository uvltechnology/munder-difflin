import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {SalesStore} from '../src/store.mjs';
import {createSalesApp} from '../src/server.mjs';
import {createProviders} from '../src/providers.mjs';
import {DatabaseSync} from 'node:sqlite';
const NOW=1_800_000_000_000,DAY=86400000;
const event=(mid,at=NOW,extra={})=>({mid,psid:'123',at,text:'Inquiry',direction:'in',...extra});
function fixture(t){const dir=mkdtempSync(join(tmpdir(),'sales-review-'));const store=new SalesStore(join(dir,'sales.sqlite'));t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});return {store,dir};}
function attempt(store){store.ingest(event('in'),0,NOW);const c=store.claim(NOW);store.saveDraft('123',c.version,'Private client details','k1','inquiries',NOW);return store.beginSend('123',c.version,'k1',NOW);}
test('first-contact external echoes preserve human ownership through reordered inbound and follow-up',t=>{
  const {store,dir}=fixture(t);assert.equal(store.ingest(event('team',NOW+1000,{direction:'out'}),0,NOW+1000),true);
  assert.equal(store.conversation('123').client_at,0);
  store.ingest(event('original'),0,NOW+2000);store.ingest(event('followup',NOW+5000),0,NOW+5000);
  assert.equal(store.conversation('123').owner,'human');assert.equal(store.claim(NOW+60000),null);
  store.close();const again=new SalesStore(join(dir,'sales.sqlite'));assert.equal(again.conversation('123').owner,'human');again.resume('123',0,NOW+60000);assert.ok(again.claim(NOW+60000));again.close();
});
test('retention clears owner drafts and all attempt plaintext without releasing ownership or unknown sends',t=>{
  const {store}=fixture(t),a=attempt(store);store.failSend(a.id,'Timeout',NOW);
  store.takeover('123',NOW+29*DAY);store.prune(NOW+31*DAY);
  assert.equal(store.attempt(a.id).text,'');assert.equal(store.conversation('123').draft,'');
  assert.match(store.attempt(a.id).text_hash,/^[a-f0-9]{64}$/);assert.equal(store.conversation('123').owner,'human');assert.equal(store.unresolvedAttempt('123').status,'unknown');
  assert.throws(()=>store.resume('123',0,NOW+31*DAY),/reconcile/i);
  store.ingest(event('own',NOW+1000,{direction:'out',text:'Private client details',attemptId:a.id}),0,NOW+31*DAY);
  assert.equal(store.attempt(a.id).status,'sent');assert.equal(store.attempt(a.id).text,'');
});
test('draft expiry follows creation, not later takeover or follow-up activity',t=>{
  const {store}=fixture(t);store.ingest(event('in'),0,NOW);store.editDraft('123',1,'Private client details','k1',NOW);
  store.run('UPDATE conversations SET updated_at=? WHERE psid=?',NOW+29*DAY,'123');store.prune(NOW+31*DAY);
  assert.equal(store.conversation('123').draft,'');assert.equal(store.conversation('123').owner,'human');
});
test('successful receipts clear completed draft content and expired empty attempts cannot text-reconcile',async t=>{
  const {store}=fixture(t),a=attempt(store);store.finishSend(a.id,'receipt',NOW+1);
  assert.equal(store.conversation('123').draft,'');store.prune(NOW+31*DAY);assert.equal(store.attempt(a.id).text,'');
  let reads=0;const p=createProviders(async()=>{reads++;return new Response('{}');});assert.equal(await p.reconcile({},store.attempt(a.id)),null);assert.equal(reads,0);
});
test('attachment review survives configuration, plain follow-up and earlier receipt completion',t=>{
  const {store}=fixture(t),a=attempt(store);store.ingest(event('attachment',NOW+1,{attachment:true}),0,NOW+1);store.finishSend(a.id,'receipt',NOW+2);
  store.invalidate(NOW+3);store.ingest(event('plain',NOW+4),0,NOW+4);
  assert.equal(store.conversation('123').review_required,1);assert.equal(store.conversation('123').state,'attention');assert.equal(store.claim(NOW+10),null);
  assert.throws(()=>store.resume('123',0,NOW+10),/review/i);store.resume('123',0,NOW+10,true);assert.equal(store.conversation('123').review_required,0);assert.ok(store.claim(NOW+10));
});
test('unknown send remains recoverable after human takeover, incoming and external output',t=>{
  const {store}=fixture(t),a=attempt(store);store.failSend(a.id,'Timeout',NOW);store.takeover('123',NOW+1);
  store.ingest(event('followup',NOW+2),0,NOW+2);assert.equal(store.conversation('123').state,'unknown');
  store.ingest(event('team',NOW+3,{direction:'out'}),0,NOW+3);assert.equal(store.conversation('123').state,'unknown');assert.equal(store.unresolvedAttempt('123').id,a.id);
});
test('manual preflight permits known Page replies and rejects new output without widening automatic preflight',async t=>{
  const {store}=fixture(t);store.ingest(event('in'),0,NOW);store.ingest(event('team',NOW+1,{direction:'out'}),0,NOW+1);store.editDraft('123',store.conversation('123').version,'Correction','k1',NOW+2);
  let page={id:'team',from:{id:'999'},message:'Known',created_time:new Date(NOW+1).toISOString()};
  const p=createProviders(async()=>new Response(JSON.stringify({data:[{participants:{data:[{id:'999'},{id:'123'}]},messages:{data:[page,{id:'in',from:{id:'123'},created_time:new Date(NOW).toISOString()}]}}]})));
  const cfg={pageId:'999',pageToken:'test',graphVersion:'v26.0'},c=store.conversation('123'),incoming=event('in');
  assert.equal((await p.preflight(cfg,c,incoming)).ok,true);assert.equal((await p.preflight(cfg,{...c,manual:0},incoming)).ok,false);
  page={...page,id:'new-output'};assert.equal((await p.preflight(cfg,c,incoming)).ok,false);
});
test('bounded cursor paging discovers every thread exactly once including timestamp ties',t=>{
  const {store}=fixture(t);for(let i=1;i<=205;i++)store.ingest({...event('m'+i,NOW+(i%3)),psid:String(i)},0,NOW+(i%3));
  let cursor,seen=[];do{const page=store.listPage({cursor,limit:100});assert.ok(page.conversations.length<=100);assert.equal(page.total,205);seen.push(...page.conversations.map(c=>c.psid));cursor=page.nextCursor;}while(cursor);
  assert.equal(seen.length,205);assert.equal(new Set(seen).size,205);assert.throws(()=>store.listPage({cursor:'invalid'}),/cursor/i);
});
async function httpFixture(t){const dir=mkdtempSync(join(tmpdir(),'sales-review-http-')),token='test-private-admin-token-with-64-characters-aaaaaaaaaaaaaaaaaaaaaa';const app=createSalesApp({dataDir:dir,adminToken:token,origin:'http://127.0.0.1:3120',timers:false});const base=await app.listen(0);t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true});});const post=(path,data,auth=true)=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json',origin:'http://127.0.0.1:3120',...(auth?{authorization:'Bearer '+token}:{})},body:JSON.stringify(data)});return {app,base,token,post,dir};}
test('bound Page clearing/replacement is rejected before memory/disk changes and old identity remains restartable',async t=>{
  const {app,post,dir}=await httpFixture(t);assert.equal((await post('/api/config',{expectedRevision:1,patch:{pageId:'999'}})).status,200);
  const before=readFileSync(join(dir,'config.json'),'utf8'),rev=app.config.get().revision;
  for(const pageId of ['', '888'])assert.equal((await post('/api/config',{expectedRevision:rev,patch:{pageId}})).status,409);
  assert.equal(app.config.get().pageId,'999');assert.equal(readFileSync(join(dir,'config.json'),'utf8'),before);assert.equal(app.store.boundPage(),'999');
});
test('anonymous failures cannot lock out a correct high-entropy owner token',async t=>{
  const {post,token}=await httpFixture(t);for(let i=0;i<21;i++)await post('/api/login',{token:'wrong'},false);
  assert.equal((await post('/api/login',{token:'wrong'},false)).status,429);
  assert.equal((await post('/api/login',{token},false)).status,200);
});
test('an interrupted legacy migration rolls back schema and retries all privacy and review backfills',t=>{
  const {store,dir}=fixture(t),a=attempt(store);store.failSend(a.id,'Timeout',NOW);
  store.ingest({...event('attachment',NOW,{attachment:true}),psid:'456'},0,NOW);
  // The simulated legacy database predates both these columns and the role notice triggers.
  store.db.exec('DROP TRIGGER sales_notice_update; DROP TRIGGER sales_notice_insert;');
  for(const column of ['draft_baseline','review_required','draft_expires_at'])store.db.exec('ALTER TABLE conversations DROP COLUMN '+column);
  for(const column of ['text_hash','text_expires_at'])store.db.exec('ALTER TABLE attempts DROP COLUMN '+column);
  store.db.exec("CREATE TRIGGER fail_migration BEFORE UPDATE ON conversations WHEN NEW.draft='' AND OLD.draft<>'' BEGIN SELECT RAISE(ABORT,'interrupted migration'); END;");store.close();
  assert.throws(()=>new SalesStore(join(dir,'sales.sqlite')),/interrupted migration/);
  const db=new DatabaseSync(join(dir,'sales.sqlite'));const columns=db.prepare('PRAGMA table_info(conversations)').all();
  assert.equal(columns.some(c=>c.name==='draft_expires_at'),false,'DDL must roll back with failed privacy backfill');
  db.exec('DROP TRIGGER fail_migration');db.close();
  const retried=new SalesStore(join(dir,'sales.sqlite'));
  assert.equal(retried.conversation('123').draft,'');assert.equal(retried.attempt(a.id).text,'');
  assert.equal(retried.unresolvedAttempt('123').status,'unknown');assert.equal(retried.conversation('456').review_required,1);assert.equal(retried.claim(NOW+DAY),null);retried.close();
});
