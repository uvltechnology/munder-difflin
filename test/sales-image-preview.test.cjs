const test=require('node:test'),assert=require('node:assert/strict'),load=require('./load-ts.cjs');
test('native message DTO rejects unsafe remote image destinations and keeps legacy messages',async()=>{
 const {SalesServerClient}=load('src/main/salesServerClient.ts');const c={psid:'123',role:'inquiries',state:'attention',owner:'ai',version:1,client_at:1,updated_at:1,due_at:1,reason:'Review attachment',review_required:1,lastMessage:'Image',lastMessageAt:1,lastInboundSeq:1,seenInboundSeq:0,unread:1};
 let imageUrls=['https://scontent.xx.fbcdn.net/photo.jpg'];const client=new SalesServerClient({get:()=>'a'.repeat(64),set(){},clear(){},fetcher:async()=>Response.json({conversation:c,messages:[{mid:'m1',direction:'in',text:'',at:1,attachment:1,delivery_seq:1,seen:0,imageUrls}],draft:'',receipts:[],unresolvedAttempt:null,nextMessageCursor:null})});
 assert.deepEqual((await client.detail('inquiries','123')).messages[0].imageUrls,imageUrls);
 imageUrls=['https://127.0.0.1/private'];await assert.rejects(client.detail('inquiries','123'),/image/i);
 imageUrls=undefined;assert.deepEqual((await client.detail('inquiries','123')).messages[0].imageUrls,[]);
});
