import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SalesStore } from '../src/store.mjs';
import { SalesConfig } from '../src/config.mjs';
const NOW=1_800_000_000_000;
function fixture(t){const dir=mkdtempSync(join(tmpdir(),'sales-recovery-'));const store=new SalesStore(join(dir,'sales.sqlite'));t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});store.ingest({mid:'m1',psid:'123',at:NOW,text:'Inquiry',direction:'in'},0,NOW);return {dir,store};}
function sending(store){const c=store.claim(NOW);store.saveDraft('123',c.version,'Approved','k1','inquiries',NOW);return store.beginSend('123',c.version,'k1',NOW);}
test('resuming Sales after an owner draft restores automatic draft eligibility',t=>{
  const {store}=fixture(t);store.editDraft('123',1,'Owner text','k1',NOW);
  store.resume('123',0,NOW+1);const c=store.claim(NOW+1);store.saveDraft('123',c.version,'Approved','k1','inquiries',NOW+1);
  assert.equal(store.conversation('123').manual,0);
});
test('a receipt and conversation state commit atomically even if the conversation write fails',t=>{
  const {store}=fixture(t),a=sending(store);
  store.db.exec("CREATE TRIGGER fail_conversation BEFORE UPDATE ON conversations BEGIN SELECT RAISE(ABORT,'test failure'); END;");
  assert.throws(()=>store.finishSend(a.id,'receipt',NOW+1),/test failure/);
  assert.equal(store.attempt(a.id).status,'sending');
});
test('a failed send and its uncertain conversation state commit atomically',t=>{
  const {store}=fixture(t),a=sending(store);
  store.db.exec("CREATE TRIGGER fail_conversation BEFORE UPDATE ON conversations BEGIN SELECT RAISE(ABORT,'test failure'); END;");
  assert.throws(()=>store.failSend(a.id,'Timeout',NOW+1),/test failure/);
  assert.equal(store.attempt(a.id).status,'sending');
});
test('failed configuration persistence cannot activate unsaved in-memory settings',t=>{
  const {dir}=fixture(t),config=new SalesConfig(join(dir,'config.json')),before=config.get();
  config.persist=()=>{throw new Error('Disk unavailable');};
  assert.throws(()=>config.update({pageId:'999'}),/Disk unavailable/);
  assert.deepEqual(config.get(),before);
  assert.throws(()=>config.setMode('off'),/Disk unavailable/);
  assert.deepEqual(config.get(),before);
});
