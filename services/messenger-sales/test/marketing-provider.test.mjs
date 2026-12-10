import test from 'node:test';import assert from 'node:assert/strict';
const mod=await import('../src/marketing-providers.mjs').catch(()=>({}));
function context(provider='facebook',media=[]){let saved={};return {job:{id:'job',package:{caption:'Exact caption',media,aiGenerated:false}},destination:{provider,accountId:provider==='facebook'?'999':'888',format:'feed'},cfg:{pageId:'999',pageToken:'private-page-token',graphVersion:'v27.0'},guard(){},checkpoint(p){Object.assign(saved,p);},get saved(){return saved;},media:{read:()=>Buffer.from('jpeg'),grant:()=>({url:'https://sales.example.test/marketing-media/'+'a'.repeat(64)})}};}
function make(fetcher){assert.equal(typeof mod.createMarketingProviders,'function','Meta publishing adapter must exist');return mod.createMarketingProviders({fetcher,checkAccounts:async()=>({facebook:{id:'999',postingPermission:true},instagram:{id:'888',postingPermission:true}}),now:()=>1800000000000});}
test('Facebook text publication uses exact account/caption and requires readback receipt',async()=>{const calls=[];const p=make(async(url,opts)=>{calls.push({url,opts});if(opts.method==='POST')return Response.json({id:'999_123'});return Response.json({id:'999_123',from:{id:'999'},message:'Exact caption',is_published:true,permalink_url:'https://www.facebook.com/999/posts/123',created_time:'2027-01-15T08:00:00Z'});});const c=context();const result=await p.publish(c);assert.equal(result.id,'999_123');assert.equal(c.saved.id,'999_123');assert.equal(calls.filter(c=>c.opts.method==='POST').length,1);assert.equal(new URL(calls[0].url).pathname,'/v27.0/999/feed');assert.equal(calls[0].opts.body.get('message'),'Exact caption');});
test('Instagram image polls its container and cannot publish before FINISHED',async()=>{let writes=0,ready=false;const p=make(async(url,opts)=>{const u=new URL(url);if(opts.method==='POST'){writes++;if(u.pathname.endsWith('/media'))return Response.json({id:'444'});return Response.json({id:'555'});}if(u.pathname.endsWith('/444'))return Response.json({status_code:ready?'FINISHED':'IN_PROGRESS'});return Response.json({id:'555',owner:{id:'888'},caption:'Exact caption',permalink:'https://www.instagram.com/p/Verified/',timestamp:'2027-01-15T08:00:00Z'});});const c=context('instagram',[{id:'a'.repeat(64),mime:'image/jpeg',bytes:100,width:1000,height:1000}]);assert.equal(await p.publish(c),null);assert.equal(writes,1);ready=true;assert.equal((await p.publish(c)).id,'555');assert.equal(writes,2);});
test('ambiguous publish response is held and explicit account mismatch prevents writes',async()=>{let writes=0;const p=make(async()=>{writes++;return new Response('',{status:503});});const c=context();await assert.rejects(p.publish(c),e=>e.uncertain===true);assert.equal(c.saved.intent,'publish');await assert.rejects(p.publish(c),/uncertain|reconcil/i);assert.equal(writes,1);const bad=context();bad.destination.accountId='123';await assert.rejects(p.publish(bad),/account|identity/i);assert.equal(writes,1);});
test('carousel preserves ordered unpublished photo IDs and refuses a hostile receipt URL',async()=>{const attached=[];let n=0;const p=make(async(url,opts)=>{if(opts.method==='POST'&&url.endsWith('/photos')){assert.equal(opts.body.get('published'),'false');return Response.json({id:String(++n)});}if(opts.method==='POST'){attached.push(JSON.parse(opts.body.get('attached_media')));return Response.json({id:'999_123'});}return Response.json({id:'999_123',from:{id:'999'},message:'Exact caption',is_published:true,permalink_url:'https://evil.test/post'});});const c=context('facebook',[{id:'a'.repeat(64),mime:'image/jpeg',bytes:100},{id:'b'.repeat(64),mime:'image/jpeg',bytes:100}]);await assert.rejects(p.publish(c),/receipt|permalink/i);assert.deepEqual(attached,[[{media_fbid:'1'},{media_fbid:'2'}]]);});
test('Facebook Reel checkpoints ID and upload before finish and verifies the visible publication',async()=>{const phases=[];const p=make(async(url,opts)=>{if(opts.method==='POST'){if(url.includes('rupload.facebook.com')){assert.equal(opts.headers.file_size,'4');phases.push('upload');return Response.json({success:true});}phases.push(opts.body.get('upload_phase'));return Response.json(opts.body.get('upload_phase')==='start'?{video_id:'123',upload_url:'https://evil.test/ignored'}:{success:true});}return Response.json(url.includes('fields=status')?{status:{video_status:'ready'}}:{id:'123',from:{id:'999'},description:'Exact caption',published:true,permalink_url:'https://www.facebook.com/reel/123/'});});const c=context('facebook',[{id:'a'.repeat(64),mime:'video/mp4',bytes:4}]);c.destination.format='reel';assert.equal((await p.publish(c)).id,'123');assert.deepEqual(phases,['start','upload','finish']);assert.equal(c.saved.videoId,'123');assert.equal(c.saved.uploaded,true);});
test('Instagram carousel creates children in order and publishes only its parent',async()=>{const writes=[];let n=0;const p=make(async(url,opts)=>{if(opts.method==='POST'){writes.push(Object.fromEntries(opts.body));return Response.json({id:String(++n)});}if(url.includes('status_code'))return Response.json({status_code:'FINISHED'});return Response.json({id:'4',owner:{id:'888'},caption:'Exact caption',permalink:'https://www.instagram.com/p/Carousel/'});});const c=context('instagram',[{id:'a'.repeat(64),mime:'image/jpeg',bytes:100,width:1000,height:1000},{id:'b'.repeat(64),mime:'image/jpeg',bytes:100,width:1000,height:1000}]);assert.equal((await p.publish(c)).id,'4');assert.equal(writes[2].children,'1,2');assert.equal(writes[2].media_type,'CAROUSEL');assert.equal(writes[3].creation_id,'3');});

test('Facebook finishes an uploaded Reel while processing has not yet started',async()=>{
 let finish=0;const p=make(async(url,opts)=>{if(opts.method==='POST'){if(url.includes('rupload.facebook.com'))return Response.json({success:true});if(opts.body.get('upload_phase')==='start')return Response.json({video_id:'123'});finish++;return Response.json({success:true});}return Response.json(url.includes('fields=status')?{status:{video_status:'processing',uploading_phase:{status:'complete'},processing_phase:{status:'not_started'},publishing_phase:{status:'not_started'}}}:{id:'123',from:{id:'999'},description:'Exact caption',published:true,permalink_url:'https://www.facebook.com/reel/123/'});});
 const c=context('facebook',[{id:'a'.repeat(64),mime:'video/mp4',bytes:4}]);c.destination.format='reel';
 assert.equal((await p.publish(c))?.id,'123');assert.equal(finish,1);
});

test('Facebook relative receipt paths become pinned HTTPS permalinks and external network paths are rejected',async()=>{
 const c=context('facebook',[{mime:'video/mp4'}]);c.destination.format='reel';c.checkpoint({id:'123'});
 let link='/reel/123/';const p=make(async()=>Response.json({id:'123',from:{id:'999'},description:'Exact caption',published:true,permalink_url:link}));
 assert.equal((await p.reconcile(c)).url,'https://www.facebook.com/reel/123/');
 link='//evil.test/reel/123';await assert.rejects(p.reconcile(c),/URL|permalink|trusted/i);
});

// LVO-83: Instagram AI info label. All HTTP is a local fake; nothing here reaches Meta.
function igFetcher(writes,{reelId='555'}={}){let n=0;return async(url,opts)=>{if(opts.method==='POST'){writes.push({path:new URL(url).pathname,body:Object.fromEntries(opts.body)});return Response.json({id:String(++n)});}if(url.includes('status_code'))return Response.json({status_code:'FINISHED'});return Response.json({id:reelId,owner:{id:'888'},caption:'Exact caption',permalink:'https://www.instagram.com/reel/Verified/',timestamp:'2027-01-15T08:00:00Z'});};}
function igReel(aiGenerated){const c=context('instagram',[{id:'a'.repeat(64),mime:'video/mp4',bytes:4}]);c.destination.format='reel';if(aiGenerated!==undefined)c.job.package.aiGenerated=aiGenerated;return c;}
function igCarousel(aiGenerated){const img=ch=>({id:ch.repeat(64),mime:'image/jpeg',bytes:100,width:1000,height:1000});const c=context('instagram',[img('a'),img('b')]);c.job.package.aiGenerated=aiGenerated;return c;}

test('Instagram Reel container carries is_ai_generated=true only when the package is AI-generated',async()=>{
 const writes=[];const c=igReel(true);await make(igFetcher(writes,{reelId:'3'})).publish(c);
 assert.equal(writes[0].path,'/v27.0/888/media');
 assert.deepEqual(writes[0].body,{caption:'Exact caption',is_ai_generated:'true',video_url:'https://sales.example.test/marketing-media/'+'a'.repeat(64),media_type:'REELS',share_to_feed:'true'});
 assert.equal(writes[1].path,'/v27.0/888/media_publish');assert.equal('is_ai_generated' in writes[1].body,false);
});
test('Instagram Reel container payload is unchanged when the package is not AI-generated',async()=>{
 for(const flag of [false,undefined,'true',1,null]){const writes=[];const c=igReel(flag);if(flag===undefined)delete c.job.package.aiGenerated;await make(igFetcher(writes,{reelId:'3'})).publish(c);
  assert.deepEqual(Object.keys(writes[0].body).sort(),['caption','media_type','share_to_feed','video_url'],'flag '+String(flag));}
});
test('Instagram image container also carries the label when AI-generated',async()=>{
 const writes=[];const c=context('instagram',[{id:'a'.repeat(64),mime:'image/jpeg',bytes:100,width:1000,height:1000}]);c.job.package.aiGenerated=true;await make(igFetcher(writes,{reelId:'2'})).publish(c);
 assert.equal(writes[0].body.is_ai_generated,'true');assert.equal(writes[0].body.image_url.startsWith('https://sales.example.test/'),true);
});
test('Instagram carousel puts the label on the parent container only, never on children',async()=>{
 const on=[];await make(igFetcher(on,{reelId:'4'})).publish(igCarousel(true));
 assert.equal(on[0].body.is_carousel_item,'true');assert.equal(on[1].body.is_carousel_item,'true');
 assert.equal('is_ai_generated' in on[0].body,false);assert.equal('is_ai_generated' in on[1].body,false);
 assert.equal(on[2].body.media_type,'CAROUSEL');assert.equal(on[2].body.is_ai_generated,'true');
 const off=[];await make(igFetcher(off,{reelId:'4'})).publish(igCarousel(false));
 assert.equal(off.some(w=>'is_ai_generated' in w.body),false);
});
test('Facebook Reel label behaviour is unchanged (explicit true/false on finish)',async()=>{
 for(const flag of [true,false]){let finish;const p=make(async(url,opts)=>{if(opts.method==='POST'){if(url.includes('rupload.facebook.com'))return Response.json({success:true});if(opts.body.get('upload_phase')==='start')return Response.json({video_id:'123'});finish=Object.fromEntries(opts.body);return Response.json({success:true});}return Response.json(url.includes('fields=status')?{status:{video_status:'ready'}}:{id:'123',from:{id:'999'},description:'Exact caption',published:true,permalink_url:'https://www.facebook.com/reel/123/'});});
  const c=context('facebook',[{id:'a'.repeat(64),mime:'video/mp4',bytes:4}]);c.destination.format='reel';c.job.package.aiGenerated=flag;await p.publish(c);assert.equal(finish.is_ai_generated,String(flag));}
});
