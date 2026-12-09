const test=require('node:test'),assert=require('node:assert/strict'),load=require('./load-ts.cjs');
test('client display uses the Meta name and preserves an ID fallback',()=>{
  const {salesClientLabel}=load('src/shared/salesInbox.ts');assert.equal(typeof salesClientLabel,'function');
  assert.equal(salesClientLabel({psid:'123',clientName:'Ana Reyes'}),'Ana Reyes');assert.equal(salesClientLabel({psid:'123',clientName:''}),'Client 123');assert.equal(salesClientLabel({psid:'123'}),'Client 123');
});
test('desktop transport keeps bounded names in queue and detail; old servers still load',async()=>{
  const {SalesServerClient}=load('src/main/salesServerClient.ts');let row={psid:'123',clientName:'Ana Reyes',role:'inquiries',owner:'ai',state:'waiting',version:1,client_at:1,updated_at:1,due_at:1,reason:'',review_required:0,lastMessage:'Hi',lastMessageAt:1,lastInboundSeq:1,seenInboundSeq:0,unread:1};
  const client=new SalesServerClient({get:()=>'a'.repeat(64),set(){},clear(){},fetcher:async url=>Response.json(new URL(url).pathname.endsWith('/123')?{conversation:row,messages:[],nextMessageCursor:null,draft:'',receipts:[],unresolvedAttempt:null}:{conversations:[row],total:1,nextCursor:null,serverNow:1})});
  assert.equal((await client.queue('inquiries')).conversations[0].clientName,'Ana Reyes');assert.equal((await client.detail('inquiries','123')).conversation.clientName,'Ana Reyes');
  row={...row,clientName:'a'.repeat(201)};await assert.rejects(client.queue('inquiries'),/text/i);delete row.clientName;assert.equal((await client.queue('inquiries')).conversations[0].clientName,'');
});
