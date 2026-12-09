import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {SalesStore} from '../src/store.mjs';
const mod=await import('../src/marketing-store.mjs').catch(()=>({}));
function setup(t){assert.equal(typeof mod.MarketingStore,'function','durable marketing store must exist');const dir=mkdtempSync(join(tmpdir(),'marketing-'));const sales=new SalesStore(join(dir,'test.sqlite'));let time=1800000000000;const store=new mod.MarketingStore({store:sales,now:()=>time});t.after(()=>{sales.close();rmSync(dir,{recursive:true,force:true});});return {store,sales,advance:ms=>time+=ms};}
const draft={taskId:'LVO-test',caption:'Exact approved caption',scheduledAt:null,destinations:[{provider:'facebook',accountId:'999',format:'feed'}],media:[]};
test('approval binds exact revision and changing a draft invalidates it before claim',t=>{const {store}=setup(t);let j=store.saveDraft(null,null,draft);assert.throws(()=>store.approve(j.id,1,'wrong'),/changed|hash/i);j=store.approve(j.id,1,j.hash);assert.ok(j.approval);j=store.saveDraft(j.id,1,{...draft,caption:'Changed'});assert.equal(j.approval,null);assert.equal(j.revision,2);assert.equal(store.claimDue(),null);assert.throws(()=>store.approve(j.id,1,j.hash),/changed|revision/i);});
test('claim is durable and a second claim never creates another attempt',t=>{const {store,sales}=setup(t);let j=store.saveDraft(null,null,draft);store.approve(j.id,1,j.hash);const first=store.claimDue();assert.equal(first.id,j.id);assert.equal(store.claimDue(),null);const restarted=new mod.MarketingStore({store:sales,now:()=>1800000000100});assert.equal(restarted.get(j.id).state,'needs-verification');assert.equal(restarted.claimDue(),null);});
test('cancel and edited approvals stop a queued or in-flight external write',t=>{const {store}=setup(t);let j=store.saveDraft(null,null,draft);store.approve(j.id,1,j.hash);const claimed=store.claimDue();assert.equal(store.guard(j.id,1),true);store.cancel(j.id,1);assert.throws(()=>store.guard(j.id,1),/cancel|approval/i);assert.equal(store.claimDue(),null);assert.equal(claimed.attempts.length,1);});
test('overdue schedules require review and all retains unsupported destinations',t=>{const {store,advance}=setup(t);let j=store.saveDraft(null,null,{...draft,scheduledAt:1800000060000,destinations:[...draft.destinations,{provider:'tiktok',accountId:'',format:'feed'},{provider:'youtube',accountId:'',format:'feed'}]});store.approve(j.id,1,j.hash);assert.equal(store.claimDue(),null);advance(400000);assert.equal(store.claimDue(),null);assert.equal(store.get(j.id).state,'needs-review');assert.equal(store.get(j.id).package.destinations.length,3);});
test('published receipts survive restart and an uncertain platform is not retried',t=>{const {store,sales}=setup(t);const j=store.saveDraft(null,null,{...draft,destinations:[...draft.destinations,{provider:'instagram',accountId:'888',format:'feed'}]});store.approve(j.id,1,j.hash);store.claimDue();store.complete(j.id,'facebook',{id:'999_111',url:'https://www.facebook.com/999/posts/111',at:1800000000000});store.hold(j.id,'instagram','Publish response lost',true);const restarted=new mod.MarketingStore({store:sales,now:()=>1800000000100});const result=restarted.get(j.id);assert.equal(result.attempts[0].state,'published');assert.equal(result.attempts[0].receipt.id,'999_111');assert.equal(result.attempts[1].state,'needs-verification');assert.equal(restarted.claimDue(),null);});

test('TikTok accepts its exact opaque account ID and binds the own-business disclosure into approval',t=>{
 const {store}=setup(t),pkg={...draft,tiktokDisclosure:'own-business',destinations:[{provider:'tiktok',accountId:'-opaqueAccount_123',format:'reel'}]};
 const j=store.saveDraft(null,null,pkg);assert.equal(j.package.destinations[0].accountId,'-opaqueAccount_123');assert.equal(j.package.tiktokDisclosure,'own-business');
 assert.throws(()=>store.saveDraft(null,null,{...pkg,tiktokDisclosure:undefined}),/disclosure/i);
 assert.throws(()=>store.saveDraft(null,null,{...pkg,destinations:[{...pkg.destinations[0],accountId:'bad/account'}]}));
 const meta=store.normalize(draft);assert.equal(Object.hasOwn(meta,'tiktokDisclosure'),false);
});
