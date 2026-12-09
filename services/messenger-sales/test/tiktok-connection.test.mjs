import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,readdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createSalesApp} from '../src/server.mjs';
const ADMIN='tiktok-owner-test-token-at-least-32-characters';
const ORIGIN='https://sales.example.com';
const CONFIG={clientId:'123456789',clientSecret:'private-client-secret',authorizationUrl:'https://www.tiktok.com/v2/auth/authorize/?client_key=123456789&response_type=code&scope=user.info.basic,user.info.username,video.publish&redirect_uri='+encodeURIComponent(ORIGIN+'/oauth/tiktok/callback/')};
async function setup(t,options={}){
 const dir=mkdtempSync(join(tmpdir(),'tiktok-connection-'));options.beforeStart?.(dir);let clock=1000000;const calls=[];
 const app=createSalesApp({dataDir:dir,adminToken:ADMIN,origin:ORIGIN,timers:false,now:()=>clock,
  tiktokFetcher:async(url,opts)=>{calls.push({url:String(url),opts});if(options.fetcher)return options.fetcher(url,opts);return Response.json({code:0,data:String(url).includes('/business/get/')?{username:options.username??'logicatechnology',display_name:'Logica'}:{access_token:'private-access-token',refresh_token:'private-refresh-token',open_id:'owned-open-id',expires_in:86400,refresh_token_expires_in:31536000,scope:'user.info.basic,user.info.username,video.publish'}});}});
 const base=await app.listen(0);t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true});});
 const req=(path,body,headers={})=>fetch(base+path,{redirect:'manual',method:body===undefined?'GET':'POST',headers:{authorization:'Bearer '+ADMIN,...(body===undefined?{}:{'content-type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const configure=()=>req('/api/tiktok/config',{revision:app.tiktok?.view().revision??0,...CONFIG});
 const begin=async()=>{const r=await req('/api/tiktok/connect',{});assert.equal(r.status,200);return {url:new URL((await r.json()).url),cookie:r.headers.get('set-cookie').split(';')[0]};};
 const finish=(s,extra='')=>req('/oauth/tiktok/callback/?state='+s.url.searchParams.get('state')+'&auth_code=one-use-code'+extra,undefined,{cookie:s.cookie});
 return {app,dir,base,req,configure,begin,finish,calls,setTime:n=>clock=n};
}
test('TikTok setup is owner-only and reports pending setup without pretending posting is ready',async t=>{
 const {base,req}=await setup(t);assert.equal((await fetch(base+'/api/tiktok/status')).status,401);
 const r=await req('/api/tiktok/status');assert.equal(r.status,200);const s=await r.json();assert.equal(s.state,'awaiting-app-credentials');assert.equal(s.postingReady,false);assert.match(s.callback,/\/oauth\/tiktok\/callback\/$/);
 assert.equal((await req('/api/tiktok/connect',{})).status,409);
});
test('OAuth requires a one-time state and its browser cookie; rejection does not exchange codes',async t=>{
 const s=await setup(t);assert.equal((await s.configure()).status,200);const start=await s.begin();
 assert.equal((await s.req('/oauth/tiktok/callback/?auth_code=secret-code')).status,400);
 assert.equal((await s.finish({...start,cookie:'tiktok_oauth='+'b'.repeat(64)})).status,400);assert.equal(s.calls.length,0);
 const good=await s.finish(start);assert.equal(good.status,303);assert.equal(good.headers.get('location'),'/#tiktok');
 assert.equal((await s.finish(start)).status,400);assert.equal(s.calls.length,2);
 const view=await (await s.req('/api/tiktok/status')).json();assert.equal(view.state,'authorized');assert.equal(view.account.username,'logicatechnology');assert.equal(view.postingReady,false);
 assert.doesNotMatch(JSON.stringify(view),/private-access|private-refresh|private-client|auth_code/);
 const sealed=readFileSync(join(s.dir,'tiktok-secrets.json'),'utf8');assert.doesNotMatch(sealed,/private-access|private-refresh|private-client/);
});
test('wrong account and expired or ambiguous callbacks cannot save tokens',async t=>{
 const s=await setup(t,{username:'another-account'});await s.configure();const start=await s.begin();
 assert.equal((await s.finish(start,'&auth_code=other-code')).status,400);assert.equal(s.calls.length,0);
 assert.equal((await s.finish(start)).status,400);assert.equal(s.app.tiktok.view().state,'authorization-required');
 const next=await s.begin();s.setTime(1000000+601000);assert.equal((await s.finish(next)).status,400);
});
test('configuration rejects foreign authorization URLs and changes cancel outstanding states',async t=>{
 const s=await setup(t);for(const authorizationUrl of ['https://evil.example/v2/auth/authorize/?client_key=123456789','https://www.tiktok.com.evil.example/v2/auth/authorize/?client_key=123456789',CONFIG.authorizationUrl.replace('123456789','987654321'),CONFIG.authorizationUrl.replace(encodeURIComponent(ORIGIN),encodeURIComponent('https://evil.example'))]){
  assert.equal((await s.req('/api/tiktok/config',{revision:0,...CONFIG,authorizationUrl})).status,400);
 }
 await s.configure();const start=await s.begin();assert.equal((await s.req('/api/tiktok/config',{revision:1,...CONFIG,clientSecret:'updated-private-secret'})).status,200);
 assert.equal((await s.finish(start)).status,400);assert.equal(s.calls.length,0);
});
test('owner cookie config needs CSRF and Sales device tokens cannot configure TikTok',async t=>{
 const s=await setup(t);const login=await s.req('/api/login',{token:ADMIN},{origin:ORIGIN,authorization:''});const cookie=login.headers.get('set-cookie').split(';')[0],csrf=(await login.json()).csrf;
 assert.equal((await s.req('/api/tiktok/config',{revision:0,...CONFIG},{authorization:'',cookie,origin:ORIGIN})).status,403);
 assert.equal((await s.req('/api/tiktok/config',{revision:0,...CONFIG},{authorization:'',cookie,origin:ORIGIN,'x-sales-csrf':csrf})).status,200);
 const pair=s.app.desktop.issuePair({label:'read only',roles:['inquiries']}),device=s.app.desktop.redeem(pair.code);
 assert.equal((await s.req('/api/tiktok/status',undefined,{authorization:'Bearer '+device.token})).status,401);
});
test('provider errors cannot reflect authorization codes or tokens and disconnect cancels OAuth',async t=>{
 const s=await setup(t,{fetcher:async()=>Response.json({code:401,message:'private-client-secret one-use-code'})});await s.configure();const start=await s.begin();const bad=await s.finish(start);assert.equal(bad.status,400);assert.doesNotMatch(await bad.text(),/private-client|one-use-code/);
 const next=await s.begin();assert.equal((await s.req('/api/tiktok/disconnect',{})).status,200);assert.equal((await s.finish(next)).status,400);
 assert.equal(s.app.tiktok.view().state,'authorization-required');assert.equal(readdirSync(s.dir).includes('tiktok-secrets.json'),true);
});
test('a new OAuth start supersedes an already-exchanging callback',async t=>{
 let release,entered;const started=new Promise(r=>entered=r),waiting=new Promise(r=>release=r);
 const s=await setup(t,{fetcher:async(url)=>{if(String(url).includes('/token/')){entered();await waiting;return Response.json({code:0,data:{access_token:'private-access-token',refresh_token:'private-refresh-token',open_id:'owned-open-id',expires_in:86400,refresh_token_expires_in:31536000,scope:'user.info.basic,user.info.username,video.publish'}});}return Response.json({code:0,data:{username:'logicatechnology',display_name:'Logica'}});}});
 await s.configure();const old=await s.begin(),callback=s.finish(old);await started;await s.begin();release();
 assert.equal((await callback).status,409);assert.equal(s.app.tiktok.view().state,'authorization-required');
});
test('unreadable TikTok storage fails closed without bringing down Sales',async t=>{
 const s=await setup(t,{beforeStart:dir=>writeFileSync(join(dir,'tiktok-secrets.json'),'broken')});
 assert.equal((await fetch(s.base+'/health')).status,200);assert.equal((await s.req('/api/tiktok/status')).status,200);
 assert.equal(s.app.tiktok.view().state,'storage-unavailable');assert.equal((await s.configure()).status,409);
 assert.equal(readFileSync(join(s.dir,'tiktok-secrets.json'),'utf8'),'broken');
});
test('expired access tokens refresh once and preserve account identity',async t=>{
 const s=await setup(t);await s.configure();await s.finish(await s.begin());s.setTime(1000000+86400000);
 const tokens=await Promise.all([s.app.tiktok.credentials(),s.app.tiktok.credentials()]);assert.equal(tokens[0].openId,'owned-open-id');
 assert.equal(s.calls.filter(c=>c.url.includes('/refresh_token/')).length,1);assert.equal(JSON.parse(s.calls.at(-2).opts.body).grant_type,'refresh_token');
 assert.doesNotMatch(JSON.stringify(s.app.tiktok.view()),/private-access|private-refresh/);
});

test('invalid public callbacks cannot exhaust a legitimate owner authorization',async t=>{
 const s=await setup(t);await s.configure();const start=await s.begin();
 for(let n=0;n<65;n++)assert.equal((await fetch(s.base+'/oauth/tiktok/callback/')).status,400);
 assert.equal(s.calls.length,0);assert.equal((await s.finish(start)).status,303);
 assert.equal(s.app.tiktok.view().account.username,'logicatechnology');assert.equal(s.calls.length,2);
 assert.equal((await s.finish(start)).status,400);assert.equal(s.calls.length,2);
});

test('numeric and documented opaque App IDs retain exact identity throughout OAuth',async t=>{
 const s=await setup(t);
 for(const clientId of ['123456789','bwo1m23456a7k89']){
  const authorizationUrl=new URL(CONFIG.authorizationUrl);authorizationUrl.searchParams.set('client_key',clientId);
  const r=await s.req('/api/tiktok/config',{revision:s.app.tiktok.view().revision,...CONFIG,clientId,authorizationUrl:authorizationUrl.href});
  assert.equal(r.status,200);const start=await s.begin();assert.equal(start.url.searchParams.get('client_key'),clientId);
  assert.equal((await s.finish(start)).status,303);assert.equal(JSON.parse(s.calls.at(-2).opts.body).client_id,clientId);
 }
});

test('App ID bounds reject whitespace, controls and URL syntax before any exchange',async t=>{
 const s=await setup(t);
 for(const clientId of ['a b','a\nb','a/b','a?b','a#b','a'.repeat(129)]){
  const authorizationUrl=new URL(CONFIG.authorizationUrl);authorizationUrl.searchParams.set('client_key',clientId);
  assert.equal((await s.req('/api/tiktok/config',{revision:0,...CONFIG,clientId,authorizationUrl:authorizationUrl.href})).status,400);
 }
 assert.equal(s.calls.length,0);
});

test('owner registers only the server media prefix and its exact public proof; verification is separate',async t=>{
 const property={property_type:2,url:ORIGIN+'/marketing-media/',property_status:0,file_name:'tiktok-proof.txt',signature:'tiktok-domain-verification=synthetic-proof'};
 const s=await setup(t,{fetcher:async url=>Response.json({code:0,data:{url_property_info:{...property,property_status:String(url).includes('/verify/')?1:0}}})});
 await s.configure();assert.equal((await fetch(s.base+'/api/tiktok/property/register',{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).status,401);
 assert.equal((await s.req('/api/tiktok/property/register',{})).status,200);
 const proof=await fetch(s.base+'/marketing-media/tiktok-proof.txt');assert.equal(proof.status,200);assert.equal(await proof.text(),property.signature);
 assert.equal((await fetch(s.base+'/marketing-media/other.txt')).status,404);
 assert.equal(s.app.tiktok.view().property.verified,false);
 assert.equal((await s.req('/api/tiktok/property/verify',{})).status,200);assert.equal(s.app.tiktok.view().property.verified,true);
 assert.equal(s.app.tiktok.view().postingReady,false);assert.doesNotMatch(JSON.stringify(s.app.tiktok.view()),/synthetic-proof|private-client/);
 const body=JSON.parse(s.calls[0].opts.body);assert.deepEqual(body.url_property_meta,{url:property.url,property_type:2});assert.equal(body.secret,CONFIG.clientSecret);
});

test('provider cannot choose a foreign media prefix or traversal proof file',async t=>{
 for(const unsafe of [{url:'https://foreign.example/media/'},{file_name:'../secrets.txt'},{signature:'bad\nheader'}]){
  const p={property_type:2,url:ORIGIN+'/marketing-media/',property_status:0,file_name:'tiktok-proof.txt',signature:'public-proof',...unsafe};
  const s=await setup(t,{fetcher:async()=>Response.json({code:0,data:{url_property_info:p}})});await s.configure();
  assert.equal((await s.req('/api/tiktok/property/register',{})).status,400);assert.equal(s.app.tiktok.view().property?.verified??false,false);
  assert.equal((await fetch(s.base+'/marketing-media/tiktok-proof.txt')).status,404);
 }
});
