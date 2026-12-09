import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const serverModule=await import('../src/server.mjs').catch(()=>({}));
const TOKEN='test-only-admin-token-with-at-least-32-chars';
async function setup(t){
  assert.equal(typeof serverModule.createSalesApp,'function','authenticated Sales HTTP service must exist');
  const dir=mkdtempSync(join(tmpdir(),'sales-http-'));
  const app=serverModule.createSalesApp({dataDir:dir,adminToken:TOKEN,origin:'http://127.0.0.1:43120',providers:{checkMeta:async cfg=>({id:cfg.pageId,name:'Logica'}),checkGemini:async()=>true,subscribe:async()=>true},timers:false});
  const base=await app.listen(0);t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true});});
  const req=(path,body,extra={})=>fetch(base+path,{method:body===undefined?'GET':'POST',headers:{authorization:'Bearer '+TOKEN,...(body===undefined?{}:{'content-type':'application/json'}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});
  return {app,base,req};
}
const profile={pageId:'999',appId:'777',graphVersion:'v26.0',pageToken:'secret-page-token',appSecret:'secret-app',geminiKey:'secret-gemini',geminiModel:'test-model'};
test('the public surface exposes no inbox or secrets, and admin state is authenticated and redacted',async t=>{
  const {base,req}=await setup(t);
  const no=await fetch(base+'/api/state');assert.equal(no.status,401);assert.doesNotMatch(await no.text(),/verifyToken|conversations/);
  assert.equal((await fetch(base+'/health')).status,200);
  await req('/api/config',{expectedRevision:1,patch:profile});
  const r=await req('/api/state');assert.equal(r.status,200);const text=await r.text();
  assert.doesNotMatch(text,/secret-page-token|secret-app|secret-gemini/);assert.match(text,/hasPageToken/);
  assert.equal((await fetch(base+'/config.json')).status,404);
});
test('HTTP challenge verifies exact token and signed intake persists/replays once without model or send calls',async t=>{
  const {app,base,req}=await setup(t);await req('/api/config',{expectedRevision:1,patch:profile});
  const token=app.config.get().verifyToken;
  assert.equal((await fetch(base+'/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=42')).status,403);
  const verified=await fetch(base+'/webhook?hub.mode=subscribe&hub.verify_token='+token+'&hub.challenge=42');assert.equal(await verified.text(),'42');
  const raw=JSON.stringify({object:'page',entry:[{id:'999',messaging:[{sender:{id:'123'},recipient:{id:'999'},timestamp:Date.now(),message:{mid:'real-test-mid',text:'Hello'}}]}]});
  const signed={'content-type':'application/json','x-hub-signature-256':'sha256='+createHmac('sha256','secret-app').update(raw).digest('hex')};
  assert.equal((await fetch(base+'/webhook',{method:'POST',body:raw})).status,401);
  assert.equal((await fetch(base+'/webhook',{method:'POST',headers:signed,body:raw})).status,200);
  assert.equal((await fetch(base+'/webhook',{method:'POST',headers:signed,body:raw})).status,200);
  assert.equal(app.store.messages('123').length,1);assert.equal(app.config.view().mode,'draft');
});
test('cookie login requires the correct origin, and mutations require the issued CSRF token',async t=>{
  const {base}=await setup(t);const loginBody=JSON.stringify({token:TOKEN});
  assert.equal((await fetch(base+'/api/login',{method:'POST',headers:{'content-type':'application/json',origin:'https://evil.test'},body:loginBody})).status,403);
  const logged=await fetch(base+'/api/login',{method:'POST',headers:{'content-type':'application/json',origin:'http://127.0.0.1:43120'},body:loginBody});assert.equal(logged.status,200);
  const cookie=logged.headers.get('set-cookie').split(';')[0],{csrf}=await logged.json();
  assert.match(logged.headers.get('set-cookie'),/HttpOnly/);
  const headers={'content-type':'application/json',origin:'http://127.0.0.1:43120',cookie};
  assert.equal((await fetch(base+'/api/config',{method:'POST',headers,body:JSON.stringify({expectedRevision:1,patch:profile})})).status,403);
  const r=await fetch(base+'/api/config',{method:'POST',headers:{...headers,'x-sales-csrf':csrf},body:JSON.stringify({expectedRevision:1,patch:profile})});assert.equal(r.status,200);
});
test('stale config saves, another Page and unready automatic activation are rejected',async t=>{
  const {req}=await setup(t);
  assert.equal((await req('/api/config',{expectedRevision:1,patch:profile})).status,200);
  assert.equal((await req('/api/config',{expectedRevision:1,patch:{pageId:'888'}})).status,409);
  assert.equal((await req('/api/config',{expectedRevision:2,patch:{pageId:'888'}})).status,409);
  assert.equal((await req('/api/mode',{expectedRevision:2,mode:'auto'})).status,409);
});
test('asynchronous connection tests cannot certify credentials edited while the check is running',async t=>{
  const {app,req}=await setup(t);await req('/api/config',{expectedRevision:1,patch:profile});
  app.providers.checkMeta=async cfg=>{app.config.update({pageToken:'replacement'});return {id:cfg.pageId,name:'Logica'};};
  const checked=await req('/api/check',{target:'meta'});assert.equal(checked.status,409);
  assert.equal(app.config.view().pageName,'');
});
test('static dashboard is served with restrictive browser headers and never interpolates client text',async t=>{
  const {base}=await setup(t);const r=await fetch(base+'/');assert.equal(r.status,200);
  assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  assert.equal(r.headers.get('cache-control'),'no-store');
  const html=await r.text();assert.match(html,/Logica Sales/);assert.doesNotMatch(html,/secret-page-token/);
});
