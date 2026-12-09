import test from'node:test';import assert from'node:assert/strict';import{mkdtempSync,rmSync}from'node:fs';import{tmpdir}from'node:os';import{join}from'node:path';import{SalesStore}from'../src/store.mjs';import{SalesWorker}from'../src/worker.mjs';
const NOW=1800000000000,MIN=60000,policy={first:300000,followup:15000};
function setup(t){const dir=mkdtempSync(join(tmpdir(),'sales-lifecycle-')),path=join(dir,'sales.sqlite');let store=new SalesStore(path);t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});return {get store(){return store;},reopen(){store.close();store=new SalesStore(path);return store;}};}
function incoming(s,mid,at){s.ingest({mid,psid:'123',direction:'in',text:'Question',at},policy,at);}
function answer(s,at){const c=s.claim(at);assert.ok(c);s.saveDraft('123',c.version,'Approved reply','k','quotes',at);const a=s.beginSend('123',c.version,'k',at);s.finishSend(a.id,'receipt-'+at,at);}
test('answered chat waits without sending again, closes after thirty minutes and reopens as a new inquiry',t=>{
 const f=setup(t),s=f.store;incoming(s,'first',NOW);answer(s,NOW+5*MIN);assert.equal(s.claim(NOW+6*MIN),null);
 s.closeInactive(NOW+35*MIN-1);assert.equal(s.conversation('123').state,'replied');s.markSeen('123',[1]);s.setClientName('123','Client',NOW+34*MIN);
 s.closeInactive(NOW+35*MIN);assert.equal(s.conversation('123').state,'closed');const reopened=f.reopen();assert.equal(reopened.conversation('123').state,'closed');
 incoming(reopened,'new-question',NOW+36*MIN);assert.equal(reopened.conversation('123').state,'waiting');assert.equal(reopened.conversation('123').due_at,NOW+41*MIN);answer(reopened,NOW+41*MIN);incoming(reopened,'followup',NOW+42*MIN);assert.equal(reopened.conversation('123').due_at,NOW+42*MIN+15000);
});
test('human ownership, unanswered questions, attachments and uncertain sends never auto-close',t=>{
 const {store:s}=setup(t);incoming(s,'first',NOW);s.closeInactive(NOW+40*MIN);assert.equal(s.conversation('123').state,'waiting');answer(s,NOW+41*MIN);s.takeover('123',NOW+42*MIN);s.closeInactive(NOW+100*MIN);assert.equal(s.conversation('123').owner,'human');assert.equal(s.conversation('123').state,'human');
 s.resume('123',0,NOW+101*MIN);incoming(s,'next',NOW+102*MIN);const c=s.claim(NOW+107*MIN);s.saveDraft('123',c.version,'Another reply','k','quotes',NOW+107*MIN);const a=s.beginSend('123',c.version,'k',NOW+107*MIN);s.failSend(a.id,'Uncertain',NOW+107*MIN);s.closeInactive(NOW+200*MIN);assert.equal(s.conversation('123').state,'unknown');
});
test('server worker closes inactive answered chats even when automatic sending is paused',async t=>{
 const {store}=setup(t);incoming(store,'first',NOW);answer(store,NOW+5*MIN);const worker=new SalesWorker({store,config:{get:()=>({mode:'off'})},providers:{},now:()=>NOW+35*MIN});await worker.tick();assert.equal(store.conversation('123').state,'closed');
});

test('closed chats follow existing retention and pending attachment reviews remain open',t=>{
 const {store:s}=setup(t);incoming(s,'first',NOW);answer(s,NOW+5*MIN);s.closeInactive(NOW+35*MIN);assert.equal(s.claim(NOW+36*MIN),null);
 s.ingest({mid:'photo',psid:'456',direction:'in',text:'Photo',attachment:true,at:NOW},policy,NOW);s.closeInactive(NOW+40*MIN);assert.equal(s.conversation('456').state,'attention');assert.equal(s.conversation('456').review_required,1);
 s.prune(NOW+92*86400000);assert.equal(s.conversation('123'),null);assert.equal(s.conversation('456').state,'attention');
});
