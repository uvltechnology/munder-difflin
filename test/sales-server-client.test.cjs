const test=require('node:test');const assert=require('node:assert/strict');const load=require('./load-ts.cjs');
test('detail opts into a minimal authorized handoff and validates the destination role',async()=>{
  const {SalesServerClient}=load('src/main/salesServerClient.ts');let result={movedToRole:'quotes'};const client=new SalesServerClient({get:()=> 'private',set(){},clear(){},fetcher:async url=>{assert.match(String(url),/handoff=1/);return Response.json(result);}});
  assert.deepEqual(await client.detail('inquiries','123'),{movedToRole:'quotes'});result={movedToRole:'admin'};await assert.rejects(client.detail('inquiries','123'),/role/i);
});
test('desktop transport pins origin, keeps credential outside renderer and refuses redirects/large payloads',async()=>{
  const {SalesServerClient}=load('src/main/salesServerClient.ts');let secret,mode='pair';const calls=[];
  const client=new SalesServerClient({get:()=>secret,set:v=>{secret=v;},clear:()=>{secret=undefined;},fetcher:async(url,options)=>{calls.push({url,options});if(mode==='redirect')return new Response('',{status:302});if(mode==='large')return new Response(' '.repeat(1048577));return Response.json(mode==='pair'?{token:'a'.repeat(64),deviceId:'b'.repeat(24),expires:1000}:{roles:['inquiries'],unread:{inquiries:2},mode:'draft',ready:true,serverNow:1000});}});
  const result=await client.pair('c'.repeat(24));assert.equal(secret,'a'.repeat(64));assert.doesNotMatch(JSON.stringify(result),/a{64}/);
  mode='status';assert.equal((await client.status()).unread.inquiries,2);assert.ok(calls.every(c=>c.url.startsWith('https://sales.logicatechnology.com/api/desktop/')));assert.equal(calls.at(-1).options.redirect,'error');
  assert.throws(()=>client.queue('other'),/role/i);mode='redirect';await assert.rejects(client.status());mode='large';await assert.rejects(client.status(),/large/i);
  await client.disconnect();assert.equal(secret,undefined);
});

test('the server pending-reply projection survives transport and rejects malformed flags',async()=>{
 const {SalesServerClient}=load('src/main/salesServerClient.ts');let pending=false;const c={psid:'123',clientName:'Client',role:'inquiries',state:'human',owner:'human',version:1,client_at:1000,updated_at:2000,due_at:3000,reason:'',review_required:1,lastMessage:'Thank u',lastMessageAt:2000,lastInboundSeq:3,seenInboundSeq:3,unread:0};
 const client=new SalesServerClient({get:()=> 'private',set(){},clear(){},fetcher:async()=>Response.json({conversations:[{...c,pendingClientReply:pending}],total:1,nextCursor:null,serverNow:4000})});
 assert.equal((await client.queue('inquiries')).conversations[0].pendingClientReply,false);pending='false';await assert.rejects(client.queue('inquiries'),/pending|response/i);
});
