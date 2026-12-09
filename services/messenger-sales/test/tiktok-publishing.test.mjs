import test from 'node:test';
import assert from 'node:assert/strict';
const mod=await import('../src/tiktok-publishing.mjs').catch(()=>({}));
const OPEN='-ownedOpaqueOpenId',POST='771700000000001',SHARE='v_pub_url~v1.771700000000001';
function setup(options={}){
 assert.equal(typeof mod.createTikTokPublisher,'function');let saved={},writes=0,valid=true;const calls=[];
 const pkg={caption:'Exact caption',aiGenerated:true,tiktokDisclosure:'own-business',media:[{id:'a'.repeat(64),mime:'video/mp4'}]},d={provider:'tiktok',accountId:OPEN,format:'reel'};
 const connection={fingerprint:()=>options.binding??'tiktok-binding',view:()=>({property:{url:'https://sales.example.com/marketing-media/',verified:true}}),checkReadiness:async()=>({token:{openId:options.accountId??OPEN,accessToken:'synthetic-private-access'},settings:{privacy_level_options:['PUBLIC_TO_EVERYONE'],max_video_post_duration_sec:600},status:{postingReady:true}}),credentials:async()=>({openId:OPEN,accessToken:'synthetic-private-access'})};
 const ctx={job:{id:'b'.repeat(24),package:pkg},destination:d,media:{grant:()=>({url:'https://sales.example.com/marketing-media/'+'c'.repeat(64),expires:1800003600000})},get saved(){return saved},guard:()=>{if(!valid)throw Error('Approval changed')},checkpoint:patch=>saved={...saved,...patch}};
 const provider=mod.createTikTokPublisher({connection,inspectVideo:async()=>({width:720,height:1280,duration:10,fps:30}),now:()=>1800000000000,fetcher:async(url,opts)=>{
  calls.push({url:String(url),opts});if(opts.method==='POST'){writes++;if(options.onWrite)options.onWrite();if(options.lost)throw Error('synthetic-private-access must not leak');return Response.json({code:0,request_id:'safe-request-id',data:{share_id:SHARE}});}
  if(String(url).includes('/publish/status/'))return Response.json({code:0,data:options.status??{status:'PUBLISH_COMPLETE',post_ids:[POST]}});
  return Response.json({code:0,data:{videos:[{item_id:POST,caption:options.caption??pkg.caption,share_url:options.link??'https://www.tiktok.com/@logicatechnology/video/'+POST,create_time:'1800000000'}]}});
 }});
 return {provider,ctx,calls,get writes(){return writes},cancel:()=>valid=false};
}
test('TikTok submission checkpoints its share ID and only verified public receipt completes it',async()=>{
 const s=setup();assert.equal(await s.provider.publish(s.ctx),null);assert.equal(s.writes,1);assert.equal(s.ctx.saved.shareId,SHARE);assert.equal(s.ctx.saved.intent,null);
 const body=JSON.parse(s.calls[0].opts.body);assert.equal(body.business_id,OPEN);assert.deepEqual(body.post_info,{caption:'Exact caption',is_brand_organic:true,is_branded_content:false,is_ai_generated:true,upload_to_draft:false,is_ads_only:false,disable_comment:true,disable_duet:true,disable_stitch:true});
 const receipt=await s.provider.reconcile(s.ctx);assert.equal(receipt.id,POST);assert.equal(receipt.accountId,OPEN);assert.equal(receipt.url,'https://www.tiktok.com/@logicatechnology/video/'+POST);assert.equal(s.writes,1);
 assert.doesNotMatch(JSON.stringify(receipt),/synthetic-private|v_pub_url/);
});
test('TikTok lost write responses never retry or expose secrets',async()=>{
 const s=setup({lost:true});await assert.rejects(s.provider.publish(s.ctx),e=>e.uncertain===true&&!e.message.includes('synthetic-private'));
 await assert.rejects(s.provider.publish(s.ctx));assert.equal(s.writes,1);assert.equal(await s.provider.reconcile(s.ctx),null);
});
test('TikTok publishing checks exact account, own-business disclosure and approval before a write',async()=>{
 const wrong=setup({accountId:'anotherOpenId'});await assert.rejects(wrong.provider.publish(wrong.ctx));assert.equal(wrong.writes,0);
 const missing=setup();delete missing.ctx.job.package.tiktokDisclosure;await assert.rejects(missing.provider.publish(missing.ctx));assert.equal(missing.writes,0);
 const cancelled=setup();cancelled.cancel();await assert.rejects(cancelled.provider.publish(cancelled.ctx));assert.equal(cancelled.writes,0);
});
test('TikTok processing, drafts and wrong public receipts never count as published',async()=>{
 for(const status of [{status:'PROCESSING_DOWNLOAD'},{status:'PUBLISH_COMPLETE',post_ids:[]},{status:'SEND_TO_USER_INBOX'}]){
  const s=setup({status});await s.provider.publish(s.ctx);if(status.status==='SEND_TO_USER_INBOX')await assert.rejects(s.provider.reconcile(s.ctx));else assert.equal(await s.provider.reconcile(s.ctx),null);
  assert.equal(s.writes,1);
 }
 for(const change of [{caption:'other caption'},{link:'https://evil.example/video/'+POST},{link:'https://www.tiktok.com/@another/video/'+POST}]){
  const s=setup(change);await s.provider.publish(s.ctx);assert.equal(await s.provider.reconcile(s.ctx),null);assert.equal(s.writes,1);
 }
});
test('TikTok rejects non-MP4 packages, oversized captions and invalid video metadata',async()=>{
 for(const change of [p=>p.media[0].mime='image/jpeg',p=>p.caption='x'.repeat(2201),p=>p.media.push({...p.media[0]})]){
  const s=setup();change(s.ctx.job.package);await assert.rejects(s.provider.publish(s.ctx));assert.equal(s.writes,0);
 }
 assert.equal(typeof mod.validateTikTokVideo,'function');
 for(const value of [{width:359,height:1280,duration:10,fps:30},{width:720,height:1280,duration:2,fps:30},{width:720,height:1280,duration:601,fps:30},{width:720,height:1280,duration:10,fps:22},{width:720,height:1280,duration:10,fps:61}])assert.throws(()=>mod.validateTikTokVideo(value,600));
 assert.doesNotThrow(()=>mod.validateTikTokVideo({width:720,height:1280,duration:10,fps:30},600));
});
