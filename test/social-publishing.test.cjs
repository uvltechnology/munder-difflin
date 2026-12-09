const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path'); const load = require('./load-ts.cjs');
const moduleIfPresent = f => fs.existsSync(path.join(__dirname,'..',f)) ? load(f) : {};
const pkg = moduleIfPresent('src/shared/socialPublishing.ts'), storeMod = moduleIfPresent('src/main/socialPostStore.ts');
const pubMod = moduleIfPresent('src/main/socialPublisher.ts');
function fixture(t) {
  assert.equal(typeof storeMod.SocialPostStore,'function','durable approval store must exist');
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'social-post-')); t.after(() => fs.rmSync(root,{recursive:true,force:true}));
  const media = path.join(root,'video.mp4'); fs.writeFileSync(media,'original video bytes');
  const file = path.join(root,'appdata','posts.json');
  const store = new storeMod.SocialPostStore({file,mediaRoot:root,key:Buffer.alloc(32,1),now:() => 1000});
  const input = {mediaPath:media,title:'Exact title',caption:'Exact caption',destinations:[{provider:'youtube',platformId:'channel-1'}],visibility:'public',disclosures:{madeForKids:false,synthetic:false,paidPromotion:false},scheduledAt:'2026-12-06T12:00:00+08:00',timezone:'Asia/Manila'};
  const draft = store.createDraft(input);
  return {root,media,file,store,input,draft};
}
test('only trusted owner approval binds an immutable revision, never a worker-authored flag', t => {
  const {store,draft} = fixture(t);
  assert.throws(() => store.approve(draft.id,draft.revisionHash,{kind:'agent',id:'lichty'}),/Owner/);
  const job = store.approve(draft.id,draft.revisionHash,{kind:'owner',id:'owner-window:1'});
  assert.equal(job.state,'scheduled'); assert.equal(job.approval.revisionHash,draft.revisionHash);
  assert.throws(() => store.approve(draft.id,'0'.repeat(64),{kind:'owner',id:'owner-window:1'}));
});
test('changed source bytes or cover invalidate a previously approved package', t => {
  const {store,draft,media} = fixture(t); const job = store.approve(draft.id,draft.revisionHash,{kind:'owner',id:'owner'});
  fs.writeFileSync(media,'replacement'); assert.throws(() => store.validate(job.id),/changed/);
});
test('caption, title, destination, visibility, disclosures and schedule are included in canonical revision', t => {
  const {store,input,draft} = fixture(t); assert.equal(typeof pkg.revisionHash,'function');
  for (const patch of [{caption:'Changed'},{title:'Changed'},{destinations:[{provider:'youtube',platformId:'other'}]},{visibility:'private'},{scheduledAt:'2026-12-06T13:00:00+08:00'},{disclosures:{madeForKids:true,synthetic:false,paidPromotion:false}}]) {
    const other = store.createDraft({...input,...patch}); assert.notEqual(other.revisionHash,draft.revisionHash);
  }
});
test('missing, traversed, symlink-escaped or malformed media and missing schedule are refused', t => {
  const {store,input,root} = fixture(t);
  for (const patch of [{mediaPath:path.join(root,'missing.mp4')},{mediaPath:path.resolve(root,'../outside.mp4')},{scheduledAt:''},{scheduledAt:'2026-02-30T12:00:00+08:00'},{destinations:[]},{timezone:'UTC'}]) assert.throws(() => store.createDraft({...input,...patch}));
});
test('atomic claims are single-flight and survive reopen without a second upload', t => {
  const {store,draft,file,root} = fixture(t); const j = store.approve(draft.id,draft.revisionHash,{kind:'owner',id:'owner'});
  assert.ok(store.claim(j.id,'youtube')); assert.equal(store.claim(j.id,'youtube'),null);
  const again = new storeMod.SocialPostStore({file,mediaRoot:root,key:Buffer.alloc(32,1),now:()=>1000});
  assert.equal(again.claim(j.id,'youtube'),null); assert.equal(again.get(j.id).destinations.youtube.state,'needs-reconciliation');
});
test('corrupt or edited durable approval state fails closed and keeps evidence', t => {
  const {file,store,draft} = fixture(t); store.approve(draft.id,draft.revisionHash,{kind:'owner',id:'owner'});
  const text = fs.readFileSync(file,'utf8'); fs.writeFileSync(file,text.replace('Exact caption','Attacker caption'));
  assert.throws(() => store.get(draft.id),/integrity|state/i); assert.ok(fs.readFileSync(file,'utf8').includes('Attacker caption'));
});
function publisherFixture(t, publish) {
  const f = fixture(t); assert.equal(typeof pubMod.SocialPublisher,'function','guarded publisher must exist');
  const job = f.store.approve(f.draft.id,f.draft.revisionHash,{kind:'owner',id:'owner'});
  let calls = 0;
  const publisher = new pubMod.SocialPublisher({store:f.store,now:()=>Date.parse('2026-12-06T04:00:00Z'),lichtyId:()=> 'registered-lichty',
    testIdentity: async p => ({provider:p,platformId:'channel-1',canPublishPublicly:true}),
    publish: async (...args) => { calls++; return publish ? publish(...args) : {state:'published',id:'real-video',url:'https://www.youtube.com/watch?v=real-video'}; },
    reconcile: async () => ({state:'needs-reconciliation'})});
  return {...f,job,publisher,calls:()=>calls};
}
test('wrong worker and cancelled jobs perform no provider writes', async t => {
  const {publisher,job,store,calls} = publisherFixture(t);
  await assert.rejects(publisher.publishApprovedPost(job.id,{kind:'agent',id:'forged'}),/Lichty/);
  store.cancel(job.id); await publisher.publishApprovedPost(job.id,{kind:'agent',id:'registered-lichty'}); assert.equal(calls(),0);
});
test('duplicate dispatch only creates one external post with an actual receipt', async t => {
  const {publisher,job,calls,store} = publisherFixture(t);
  await Promise.all([publisher.publishApprovedPost(job.id,{kind:'agent',id:'registered-lichty'}),publisher.publishApprovedPost(job.id,{kind:'agent',id:'registered-lichty'})]);
  assert.equal(calls(),1); assert.equal(store.get(job.id).destinations.youtube.receipt.id,'real-video');
});
test('timeout or absent provider receipt needs reconciliation and never creates again', async t => {
  const {publisher,job,calls,store} = publisherFixture(t,async () => { throw new Error('SECRET_SENTINEL'); });
  await publisher.publishApprovedPost(job.id,{kind:'agent',id:'registered-lichty'}); await publisher.publishApprovedPost(job.id,{kind:'agent',id:'registered-lichty'});
  assert.equal(calls(),1); assert.equal(store.get(job.id).destinations.youtube.state,'needs-reconciliation'); assert.ok(!JSON.stringify(store.list()).includes('SECRET_SENTINEL'));
});
test('media change prevents every write after approval', async t => {
  const {publisher,job,media,calls} = publisherFixture(t); fs.writeFileSync(media,'changed');
  await publisher.publishApprovedPost(job.id,{kind:'agent',id:'registered-lichty'}); assert.equal(calls(),0);
});
module.exports = {fixture,publisherFixture};

test('cancellation during identity verification prevents the first external write', async t => {
  const f=fixture(t);const job=f.store.approve(f.draft.id,f.draft.revisionHash,{kind:'owner',id:'owner'});let writes=0;
  const publisher=new pubMod.SocialPublisher({store:f.store,now:()=>Date.parse('2026-12-06T04:00:00Z'),lichtyId:()=> 'lichty',testIdentity:async()=>{f.store.cancel(job.id);return{provider:'youtube',platformId:'channel-1',canPublishPublicly:true};},publish:async()=>{writes++;return{state:'published',id:'x'};},reconcile:async()=>({state:'needs-reconciliation'})});
  await publisher.publishApprovedPost(job.id,{kind:'agent',id:'lichty'});assert.equal(writes,0);
});
test('disconnected or limited identities never reach provider writes',async t=>{
  const f=fixture(t);const job=f.store.approve(f.draft.id,f.draft.revisionHash,{kind:'owner',id:'owner'});let writes=0;
  const publisher=new pubMod.SocialPublisher({store:f.store,now:()=>Date.parse('2026-12-06T04:00:00Z'),lichtyId:()=> 'lichty',testIdentity:async()=>({provider:'youtube',platformId:'channel-1',canPublishPublicly:false}),publish:async()=>{writes++;return{state:'published',id:'x'};},reconcile:async()=>({state:'needs-reconciliation'})});
  await publisher.publishApprovedPost(job.id,{kind:'agent',id:'lichty'});assert.equal(writes,0);assert.equal(f.store.get(job.id).destinations.youtube.state,'blocked');
});
test('a receipt arriving after cancellation is retained without permitting another write',async t=>{
  const f=publisherFixture(t,async ctx=>{f.store.cancel(ctx.job.id);ctx.checkpoint({videoId:'accepted-video'});ctx.guard();return{state:'published',id:'accepted-video'};});
  await f.publisher.publishApprovedPost(f.job.id,{kind:'agent',id:'registered-lichty'});
  assert.equal(f.store.get(f.job.id).destinations.youtube.transport.videoId,'accepted-video');assert.equal(f.store.get(f.job.id).state,'cancelled');
});
test('source modification during transport stops the next external write',async t=>{
  const f=publisherFixture(t,async ctx=>{fs.writeFileSync(f.media,'changed');ctx.guard();return{state:'published',id:'wrong'};});
  await f.publisher.publishApprovedPost(f.job.id,{kind:'agent',id:'registered-lichty'});assert.equal(f.store.get(f.job.id).destinations.youtube.state,'needs-reconciliation');
});
test('changed cover bytes invalidate approval and an escaped symlink is refused',t=>{
  const f=fixture(t);const cover=path.join(f.root,'cover.png');fs.writeFileSync(cover,'cover');const d=f.store.createDraft({...f.input,coverPath:cover});f.store.approve(d.id,d.revisionHash,{kind:'owner',id:'owner'});fs.writeFileSync(cover,'changed cover');assert.throws(()=>f.store.validate(d.id));
  const outside=fs.mkdtempSync(path.join(os.tmpdir(),'outside-social-'));t.after(()=>fs.rmSync(outside,{recursive:true,force:true}));fs.writeFileSync(path.join(outside,'escape.mp4'),'outside');
  const link=path.join(f.root,'link');try{fs.symlinkSync(outside,link,process.platform==='win32'?'junction':'dir');}catch(e){t.diagnostic(`Symlink check unavailable: ${e.code}`);return;}
  assert.throws(()=>f.store.createDraft({...f.input,mediaPath:path.join(link,'escape.mp4')}));fs.unlinkSync(link);
});
test('missing receipts never count as published and one platform failure preserves another receipt',async t=>{
  const f=fixture(t);const d=f.store.createDraft({...f.input,destinations:[{provider:'youtube',platformId:'channel-1'},{provider:'facebook',platformId:'channel-1'}]});const job=f.store.approve(d.id,d.revisionHash,{kind:'owner',id:'owner'});
  const publisher=new pubMod.SocialPublisher({store:f.store,now:()=>Date.parse('2026-12-06T04:00:00Z'),lichtyId:()=> 'lichty',testIdentity:async p=>({provider:p,platformId:'channel-1',canPublishPublicly:true}),publish:async ctx=>ctx.provider==='youtube'?{state:'published',id:'actual'}:{state:'published'},reconcile:async()=>({state:'needs-reconciliation'})});
  await publisher.publishApprovedPost(job.id,{kind:'agent',id:'lichty'});const actual=f.store.get(job.id);assert.equal(actual.destinations.youtube.receipt.id,'actual');assert.equal(actual.destinations.facebook.state,'needs-reconciliation');assert.notEqual(actual.state,'complete');
});
test('an orphaned mutation lock cannot prevent recovery in the single main-process store',t=>{
  const f=fixture(t);fs.writeFileSync(f.file+'.lock','interrupted-process-evidence');
  const again=new storeMod.SocialPostStore({file:f.file,mediaRoot:f.root,key:Buffer.alloc(32,1),now:()=>1000});
  assert.equal(again.get(f.draft.id).state,'draft');assert.equal(fs.readFileSync(f.file+'.lock','utf8'),'interrupted-process-evidence');
});
test('overdue existing attempts require explicit owner continuation and retain their upload IDs',async t=>{
  const f=publisherFixture(t,async ctx=>{assert.equal(ctx.resume,true);assert.equal(ctx.job.destinations.youtube.transport.videoId,'existing');return{state:'published',id:'existing'};});
  const attempt=f.store.claim(f.job.id,'youtube');f.store.updateAttempt(f.job.id,'youtube',attempt,{state:'needs-reconciliation',transport:{videoId:'existing'}});f.store.transition(f.job.id,['scheduled'],'overdue');
  assert.throws(()=>f.store.authorizeContinuation(f.job.id,{kind:'agent',id:'registered-lichty'}),/Owner/);
  await f.publisher.resumeSocialAttempt(f.job.id,{kind:'agent',id:'registered-lichty'});assert.equal(f.calls(),0);
  f.store.authorizeContinuation(f.job.id,{kind:'owner',id:'owner'},Date.parse('2026-12-06T04:00:00Z'));
  await f.publisher.resumeSocialAttempt(f.job.id,{kind:'agent',id:'registered-lichty'});assert.equal(f.calls(),1);assert.equal(f.store.get(f.job.id).destinations.youtube.receipt.id,'existing');
});
test('an on-time upload may continue beyond the start window without creating another attempt',async t=>{
  const f=fixture(t);const j=f.store.approve(f.draft.id,f.draft.revisionHash,{kind:'owner',id:'owner'});let now=Date.parse('2026-12-06T04:00:00Z');let writes=0;
  const publisher=new pubMod.SocialPublisher({store:f.store,now:()=>now,lichtyId:()=> 'lichty',testIdentity:async()=>({provider:'youtube',platformId:'channel-1',canPublishPublicly:true}),publish:async ctx=>{writes++;now+=120000;ctx.guard();return{state:'published',id:'same-attempt'};},reconcile:async()=>({state:'needs-reconciliation'})});
  await publisher.publishApprovedPost(j.id,{kind:'agent',id:'lichty'});assert.equal(writes,1);assert.equal(f.store.get(j.id).destinations.youtube.receipt.id,'same-attempt');
});
