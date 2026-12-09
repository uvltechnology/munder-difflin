import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {SalesStore} from '../src/store.mjs';
import {MarketingStore} from '../src/marketing-store.mjs';
import {MarketingWorker} from '../src/marketing-worker.mjs';
import {createTikTokPublisher} from '../src/tiktok-publishing.mjs';
const OPEN='-ownedOpaqueAccount',POST='771700000000001',HASH='a'.repeat(64),CAPTION='Exact approved caption';
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'tiktok-recovery-')),db=new SalesStore(join(dir,'sales.sqlite'));let clock=1800000000000,reads=0,writes=0,status='PUBLISH_COMPLETE',readError=false;
 const jobs=new MarketingStore({store:db,now:()=>clock});db.run('INSERT INTO marketing_media VALUES(?,?,?,?,?,?)',HASH,'video/mp4',32,null,null,clock);
 const connection={fingerprint:()=> 'stable-tiktok',credentials:async()=>({openId:OPEN,accessToken:'synthetic-token'}),checkReadiness:async()=>({token:{openId:OPEN,accessToken:'synthetic-token'},settings:{max_video_post_duration_sec:600},status:{postingReady:true}}),view:()=>({property:{url:'https://sales.example.com/marketing-media/',verified:true}})};
 const media={read(){},grant:()=>({url:'https://sales.example.com/marketing-media/'+'c'.repeat(64),expires:clock+3600000})};
 const tik=createTikTokPublisher({connection,now:()=>clock,inspectVideo:async()=>({width:720,height:1280,fps:30,duration:10}),fetcher:async(url,opts)=>{let data;if(opts.method==='POST'){writes++;data={share_id:'v_pub_url~v1.synthetic'};}else{reads++;if(readError)throw Error('Synthetic read unavailable');data=url.includes('/publish/status/')?{status,post_ids:[POST]}:{videos:[{item_id:POST,caption:CAPTION,share_url:'https://www.tiktok.com/@logicatechnology/video/'+POST,create_time:'1800000000'}]};}return Response.json({code:0,data});}});
 const provider={fingerprint:d=>d.provider==='tiktok'?'stable-tiktok':'stable-meta',publish:async ctx=>{if(ctx.destination.provider==='tiktok')return tik.publish(ctx);ctx.checkpoint({intent:'facebook-write'});throw Object.assign(Error('Synthetic lost Meta write'),{uncertain:true});},reconcile:async ctx=>ctx.destination.provider==='tiktok'?tik.reconcile(ctx):null};
 const makeWorker=()=>new MarketingWorker({jobs,media,provider,config:{get:()=>({}),metaFingerprint:()=> 'stable-meta'},now:()=>clock});let worker=makeWorker();
 t.after(async()=>{await worker.close();db.close();rmSync(dir,{recursive:true,force:true});});
 const draft=order=>{const destinations=order.map(provider=>({provider,accountId:provider==='tiktok'?OPEN:'999',format:'reel'}));const j=jobs.saveDraft(null,null,{taskId:'Synthetic recovery test',caption:CAPTION,scheduledAt:null,tiktokDisclosure:'own-business',destinations,media:[{id:HASH}]});jobs.approve(j.id,j.revision,j.hash);return j;};
 return {jobs,draft,get worker(){return worker;},advance:()=>clock+=11000,setStatus:s=>status=s,setReadError:v=>readError=v,get reads(){return reads;},get writes(){return writes;},restart:()=>{new MarketingStore({store:db,now:()=>clock});worker=makeWorker();}};
}
for(const order of [['facebook','tiktok'],['tiktok','facebook']])for(const recovery of ['automatic','owner'])test(`known TikTok task reconciles beside uncertain Meta: ${order} / ${recovery}`,async t=>{
 const f=fixture(t),j=f.draft(order);await f.worker.tick();assert.equal(f.writes,1);assert.equal(f.jobs.get(j.id).state,'needs-verification');
 if(recovery==='automatic'){f.advance();await f.worker.tick();}else await f.worker.reconcile(j.id,1);
 const result=f.jobs.get(j.id);assert.equal(result.attempts.find(a=>a.provider==='tiktok').state,'published');assert.equal(result.attempts.find(a=>a.provider==='facebook').state,'needs-verification');assert.equal(f.writes,1);
});
test('owner recovery persists confirmed TikTok failure and never republishes it',async t=>{
 const f=fixture(t),j=f.draft(['tiktok']);await f.worker.tick();f.restart();f.setStatus('FAILED');await f.worker.reconcile(j.id,1);
 const result=f.jobs.get(j.id),a=result.attempts[0];assert.equal(a.state,'blocked');assert.equal(result.state,'blocked');assert.match(a.reason,/confirmed.*failed/);assert.equal(a.checkpoint.failureConfirmed,true);assert.equal(a.checkpoint.publishSubmitted,false);assert.equal(a.checkpoint.shareId,'v_pub_url~v1.synthetic');await f.worker.reconcile(j.id,1);await f.worker.tick();assert.equal(f.writes,1);
});
test('transient TikTok receipt failure remains held, and cancellation/restart never replace a write',async t=>{
 const f=fixture(t),j=f.draft(['tiktok']);await f.worker.tick();f.restart();f.setReadError(true);await f.worker.reconcile(j.id,1);assert.equal(f.jobs.get(j.id).attempts[0].state,'needs-verification');f.setReadError(false);await f.worker.reconcile(j.id,1);assert.equal(f.jobs.get(j.id).state,'published');assert.equal(f.writes,1);
 const next=f.draft(['facebook','tiktok']);await f.worker.tick();f.jobs.cancel(next.id,1);f.advance();const before=f.reads;await f.worker.tick();assert.equal(f.reads,before);await assert.rejects(f.worker.reconcile(next.id,1),/cancelled/);assert.equal(f.writes,2);
});
