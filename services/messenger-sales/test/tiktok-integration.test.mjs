import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createSalesApp} from '../src/server.mjs';
test('approved TikTok server job survives restart and reconciles without a second publication',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'tiktok-publisher-')),origin='https://sales.example.com',admin='synthetic-owner-admin-token-at-least-32',openId='-opaqueOwnedAccount',postId='771700000000001';let writes=0,base,app,publicAllowed=true;
 const options={dataDir:dir,adminToken:admin,origin,timers:false,now:()=>1800000000000,tiktokFetcher:async(url,opts)=>{
  let data;if(url.includes('/oauth2/token/'))data={access_token:'synthetic-private-access',refresh_token:'synthetic-private-refresh',open_id:openId,expires_in:86400,refresh_token_expires_in:31536000,scope:'user.info.basic,user.info.username,video.list,video.publish'};
  else if(url.includes('/business/get/'))data={username:'logicatechnology',display_name:'Logica'};
  else if(url.includes('/property/'))data={url_property_info:{property_type:2,url:origin+'/marketing-media/',property_status:url.includes('/verify/')?1:0,file_name:'tiktok-proof.txt',signature:'public-proof'}};
  else if(url.includes('/video/settings/'))data={privacy_level_options:publicAllowed?['PUBLIC_TO_EVERYONE']:['SELF_ONLY'],max_video_post_duration_sec:600,comment_disabled:false,duet_disabled:false,stitch_disabled:false};
  else if(url.includes('/video/publish/')){writes++;data={share_id:'v_pub_url~v1.123'};}
  else if(url.includes('/publish/status/'))data={status:'PUBLISH_COMPLETE',post_ids:[postId]};
  else if(url.includes('/video/list/'))data={videos:[{item_id:postId,caption:'Exact approved TikTok caption',share_url:'https://www.tiktok.com/@logicatechnology/video/'+postId,create_time:'1800000000'}]};
  else throw Error('Unexpected provider endpoint');return Response.json({code:0,data});
 }};
 const start=async()=>{app=createSalesApp(options);app.marketingMedia.videoInfo=async()=>({width:720,height:1280,duration:10,fps:30});base=await app.listen(0);};
 await start();t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true});});
 const req=async(path,body)=>{const r=await fetch(base+path,{redirect:'manual',method:body?'POST':'GET',headers:{authorization:'Bearer '+admin,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});assert.ok(r.ok||r.status===303,path+' '+r.status);return r;};
 await req('/api/tiktok/config',{revision:0,clientId:'123456789',clientSecret:'synthetic-private-app-secret',authorizationUrl:'https://www.tiktok.com/v2/auth/authorize?'+new URLSearchParams({client_key:'123456789',response_type:'code',scope:'user.info.basic,user.info.username,video.list,video.publish',redirect_uri:origin+'/oauth/tiktok/callback/'})});
 const begin=await req('/api/tiktok/connect',{}),startInfo=await begin.json(),cookie=begin.headers.get('set-cookie').split(';')[0];
 const callback=await fetch(base+'/oauth/tiktok/callback/?state='+new URL(startInfo.url).searchParams.get('state')+'&code=synthetic-code',{redirect:'manual',headers:{cookie}});assert.equal(callback.status,303);
 await req('/api/tiktok/property/register',{});assert.equal(await (await fetch(base+'/marketing-media/tiktok-proof.txt')).text(),'public-proof');
 assert.equal((await (await req('/api/tiktok/check',{})).json()).postingReady,true);
 const status=await (await req('/api/marketing/status')).json();assert.equal(status.tiktok.account.id,openId);assert.doesNotMatch(JSON.stringify(status),/synthetic-private/);
 const bytes=Buffer.alloc(32);bytes.writeUInt32BE(32);bytes.write('ftyp',4);bytes.write('isom',8);
 const upload=await fetch(base+'/api/marketing/media',{method:'POST',headers:{authorization:'Bearer '+admin,'content-type':'video/mp4'},body:bytes});assert.equal(upload.status,200);const media=(await upload.json()).media;
 let j=(await (await req('/api/marketing/save',{id:null,revision:null,package:{taskId:'Synthetic TikTok verification',caption:'Exact approved TikTok caption',scheduledAt:null,tiktokDisclosure:'own-business',destinations:[{provider:'tiktok',accountId:openId,format:'reel'}],media:[media]}})).json()).job;
 await app.marketingWorker.tick();assert.equal(writes,0);await req('/api/marketing/approve',{id:j.id,revision:j.revision,hash:j.hash});await app.marketingWorker.tick();assert.equal(writes,1);
 assert.equal(app.marketing.get(j.id).attempts[0].checkpoint.shareId,'v_pub_url~v1.123');
 await app.close();await start();await app.marketingWorker.tick();assert.equal(writes,1);assert.equal(app.marketing.get(j.id).state,'needs-verification');
 j=(await (await req('/api/marketing/reconcile',{id:j.id,revision:j.revision})).json()).job;assert.equal(j.state,'published');assert.equal(j.attempts[0].receipt.id,postId);assert.equal(writes,1);
 publicAllowed=false;const blocked=await fetch(base+'/api/tiktok/check',{method:'POST',headers:{authorization:'Bearer '+admin,'content-type':'application/json'},body:'{}'});assert.equal(blocked.status,409);assert.equal(app.tiktok.view().postingReady,false);
});
