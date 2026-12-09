const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const load=require('./load-ts.cjs');
test('retired social API routes never dispatch provider writes, even with a valid worker capability',async t=>{
  const {IntegrationBroker}=load('src/main/integrationBroker.ts');const received=[];
  const broker=new IntegrationBroker({getRecord:()=>undefined,getSecret:()=>undefined,social:async(id,route,body)=>{received.push({id,route,body});return{status:id==='registered-lichty'?200:403,body:{ok:id==='registered-lichty'}};}});
  await broker.start();t.after(()=>broker.stop());
  const other=broker.grant('other-worker',[]),lichty=broker.grant('registered-lichty',[]);
  const request=token=>fetch(`${broker.url()}/social/publish`,{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify({jobId:'job',actorId:'registered-lichty'})});
  assert.equal((await request(other)).status,404);assert.equal((await request(lichty)).status,404);assert.equal(received.length,0);
  assert.equal((await fetch(`${broker.url()}/social/resume`,{method:'POST',headers:{authorization:`Bearer ${lichty}`,'content-type':'application/json'},body:'{"jobId":"job"}'})).status,404);
  assert.equal((await fetch(`${broker.url()}/social/setup`,{headers:{authorization:`Bearer ${lichty}`}})).status,404);
  assert.equal((await fetch(`${broker.url()}/social/publish`,{method:'POST',body:'{}'})).status,401);
});
test('social secrets stay encrypted, account-bound and unavailable as env/http secrets',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'social-secrets-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const {createKeyCipher}=load('src/core/secrets.ts');const {createSealedStore}=load('src/main/sealedStore.ts');const {socialSecretStore}=load('src/main/socialSecrets.ts');
  const cipher=createKeyCipher(Buffer.alloc(32,9));const file=path.join(root,'secrets.json');
  const sealed=createSealedStore({secretsFile:file,keyFile:path.join(root,'key'),cipher:()=>cipher});const social=socialSecretStore(sealed);
  social.set('youtube','channel-1',{accessToken:'ACCESS_SENTINEL',refreshToken:'REFRESH_SENTINEL'});
  assert.equal(social.get('youtube','channel-1').accessToken,'ACCESS_SENTINEL');assert.equal(social.get('facebook','channel-1'),undefined);assert.equal(social.get('youtube','other'),undefined);
  assert.equal(sealed.get('social:youtube:channel-1',{kind:'env'}),undefined);assert.equal(sealed.get('social:youtube:channel-1',{kind:'http',url:'https://www.googleapis.com'}),undefined);
  assert.ok(!fs.readFileSync(file,'utf8').includes('SENTINEL'));
});
test('one-shot social timers survive unrelated Triggers rearming and stop when cleared',()=>{
  const {createMissionScheduler}=load('src/main/automationArming.ts');let now=1000,run=0;const pending=new Map();let n=0;
  const clock={now:()=>now,setTimeout:(fn,ms)=>{const id=++n;pending.set(id,{fn,ms});return id;},setInterval:()=>++n,clearTimeout:id=>pending.delete(id),clearInterval:()=>{}};
  const scheduler=createMissionScheduler({readMissions:()=>[],fire:()=>{},armHeartbeat:()=>{},clock});
  scheduler.armOneShot('social:job',2000,()=>run++);scheduler.sync();assert.equal(pending.size,1);now=2000;[...pending.values()][0].fn();assert.equal(run,1);scheduler.sync();assert.equal(scheduler.timers.size,0);
  scheduler.armOneShot('social:next',3000,()=>run++);scheduler.clear();assert.equal(pending.size,0);
});
test('changing OAuth clients never reuses the previous client secret',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'social-client-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const {setSecretCipher,createKeyCipher}=load('src/core/secrets.ts');setSecretCipher(createKeyCipher(Buffer.alloc(32,4)));t.after(()=>setSecretCipher(null));
  const {createSocialRuntime}=load('src/main/socialRuntime.ts');const r=createSocialRuntime({dataDir:root,officeRoot:()=>null,openExternal:async()=>{throw Error('must not open');}});
  assert.equal((await r.setup('youtube',{clientId:'client-A',expectedAccountId:'channel',clientSecret:'SECRET_A'})).hasClientSecret,true);
  assert.equal((await r.setup('youtube',{clientId:'client-B',expectedAccountId:'channel'})).hasClientSecret,false);r.close();
});
