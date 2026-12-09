import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {SalesStore} from '../src/store.mjs';
import {MarketingStore} from '../src/marketing-store.mjs';
import {MarketingWorker} from '../src/marketing-worker.mjs';
import {createMarketingProviders} from '../src/marketing-providers.mjs';

function setup(t,provider){
 const dir=mkdtempSync(join(tmpdir(),'marketing-recovery-')),db=new SalesStore(join(dir,'db'));
 let time=1800000000000;
 const jobs=new MarketingStore({store:db,now:()=>time});
 const worker=new MarketingWorker({jobs,media:{read(){}},config:{get:()=>({}),metaFingerprint:()=> 'same'},provider,now:()=>time});
 t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
 const draft=(taskId,destinations=[{provider:'facebook',accountId:'999',format:'feed'}])=>jobs.saveDraft(null,null,{taskId,caption:'Exact caption',scheduledAt:null,destinations,media:[]});
 const approve=j=>jobs.approve(j.id,j.revision,j.hash);
 return {jobs,worker,draft,approve,advance:ms=>time+=ms};
}
const receipt=id=>({id,url:'https://www.facebook.com/'+id,at:1800000000000});

test('pending polls yield to newly approved jobs and active work survives 100 newer drafts',async t=>{
 const calls=[];let finish=false;
 const x=setup(t,{publish:async c=>{calls.push(c.job.package.taskId);return c.job.package.taskId==='slow'&&!finish?null:receipt('123');}});
 const slow=x.draft('slow');x.approve(slow);await x.worker.tick();
 const next=x.draft('on-time');x.approve(next);await x.worker.tick();
 assert.equal(x.jobs.get(next.id).state,'published');
 for(let i=0;i<105;i++)x.draft('history-'+i);
 x.advance(11000);finish=true;await x.worker.tick();
 assert.equal(x.jobs.get(slow.id).state,'published');
 assert.equal(calls.filter(c=>c==='on-time').length,1);
});

test('known-ID sibling receipts progress while another destination remains uncertain',async t=>{
 let posts=0,reads=0;
 const x=setup(t,{publish:async c=>{posts++;if(c.destination.provider==='facebook'){c.checkpoint({id:'123'});return null;}c.checkpoint({intent:'publish'});const e=new Error('Lost response');e.uncertain=true;throw e;},reconcile:async c=>{reads++;return c.saved.id?receipt(c.saved.id):null;}});
 const j=x.draft('partial',[{provider:'facebook',accountId:'999',format:'feed'},{provider:'instagram',accountId:'888',format:'reel'}]);
 x.approve(j);await x.worker.tick();x.advance(11000);await x.worker.tick();
 assert.equal(x.jobs.get(j.id).attempts[0].state,'published');
 assert.equal(x.jobs.get(j.id).attempts[1].state,'needs-verification');
 assert.equal(posts,2);assert.equal(reads,1);
});

test('explicit reconcile reads known-ID processing siblings and cancellation prevents reads',async t=>{
 let reads=0;
 const x=setup(t,{publish:async c=>{if(c.destination.provider==='facebook'){c.checkpoint({id:'123'});return null;}const e=new Error('Lost response');e.uncertain=true;throw e;},reconcile:async c=>{reads++;return c.saved.id?receipt(c.saved.id):null;}});
 const j=x.draft('partial',[{provider:'facebook',accountId:'999',format:'feed'},{provider:'instagram',accountId:'888',format:'reel'}]);
 x.approve(j);await x.worker.tick();await x.worker.reconcile(j.id,1);
 assert.equal(x.jobs.get(j.id).attempts[0].state,'published');assert.equal(reads,2);
 x.jobs.cancel(j.id,1);await assert.rejects(x.worker.reconcile(j.id,1),/cancel|approval/i);assert.equal(reads,2);
});

test('active query is independent of history and history pagination retains all older drafts',t=>{
 const x=setup(t,{}),j=x.draft('active');x.approve(j);x.jobs.claimDue();
 for(let i=0;i<105;i++)x.draft('draft-'+i);
 assert.ok(x.jobs.active().some(a=>a.id===j.id));
 const first=x.jobs.list(),second=x.jobs.list(100);
 assert.equal(first.length,100);assert.equal(second.length,6);
 assert.ok(first.some(a=>a.id===j.id));assert.equal(new Set([...first,...second].map(a=>a.id)).size,106);
});

test('Reel lost-finish recovery reads the exact durable video ID without another write',async()=>{
 let reads=0,writes=0;const saved={videoId:'123',uploaded:true,publishSubmitted:true,phase:'publish-reel',intent:'publish-reel'};
 const c={saved,job:{package:{caption:'Exact caption',media:[{mime:'video/mp4'}]}},destination:{provider:'facebook',accountId:'999',format:'reel'},cfg:{pageId:'999',pageToken:'test',graphVersion:'v27.0'},guard(){},checkpoint(p){Object.assign(saved,p);}};
 const p=createMarketingProviders({checkAccounts:async()=>({facebook:{id:'999',postingPermission:true}}),fetcher:async(url,opts)=>{if(opts.method==='POST')writes++;else reads++;return Response.json({id:'123',from:{id:'999'},description:'Exact caption',published:true,permalink_url:'https://www.facebook.com/reel/123/'});}});
 assert.equal((await p.reconcile(c))?.id,'123');assert.equal(reads,1);assert.equal(writes,0);
 delete saved.publishSubmitted;assert.equal(await p.reconcile(c),null);assert.equal(reads,1);
});
