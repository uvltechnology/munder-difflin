const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs'); const path = require('node:path'); const load = require('./load-ts.cjs');
const mod = fs.existsSync(path.join(__dirname,'../src/main/socialProviders/publishing.ts')) ? load('src/main/socialProviders/publishing.ts') : {};
function context(provider='youtube') {
  return {provider,attemptId:'attempt',bytes:Buffer.from('video'),guard:()=>{},resume:false,checkpoint:()=>{},job:{id:'job',package:{title:'Exact title',caption:'Exact caption',media:{size:5},disclosures:{madeForKids:false,synthetic:true,paidPromotion:false},visibility:'public',destinations:[{provider,platformId:provider==='youtube'?'channel-1':'123'}]},destinations:{[provider]:{state:'uploading',attemptId:'attempt'}}}};
}
test('YouTube stores a private resumable session before upload and requires a published status receipt',async () => {
  assert.equal(typeof mod.publishYouTube,'function','official publishing transport must exist');
  const calls=[],saved=[]; const c=context(); c.checkpoint=x=>saved.push({...x});
  const http=async (url,init) => { calls.push({url,init});
    if (calls.length===1) return new Response(null,{status:200,headers:{location:'https://www.googleapis.com/upload/youtube/v3/videos?upload_id=session'}});
    if (calls.length===2) { assert.equal(saved.length,1); return Response.json({id:'video-1'}); }
    if (calls.length===3) return Response.json({items:[{id:'video-1',snippet:{channelId:'channel-1',title:'Exact title',description:'Exact caption'},status:{privacyStatus:'private',uploadStatus:'processed',selfDeclaredMadeForKids:false,containsSyntheticMedia:true},paidProductPlacementDetails:{hasPaidProductPlacement:false},processingDetails:{processingStatus:'succeeded'}}]});
    if (calls.length===4) return Response.json({id:'video-1',status:{privacyStatus:'public'}});
    return Response.json({items:[{id:'video-1',snippet:{channelId:'channel-1',title:'Exact title',description:'Exact caption'},status:{privacyStatus:'public',uploadStatus:'processed',selfDeclaredMadeForKids:false,containsSyntheticMedia:true},paidProductPlacementDetails:{hasPaidProductPlacement:false}}]});
  };
  const r=await mod.publishYouTube(http,{accessToken:'secret'},c);
  assert.equal(r.state,'published'); assert.equal(r.id,'video-1');
  const metadata=JSON.parse(calls[0].init.body); assert.equal(metadata.status.privacyStatus,'private'); assert.equal(metadata.status.containsSyntheticMedia,true);
  assert.equal(calls[1].init.method,'PUT'); assert.equal(Buffer.from(calls[1].init.body).toString(),'video');
  assert.ok(!JSON.stringify(saved).includes('secret'));
});
test('a hostile resumable upload Location cannot receive a credential or media bytes',async () => {
  assert.equal(typeof mod.publishYouTube,'function'); let calls=0;
  await assert.rejects(mod.publishYouTube(async () => {calls++;return new Response(null,{status:200,headers:{location:'https://evil.test/upload'}});},{accessToken:'secret'},context()));
  assert.equal(calls,1);
});
test('resumed YouTube upload queries the saved session instead of creating another video',async () => {
  assert.equal(typeof mod.publishYouTube,'function'); const c=context(); c.resume=true; c.job.destinations.youtube.transport={session:'https://www.googleapis.com/upload/youtube/v3/videos?upload_id=session'};
  let calls=0;const r=await mod.publishYouTube(async (u,init) => {calls++;
    if(calls===1){assert.equal(init.method,'PUT');assert.equal(init.headers['content-range'],'bytes */5');return new Response(null,{status:308,headers:{range:'bytes=0-1'}});}
    if(calls===2){assert.equal(init.method,'PUT');assert.equal(init.headers['content-range'],'bytes 2-4/5');assert.equal(Buffer.from(init.body).toString(),'deo');return Response.json({id:'video-1'});}
    return Response.json({items:[{id:'video-1',status:{uploadStatus:'uploaded'},processingDetails:{processingStatus:'processing'}}]});
  },{accessToken:'secret'},c);
  assert.equal(r.state,'processing'); assert.equal(calls,3);
});
test('unsupported exact Meta covers/disclosures fail before any upload',async () => {
  assert.equal(typeof mod.publishMeta,'function'); const c=context('facebook'); c.cover=Buffer.from('cover'); let calls=0;
  const r=await mod.publishMeta(async()=>{calls++;throw Error();},{accessToken:'secret'},c,{clientId:'app',graphVersion:'v27.0',expectedAccountId:'123'});
  assert.equal(r.state,'blocked');assert.equal(calls,0);
});
test('terminal YouTube rejection is failed rather than indefinitely processing',async()=>{
  const c=context();c.resume=true;c.job.destinations.youtube.transport={videoId:'video-1'};
  const result=await mod.publishYouTube(async()=>Response.json({items:[{id:'video-1',status:{uploadStatus:'rejected'},processingDetails:{processingStatus:'failed'}}]}),{accessToken:'secret'},c);
  assert.equal(result.state,'failed');
});
test('read-only YouTube reconciliation refuses contradictory approved disclosures',async()=>{
  const c=context();c.job.destinations.youtube.transport={videoId:'video-1'};
  const result=await mod.reconcileYouTube(async()=>Response.json({items:[{id:'video-1',snippet:{channelId:'channel-1',title:'Exact title',description:'Exact caption'},status:{privacyStatus:'public',uploadStatus:'processed',selfDeclaredMadeForKids:true,containsSyntheticMedia:false},paidProductPlacementDetails:{hasPaidProductPlacement:true}}]}),{accessToken:'secret'},c.job);
  assert.equal(result.state,'needs-reconciliation');
});
test('Instagram resumes a saved container when the binary submission never started',async()=>{
  const c=context('instagram');c.resume=true;c.job.package.disclosures.synthetic=false;c.job.destinations.instagram.transport={containerId:'container-1'};
  let binary=0;const http=async(u,init)=>{
    if(u.includes('/me/accounts'))return Response.json({data:[{id:'page',access_token:'page-secret',tasks:['CREATE_CONTENT'],instagram_business_account:{id:'123',username:'actual',account_type:'BUSINESS'}}]});
    if(u.includes('/me/permissions'))return Response.json({data:[]});
    if(u.includes('rupload.facebook.com')){binary++;assert.equal(init.headers.offset,'0');return Response.json({success:true});}
    return Response.json({status_code:'IN_PROGRESS'});
  };
  const r=await mod.publishMeta(http,{accessToken:'secret'},c,{clientId:'app',graphVersion:'v27.0',expectedAccountId:'123'});assert.equal(binary,1);assert.equal(r.state,'processing');
});
test('Meta exact identity lookup follows provider cursors beyond the first response',async()=>{
  const {metaAccount}=load('src/main/socialProviders/meta.ts');let pages=0;
  const http=async u=>{if(u.includes('/me/permissions'))return Response.json({data:[]});pages++;return pages===1?Response.json({data:[],paging:{next:'https://graph.facebook.com/irrelevant',cursors:{after:'next-cursor'}}}):Response.json({data:[{id:'expected',name:'Actual Page',access_token:'page-secret',tasks:['CREATE_CONTENT']}]});};
  const r=await metaAccount(http,'facebook',{accessToken:'secret'},'expected',{clientId:'app',graphVersion:'v27.0',expectedAccountId:'expected'});assert.equal(r.identity.platformId,'expected');assert.equal(pages,2);
});
