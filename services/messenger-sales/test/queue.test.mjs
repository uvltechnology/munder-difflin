import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SalesStore } from '../src/store.mjs';

const incoming=(mid,at=1000,psid='123')=>({mid,psid,direction:'in',text:mid,at});
function setup(t){const dir=mkdtempSync(join(tmpdir(),'sales-queue-'));let s=new SalesStore(join(dir,'db'));t.after(()=>{s.close();rmSync(dir,{recursive:true,force:true});});return {get s(){return s;},restart(){s.close();s=new SalesStore(join(dir,'db'));}};}
test('only displayed incoming messages are marked read, including late deliveries and restart',t=>{
  const f=setup(t),s=f.s;s.ingest(incoming('first'),300000,1000);
  const first=s.queue({role:'inquiries'}).conversations[0];assert.equal(first.unread,1);
  s.ingest(incoming('late',900),300000,1100);
  s.markSeen('123',first.lastInboundSeq);assert.equal(s.queue({}).conversations[0].unread,1);
  const latest=s.queue({}).conversations[0];assert.equal(latest.lastMessage,'late');
  assert.throws(()=>s.markSeen('123',latest.lastInboundSeq+100),/displayed|sequence/i);
  assert.equal(s.queue({}).conversations[0].unread,1);
  s.markSeen('123',latest.lastInboundSeq);s.markSeen('123',first.lastInboundSeq);
  assert.equal(s.queue({}).conversations[0].unread,0);
  f.restart();assert.equal(f.s.queue({}).conversations[0].unread,0);
  f.s.ingest(incoming('new',1200),300000,1200);assert.equal(f.s.queue({}).conversations[0].unread,1);
});
test('queue role changes preserve unread without claiming a reply and outside replies stay human',t=>{
  const {s}=setup(t);s.ingest(incoming('one'),300000,1000);s.run("UPDATE conversations SET role='quotes',state='draft',draft='draft' WHERE psid='123'");
  assert.equal(s.queue({role:'inquiries'}).total,0);assert.equal(s.queue({role:'quotes'}).conversations[0].unread,1);
  assert.throws(()=>s.queue({role:'wrong'}),/role/i);
  s.ingest({mid:'staff',psid:'123',direction:'out',text:'staff reply',at:1100},300000,1100);
  const row=s.queue({}).conversations[0];assert.equal(row.owner,'human');assert.equal(row.unread,1);assert.equal(row.lastMessage,'staff reply');
});
test('bounded history marks only displayed messages and retrieves late deliveries and older unread pages',t=>{
  const {s}=setup(t);for(let i=1;i<=101;i++)s.ingest(incoming('m'+i,1000+i),300000,2000+i);
  s.ingest(incoming('late-old',900),300000,2200);
  assert.equal(typeof s.queueMessages,'function');
  const first=s.queueMessages('123');assert.equal(first.messages.length,100);assert.ok(first.messages.some(m=>m.mid==='late-old'));
  s.markSeen('123',first.messages.filter(m=>m.direction==='in').map(m=>m.delivery_seq));
  assert.equal(s.queueRow('123').unread,2);
  const older=s.queueMessages('123',{before:first.nextMessageCursor});assert.equal(older.messages.length,2);
  s.markSeen('123',older.messages.map(m=>m.delivery_seq));assert.equal(s.queueRow('123').unread,0);
  s.ingest(incoming('not-displayed',950),300000,2300);s.ingest(incoming('displayed',2400),300000,2400);
  s.markSeen('123',s.queueRow('123').lastInboundSeq);assert.equal(s.queueRow('123').unread,1);
});
