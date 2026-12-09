import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {SalesStore} from '../src/store.mjs';
const NOW=1800000000000;
function setup(t){const dir=mkdtempSync(join(tmpdir(),'sales-attention-'));const s=new SalesStore(join(dir,'db'));t.after(()=>{s.close();rmSync(dir,{recursive:true,force:true});});return s;}
function message(s,mid,direction,text,offset,attachment=false){s.ingest({mid,psid:'123',direction,text,attachment,at:NOW+offset},300000,NOW+offset);}

test('an outbound-only attachment echo is retained but does not become an inquiry or action notification',t=>{
 const s=setup(t),before=s.inboxSummary().noticeRevision.inquiries;
 message(s,'staff-image','out','[Attachment: owner review required]',0,true);
 assert.equal(s.queue({role:'inquiries'}).total,0);
 assert.equal(s.inboxSummary().totals.inquiries,0);assert.equal(s.inboxSummary().needsAnswer.inquiries,0);assert.equal(s.inboxSummary().noticeRevision.inquiries,before);
 assert.equal(s.conversation('123').owner,'human');assert.equal(s.queueMessages('123').messages.length,1);
 message(s,'client-question','in','How much po?',1000);
 assert.equal(s.queue({role:'inquiries'}).total,1);assert.equal(s.queueRow('123').unread,1);assert.equal(s.inboxSummary().needsAnswer.inquiries,1);assert.equal(s.conversation('123').owner,'human');
});
test('a staff-handled attachment followed only by Thank u has no new answer badge and keeps Sales paused',t=>{
 const s=setup(t);message(s,'question','in','Equipment inquiry',0);message(s,'photo','in','Photo',1000,true);message(s,'staff','out','We will check and message you.',2000);message(s,'thanks','in','Thank u',3000);
 const c=s.queueRow('123');assert.equal(c.pendingClientReply,false);assert.equal(s.inboxSummary().needsAnswer.inquiries,0);
 assert.equal(c.owner,'human');assert.equal(c.review_required,1);assert.equal(c.state,'human');assert.equal(c.unread,3);assert.equal(s.claim(NOW+400000),null);assert.throws(()=>s.resume('123',0,NOW+400000),/Review the attachment/);
});
test('thanks never hides an unanswered question, new attachment, or uncertain delivery',t=>{
 const s=setup(t);message(s,'first','in','Hello',0);message(s,'staff','out','How can we help?',1000);message(s,'question','in','May discount po?',2000);message(s,'thanks','in','Thanks po',3000);
 assert.equal(s.queueRow('123').pendingClientReply,true);assert.equal(s.inboxSummary().needsAnswer.inquiries,1);
 message(s,'staff2','out','Please send the reference.',4000);message(s,'image','in','Photo',5000,true);message(s,'thanks2','in','Salamat po!',6000);assert.equal(s.queueRow('123').pendingClientReply,true);
 s.run("UPDATE conversations SET state='unknown' WHERE psid='123'");message(s,'staff3','out','Seen',7000);s.run("UPDATE conversations SET state='unknown' WHERE psid='123'");assert.equal(s.inboxSummary().needsAnswer.inquiries,1);
});
test('a delayed old staff echo cannot consume a newer client question',t=>{
 const s=setup(t);message(s,'first','in','Hello',0);message(s,'question','in','May quote po?',3000);message(s,'old-staff','out','Hi!',1000);message(s,'thanks','in','Thank you',4000);
 assert.equal(s.queueRow('123').pendingClientReply,true);assert.equal(s.inboxSummary().needsAnswer.inquiries,1);
});

function manualAttempt(s){message(s,'question','in','How much po?',0);assert.equal(s.editDraft('123',s.conversation('123').version,'Here are the details.','approved',NOW+1000),true);return s.beginSend('123',s.conversation('123').version,'approved',NOW+2000);}
test('a confirmed owner reply needs no separate echo to clear its answer badge, and persists after restart',t=>{
 const s=setup(t),a=manualAttempt(s);s.finishSend(a.id,'receipt',NOW+3000);
 assert.equal(s.queueRow('123').pendingClientReply,false);assert.equal(s.inboxSummary().needsAnswer.inquiries,0);assert.equal(s.conversation('123').owner,'human');
 message(s,'thanks','in','Thank u',4000);assert.equal(s.queueRow('123').pendingClientReply,false);
 const path=s.get('PRAGMA database_list').file;s.close();const again=new SalesStore(path);t.after(()=>again.close());assert.equal(again.queueRow('123').pendingClientReply,false);assert.equal(again.conversation('123').owner,'human');again.close();
});
test('receipt evidence never consumes a new question or attachment racing the send',t=>{
 const s=setup(t),a=manualAttempt(s);message(s,'new-question','in','May discount po?',2500);s.finishSend(a.id,'receipt',NOW+3000);
 assert.equal(s.queueRow('123').pendingClientReply,true);assert.equal(s.inboxSummary().needsAnswer.inquiries,1);
 s.ingest({mid:'receipt',psid:'123',direction:'out',text:a.text,at:NOW+3000,attemptId:a.id},300000,NOW+3500);
 assert.equal(s.queueRow('123').pendingClientReply,true);assert.equal(s.inboxSummary().needsAnswer.inquiries,1);
 assert.equal(s.editDraft('123',s.conversation('123').version,'Please send a reference.','approved',NOW+4000),true);const b=s.beginSend('123',s.conversation('123').version,'approved',NOW+5000);
 message(s,'new-image','in','Photo',5500,true);s.finishSend(b.id,'receipt2',NOW+6000);assert.equal(s.queueRow('123').pendingClientReply,true);assert.equal(s.conversation('123').review_required,1);
});
test('unknown sends and legacy receipts without an answered boundary stay conservative',t=>{
 const s=setup(t),a=manualAttempt(s);s.failSend(a.id,'Timeout',NOW+3000);assert.equal(s.queueRow('123').pendingClientReply,true);assert.equal(s.inboxSummary().needsAnswer.inquiries,1);
 s.finishSend(a.id,'legacy-receipt',NOW+4000);s.run('UPDATE attempts SET answered_inbound_seq=0 WHERE id=?',a.id);
 assert.equal(s.queueRow('123').pendingClientReply,true);message(s,'new-question','in','Another question?',5000);assert.equal(s.queueRow('123').pendingClientReply,true);
});
