import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const protocol = await import('../src/protocol.mjs').catch(() => ({}));
const storage = await import('../src/store.mjs').catch(() => ({}));
const NOW = 1_800_000_000_000;
const inbound = (mid='m1', at=NOW) => ({mid,psid:'123',at,text:'May wedding invitation po?',direction:'in'});
function fixture(t) {
  assert.equal(typeof storage.SalesStore,'function','durable SalesStore must exist');
  const dir=mkdtempSync(join(tmpdir(),'sales-test-'));
  const store=new storage.SalesStore(join(dir,'sales.sqlite'));
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  return {store,dir};
}

test('Meta raw signatures and verification challenge fail closed',()=>{
  assert.equal(typeof protocol.verifySignature,'function','signed Meta intake must exist');
  const raw=Buffer.from('{"message":"á"}'),secret='private-app-secret';
  const sig='sha256='+createHmac('sha256',secret).update(raw).digest('hex');
  assert.equal(protocol.verifySignature(raw,sig,secret),true);
  assert.equal(protocol.verifySignature(Buffer.from('{}'),sig,secret),false);
  assert.equal(protocol.verifySignature(raw,sig,''),false);
  assert.equal(protocol.verifySignature(raw,[sig],secret),false);
  assert.equal(protocol.challenge(new URL('https://sales.test/webhook?hub.mode=subscribe&hub.verify_token=exact&hub.challenge=123'),'exact'),'123');
  assert.equal(protocol.challenge(new URL('https://sales.test/webhook?hub.mode=subscribe&hub.verify_token=bad&hub.challenge=123'),'exact'),null);
});
test('bounded events accept only the configured Page, separate echoes and ignore malformed/system events',()=>{
  assert.equal(typeof protocol.parseEvents,'function','Page-scoped event parsing must exist');
  const event={sender:{id:'123'},recipient:{id:'999'},timestamp:NOW,message:{mid:'m1',text:'hello'}};
  const payload={object:'page',entry:[{id:'999',messaging:[event,{...event,message:{mid:'m2',is_echo:true,text:'human'},sender:{id:'999'},recipient:{id:'123'}},{sender:{id:'123'},recipient:{id:'999'},read:{watermark:NOW}}]},{id:'888',messaging:[event]}]};
  const events=protocol.parseEvents(payload,'999',NOW);
  assert.deepEqual(events.map(e=>[e.mid,e.direction,e.psid]),[['m1','in','123'],['m2','out','123']]);
  assert.deepEqual(protocol.parseEvents({...payload,object:'instagram'},'999',NOW),[]);
  assert.deepEqual(protocol.parseEvents({object:'page',entry:[{id:'999',messaging:[{...event,sender:{id:'not-a-psid'}}]}]},'999',NOW),[]);
  assert.throws(()=>protocol.parseEvents({object:'page',entry:Array(51).fill({})},'999',NOW),/batch/i);
});
test('durable incoming replay does not duplicate work and older messages cannot replace latest input',t=>{
  const {store}=fixture(t);
  assert.equal(store.ingest(inbound(),300000,NOW),true);
  assert.equal(store.ingest(inbound(),300000,NOW),false);
  store.ingest(inbound('old',NOW-5000),300000,NOW);
  const c=store.conversation('123');
  assert.equal(c.client_at,NOW);assert.equal(c.due_at,NOW+300000);assert.equal(c.state,'waiting');
  assert.equal(store.messages('123').length,2);
  assert.equal(store.claim(NOW+299999),null);
  assert.equal(store.claim(NOW+300000).psid,'123');
});
test('human takeover invalidates an in-flight generation and survives new incoming messages and restart',t=>{
  const {store,dir}=fixture(t);store.ingest(inbound(),0,NOW);
  const work=store.claim(NOW);store.takeover('123',NOW+1);
  assert.equal(store.saveDraft('123',work.version,'Approved reply','knowledge-v1','inquiries',NOW+2),false);
  store.ingest(inbound('new',NOW+3),0,NOW+3);
  assert.equal(store.claim(NOW+4),null);assert.equal(store.conversation('123').owner,'human');
  store.close();const reopened=new storage.SalesStore(join(dir,'sales.sqlite'));
  assert.equal(reopened.conversation('123').owner,'human');
  reopened.resume('123',0,NOW+5);assert.equal(reopened.claim(NOW+5).psid,'123');reopened.close();
});
test('a new message invalidates an older draft; version and knowledge revision bind every send',t=>{
  const {store}=fixture(t);store.ingest(inbound(),0,NOW);const w=store.claim(NOW);
  assert.equal(store.saveDraft('123',w.version,'Approved reply','k1','inquiries',NOW),true);
  let c=store.conversation('123');
  assert.equal(store.beginSend('123',c.version,'different',NOW),null);
  store.ingest(inbound('new',NOW+1),0,NOW+1);
  assert.equal(store.beginSend('123',c.version,'k1',NOW+1),null);
  const next=store.claim(NOW+1);store.saveDraft('123',next.version,'New approved reply','k2','quotes',NOW+1);
  c=store.conversation('123');const attempt=store.beginSend('123',c.version,'k2',NOW+2);
  assert.ok(attempt.id);assert.equal(store.beginSend('123',c.version,'k2',NOW+2),null);
});
test('a crash during a send is outcome unknown and can never auto-retry; exact receipts reconcile it',t=>{
  const {store,dir}=fixture(t);store.ingest(inbound(),0,NOW);const w=store.claim(NOW);
  store.saveDraft('123',w.version,'Approved','k1','inquiries',NOW);
  const attempt=store.beginSend('123',store.conversation('123').version,'k1',NOW);
  store.close();const again=new storage.SalesStore(join(dir,'sales.sqlite'));
  assert.equal(again.conversation('123').state,'unknown');assert.equal(again.claim(NOW+1),null);
  assert.equal(again.finishSend(attempt.id,'receipt-1',NOW+2),true);
  assert.equal(again.conversation('123').state,'replied');assert.equal(again.receipts('123')[0].mid,'receipt-1');
  assert.equal(again.finishSend(attempt.id,'receipt-1',NOW+2),false);again.close();
});
test('external echoes pause the thread while exact own attempt metadata records a receipt without creating work',t=>{
  const {store}=fixture(t);store.ingest(inbound(),0,NOW);const w=store.claim(NOW);
  store.saveDraft('123',w.version,'Approved','k1','inquiries',NOW);
  const a=store.beginSend('123',store.conversation('123').version,'k1',NOW);
  store.ingest({mid:'own',psid:'123',at:NOW+1,text:'Approved',direction:'out',attemptId:a.id},0,NOW+1);
  assert.equal(store.conversation('123').owner,'ai');assert.equal(store.conversation('123').state,'replied');
  store.ingest({mid:'human',psid:'123',at:NOW+2,text:'Ako na po',direction:'out'},0,NOW+2);
  assert.equal(store.conversation('123').owner,'human');assert.equal(store.claim(NOW+3),null);
});
test('an owner-written reply is version-bound and keeps human ownership after sending',t=>{
  const {store}=fixture(t);store.ingest(inbound(),0,NOW);store.takeover('123',NOW+1);
  const c=store.conversation('123');assert.equal(store.editDraft('123',c.version,'Owner-approved custom reply','k1',NOW+2),true);
  assert.equal(store.conversation('123').manual,1);assert.equal(store.conversation('123').owner,'human');
  const a=store.beginSend('123',store.conversation('123').version,'k1',NOW+3);assert.ok(a);
  store.finishSend(a.id,'owner-receipt',NOW+4);assert.equal(store.conversation('123').owner,'human');
});
