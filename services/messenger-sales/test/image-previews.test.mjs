import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {parseEvents} from '../src/protocol.mjs';import {SalesStore} from '../src/store.mjs';
const NOW=1_800_000_000_000,url='https://scontent.xx.fbcdn.net/private-image.jpg?sig=example';
const batch=attachments=>({object:'page',entry:[{id:'999',messaging:[{sender:{id:'123'},recipient:{id:'999'},timestamp:NOW,message:{mid:'m1',attachments}}]}]});
test('only bounded image attachments on Meta CDN HTTPS hosts become preview URLs',()=>{
 const attachments=[{type:'image',payload:{url}},{type:'file',payload:{url}},{type:'image',payload:{url:'https://fbcdn.net.evil.test/a.png'}},{type:'image',payload:{url:'http://scontent.xx.fbcdn.net/a.png'}},{type:'image',payload:{url:'https://user:secret@scontent.xx.fbcdn.net/a.png'}},{type:'image',payload:{url:'https://127.0.0.1/a.png'}}];
 const [event]=parseEvents(batch(attachments),'999',NOW);assert.deepEqual(event.imageUrls,[url]);assert.equal(event.attachment,true);
 assert.equal(parseEvents(batch(Array.from({length:30},()=>attachments[0])),'999',NOW)[0].imageUrls.length,10);
});
test('previews persist through history and restart but expire with retained message content',t=>{
 const dir=mkdtempSync(join(tmpdir(),'sales-images-'));let store=new SalesStore(join(dir,'db'));t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 store.ingest(parseEvents(batch([{type:'image',payload:{url}}]),'999',NOW)[0],300000,NOW);
 assert.deepEqual(store.queueMessages('123').messages[0].imageUrls,[url]);assert.equal(store.conversation('123').review_required,1);assert.equal(store.claim(NOW+400000),null);
 store.close();store=new SalesStore(join(dir,'db'));assert.deepEqual(store.queueMessages('123').messages[0].imageUrls,[url]);store.prune(NOW+31*86400000);assert.deepEqual(store.queueMessages('123').messages[0].imageUrls,[]);
});
