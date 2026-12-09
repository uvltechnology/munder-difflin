import test from 'node:test';import assert from 'node:assert/strict';import { mkdtempSync,rmSync } from 'node:fs';import { tmpdir } from 'node:os';import { join } from 'node:path';import { createSalesApp } from '../src/server.mjs';
import http from 'node:http';
test('read-only desktop routes exclude secrets, enforce role handoff/revocation and acknowledge displayed sequences only',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'sales-desktop-http-')),admin='test-admin-token-at-least-thirty-two-characters';
  const app=createSalesApp({dataDir:dir,adminToken:admin,origin:'http://127.0.0.1:43120',timers:false});const base=await app.listen(0);t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true});});
  const req=(path,token,body)=>fetch(base+path,{method:body===undefined?'GET':'POST',headers:{authorization:'Bearer '+token,...(body===undefined?{}:{'content-type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  app.store.ingest({psid:'123',mid:'in1',direction:'in',text:'Hello',at:1000},300000,1000);
  const pair=await (await req('/api/devices/pair',admin,{label:'Office',roles:['inquiries']})).json();assert.match(pair.code,/^[a-f0-9]{24}$/);
  const redeem=await req('/api/desktop/redeem','',{code:pair.code});assert.equal(redeem.status,200);const {token,deviceId}=await redeem.json();
  assert.equal((await req('/api/state',token)).status,401);assert.equal((await req('/api/desktop/roles/quotes/conversations',token)).status,403);
  const d=await (await req('/api/desktop/roles/inquiries/conversations/123',token)).json();assert.equal(d.conversation.unread,1);assert.doesNotMatch(JSON.stringify(d),/verifyToken|approvedHash|geminiKey|pageToken/);
  assert.equal((await req('/api/desktop/roles/inquiries/conversations/123/approve',token,{})).status,404);
  assert.equal((await req('/api/desktop/roles/inquiries/conversations/123/seen',token,{displayedInboundSeq:d.messages[0].delivery_seq})).status,200);
  assert.equal(app.store.queueRow('123').unread,0);app.store.run("UPDATE conversations SET role='quotes' WHERE psid='123'");
  assert.equal((await req('/api/desktop/roles/inquiries/conversations/123',token)).status,404);
  await req('/api/devices/revoke',admin,{deviceId});assert.equal((await req('/api/desktop/status',token)).status,401);
});
test('anonymous failed pairing attempts cannot lock out a real code',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'sales-pair-abuse-')),app=createSalesApp({dataDir:dir,adminToken:'private-test-token-at-least-32-characters',origin:'http://127.0.0.1:43120',timers:false});const base=await app.listen(0);t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true});});
  for(let i=0;i<31;i++)await fetch(base+'/api/desktop/redeem',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code:'0'.repeat(24)})});
  const pair=app.desktop.issuePair({label:'Real device',roles:['inquiries']});const r=await fetch(base+'/api/desktop/redeem',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code:pair.code})});assert.equal(r.status,200);
});

test('opted-in handoff exposes only a role already granted to the device, never private chat or read changes',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'sales-handoff-')),app=createSalesApp({dataDir:dir,adminToken:'private-test-token-at-least-32-characters',origin:'http://127.0.0.1:43120',timers:false});const base=await app.listen(0);t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true});});
  app.store.ingest({psid:'123',mid:'in1',direction:'in',text:'Private quotation',at:1000},300000,1000);app.store.run("UPDATE conversations SET role='quotes' WHERE psid='123'");
  for(const roles of [['inquiries'],['inquiries','quotes']]){
    const d=app.desktop.redeem(app.desktop.issuePair({label:'Office',roles}).code),r=await fetch(base+'/api/desktop/roles/inquiries/conversations/123?handoff=1',{headers:{authorization:'Bearer '+d.token}});
    assert.equal(r.status,roles.length===2?200:404);const body=await r.json();if(roles.length===2)assert.deepEqual(body,{movedToRole:'quotes'});assert.doesNotMatch(JSON.stringify(body),/Private quotation|clientName|draft|mid/);
  }
  assert.equal(app.store.queueRow('123').unread,1);
});
for(const revoke of [false,true])test('seen checks current authorization after body wait: '+(revoke?'revocation':'role handoff'),async t=>{
  const dir=mkdtempSync(join(tmpdir(),'sales-seen-race-')),app=createSalesApp({dataDir:dir,adminToken:'private-test-token-at-least-32-characters',origin:'http://127.0.0.1:43120',timers:false});const base=await app.listen(0);t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true});});
  app.store.ingest({psid:'123',mid:'before',direction:'in',text:'Original',at:1000},300000,1000);const device=app.desktop.redeem(app.desktop.issuePair({label:'Narrow',roles:['inquiries']}).code);
  let entered;const boundary=new Promise(r=>{entered=r;}),original=app.store.conversation.bind(app.store);app.store.conversation=id=>{const c=original(id);entered();return c;};
  let finish;const response=new Promise((resolve,reject)=>{const req=http.request(base+'/api/desktop/roles/inquiries/conversations/123/seen',{method:'POST',headers:{authorization:'Bearer '+device.token,'content-type':'application/json'}},res=>{let body='';res.on('data',c=>{body+=c;});res.on('end',()=>resolve({status:res.statusCode,body}));});req.on('error',reject);req.flushHeaders();req.write('{"displayedInboundSeq":');finish=()=>req.end('1}');});
  await boundary;if(revoke)app.desktop.revoke(device.deviceId);else app.store.run("UPDATE conversations SET role='quotes' WHERE psid='123'");app.store.ingest({psid:'123',mid:'after',direction:'in',text:'Private new role text',at:2000},300000,2000);finish();const r=await response;
  assert.equal(r.status,revoke?401:404);assert.doesNotMatch(r.body,/Private new role text/);assert.equal(app.store.queueRow('123').unread,2);
});
