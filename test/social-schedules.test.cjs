const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const load=require('./load-ts.cjs');
const mod=fs.existsSync(path.join(__dirname,'../src/main/socialSchedules.ts'))?load('src/main/socialSchedules.ts'):{};
function fixture(t) {
  assert.equal(typeof mod.SocialSchedules,'function','durable Triggers adapter must exist');
  const {SocialPostStore}=load('src/main/socialPostStore.ts');const root=fs.mkdtempSync(path.join(os.tmpdir(),'social-schedule-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const media=path.join(root,'video.mp4');fs.writeFileSync(media,'bytes');let now=Date.parse('2026-12-06T03:59:00Z');
  const store=new SocialPostStore({file:path.join(root,'data','jobs.json'),mediaRoot:root,key:Buffer.alloc(32,2),now:()=>now});
  const draft=store.createDraft({mediaPath:media,title:'Title',caption:'Caption',visibility:'public',disclosures:{madeForKids:false,synthetic:false,paidPromotion:false},destinations:[{provider:'youtube',platformId:'channel'}],scheduledAt:'2026-12-06T12:00:00+08:00',timezone:'Asia/Manila'});
  const job=store.approve(draft.id,draft.revisionHash,{kind:'owner',id:'owner'}), timers=new Map();const delivered=[];
  const schedules=new mod.SocialSchedules({store,now:()=>now,arm:(id,when,fn)=>timers.set(id,{when,fn}),disarm:id=>timers.delete(id),lichtyId:()=> 'lichty-id',handoff:(id,j)=>delivered.push({id,jobId:j.id})});
  return {store,job,timers,delivered,schedules,setNow:v=>{now=Date.parse(v);}};
}
test('Manila schedule maps exactly to UTC and missing/invalid times are refused',()=>{
  const {manilaSchedule}=load('src/shared/socialPublishing.ts');
  assert.equal(manilaSchedule('2026-12-06T12:00+08:00'),'2026-12-06T04:00:00.000Z');
  for(const bad of ['','12:00','2026-02-30T12:00+08:00','2026-12-06T12:00'])assert.throws(()=>manilaSchedule(bad));
});
test('due trigger hands approved work to Lichty once and is not publication proof',async t=>{
  const f=fixture(t);f.schedules.sync('boot');assert.equal(f.timers.size,1);assert.equal([...f.timers.values()][0].when,Date.parse('2026-12-06T04:00:00Z'));
  f.setNow('2026-12-06T04:00:00Z');await f.schedules.handleDue(f.job.id);await f.schedules.handleDue(f.job.id);
  assert.deepEqual(f.delivered,[{id:'lichty-id',jobId:f.job.id}]);assert.equal(f.store.get(f.job.id).state,'handed-off');assert.equal(f.store.get(f.job.id).destinations.youtube.state,'pending');
});
test('app restart and sleep never catch up overdue public posts',t=>{
  const f=fixture(t);f.setNow('2026-12-06T04:00:01Z');f.schedules.sync('boot');assert.equal(f.store.get(f.job.id).state,'overdue');assert.equal(f.delivered.length,0);assert.equal(f.timers.size,0);
});
test('clock moving backwards re-arms without dispatch and cancellation beats due delivery',async t=>{
  const f=fixture(t);f.schedules.sync('boot');f.setNow('2026-12-06T03:58:00Z');await f.schedules.handleDue(f.job.id);assert.equal(f.delivered.length,0);
  f.store.cancel(f.job.id);f.setNow('2026-12-06T04:00:00Z');await f.schedules.handleDue(f.job.id);assert.equal(f.delivered.length,0);
});
test('forward clock jump and delayed delivery hold overdue work for owner review',async t=>{
  const f=fixture(t);f.setNow('2026-12-06T04:05:00Z');await f.schedules.handleDue(f.job.id);assert.equal(f.store.get(f.job.id).state,'overdue');assert.equal(f.delivered.length,0);
});
test('suspend invalidates an already queued handoff so wake cannot silently publish',async t=>{
  const f=fixture(t);f.setNow('2026-12-06T04:00:00Z');await f.schedules.handleDue(f.job.id);f.schedules.suspend();assert.equal(f.store.get(f.job.id).state,'overdue');
  f.schedules.sync('resume');assert.equal(f.delivered.length,1);
});
