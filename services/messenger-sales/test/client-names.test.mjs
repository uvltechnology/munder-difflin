import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {SalesStore} from '../src/store.mjs';
import {createProviders} from '../src/providers.mjs';
import {createSalesApp} from '../src/server.mjs';
const NOW=1_800_000_000_000,DAY=86400000;
function setup(t){const dir=mkdtempSync(join(tmpdir(),'sales-names-'));const store=new SalesStore(join(dir,'sales.sqlite'));store.ingest({mid:'m1',psid:'123',direction:'in',text:'Hello',at:NOW},300000,NOW);t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});return {store,dir};}
test('verified names survive restart and role/read changes without altering workflow',t=>{
  const {store,dir}=setup(t),before=store.queueRow('123');
  assert.equal(typeof store.setClientName,'function');
  store.setClientName('123','  Ana   Reyes\n',NOW);
  assert.equal(store.queueRow('123').clientName,'Ana Reyes');
  assert.equal(store.queueRow('123').unread,before.unread);assert.equal(store.conversation('123').version,before.version);
  assert.equal(store.conversation('123').due_at,before.due_at);
  store.run("UPDATE conversations SET role='quotes' WHERE psid='123'");store.markSeen('123',1);
  store.close();const again=new SalesStore(join(dir,'sales.sqlite'));assert.equal(again.queue({role:'quotes'}).conversations[0].clientName,'Ana Reyes');
  again.prune(NOW+31*DAY);assert.equal(again.queueRow('123').clientName,'');again.close();
});
test('provider resolves only the requested client in a verified Page conversation',async()=>{
  let response={data:[{participants:{data:[{id:'999',name:'Page'},{id:'456',name:'Wrong client'}]}},{participants:{data:[{id:'999',name:'Page'},{id:'123',name:'Ana Reyes'}]}}]};
  const calls=[],p=createProviders(async(url,options)=>{calls.push({url:String(url),options});return Response.json(response);});
  assert.equal(typeof p.clientName,'function');
  const cfg={pageId:'999',pageToken:'private',graphVersion:'v27.0'};
  assert.equal(await p.clientName(cfg,'123'),'Ana Reyes');assert.match(calls[0].url,/user_id=123/);assert.equal(calls[0].options.method,undefined);
  assert.equal(new URL(calls[0].url).searchParams.get('fields'),'participants{id,name}');
  response={data:[{participants:{data:[{id:'888',name:'Other Page'},{id:'123',name:'Ana Reyes'}]}}]};assert.equal(await p.clientName(cfg,'123'),'');
});
test('background name resolution is bounded, deduplicated and fails without blocking intake',async t=>{
  const {store}=setup(t);const {ClientNames}=await import('../src/clientNames.mjs');let resolve,calls=0,clock=NOW;
  const config={get:()=>({revision:1,pageId:'999',pageToken:'private'})};
  const names=new ClientNames({store,config,now:()=>clock,providers:{clientName:()=>{calls++;return new Promise(r=>{resolve=r;});}}});
  names.refresh([store.queueRow('123')]);names.refresh([store.queueRow('123')]);await Promise.resolve();assert.equal(calls,1);
  store.ingest({mid:'m2',psid:'123',direction:'in',text:'Follow up',at:NOW+1},300000,NOW+1);assert.equal(store.queueRow('123').unread,2);
  resolve('Ana Reyes');await names.close();assert.equal(store.queueRow('123').clientName,''); // shutdown discards a late lookup
  const failing=new ClientNames({store,config,now:()=>clock,providers:{clientName:async()=>{calls++;throw Error('offline');}}});
  failing.refresh([store.queueRow('123')]);await new Promise(setImmediate);failing.refresh([store.queueRow('123')]);await new Promise(setImmediate);assert.equal(calls,2);
  clock+=16*60000;failing.refresh([store.queueRow('123')]);await new Promise(setImmediate);assert.equal(calls,3);await failing.close();
});
test('successful names are cached and credential changes discard pending lookups',async t=>{
  const {store}=setup(t);const {ClientNames}=await import('../src/clientNames.mjs');let finish,calls=0,revision=1;
  const config={get:()=>({revision,pageId:'999',pageToken:'private'})};const names=new ClientNames({store,config,now:()=>NOW,providers:{clientName:async()=>{calls++;return 'Ana Reyes';}}});
  names.refresh([store.queueRow('123')]);await new Promise(setImmediate);assert.equal(store.queueRow('123').clientName,'Ana Reyes');names.refresh([store.queueRow('123')]);await new Promise(setImmediate);assert.equal(calls,1);await names.close();
  store.setClientName('123','',0);const pending=new ClientNames({store,config,now:()=>NOW,providers:{clientName:()=>new Promise(r=>{finish=r;})}});pending.refresh([store.queueRow('123')]);await Promise.resolve();revision++;finish('Wrong revision');await new Promise(setImmediate);assert.equal(store.queueRow('123').clientName,'');await pending.close();
});
test('an authorized queue enriches names in the background without a read acknowledgement or send',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'sales-name-http-')),token='private-test-token-at-least-32-characters';let calls=0;
 const app=createSalesApp({dataDir:dir,adminToken:token,origin:'http://127.0.0.1:43120',timers:false,now:()=>NOW,providers:{clientName:async()=>{calls++;return 'Ana Reyes';}}});const base=await app.listen(0);t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true});});
 app.config.update({pageId:'999',pageToken:'private'});app.store.ingest({mid:'m1',psid:'123',direction:'in',text:'Hi',at:NOW},300000,NOW);
 const get=path=>fetch(base+path,{headers:{authorization:'Bearer '+token}}).then(r=>r.json());
 await get('/api/conversations');await new Promise(setImmediate);
 const page=await get('/api/conversations');assert.equal(page.conversations[0].clientName,'Ana Reyes');assert.equal(page.conversations[0].unread,1);assert.equal(calls,1);
 const d=await get('/api/conversations/123');assert.equal(d.conversation.clientName,'Ana Reyes');assert.equal(d.messages[0].seen,0);assert.equal(app.store.receipts('123').length,0);
});
