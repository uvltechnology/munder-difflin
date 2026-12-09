const test=require('node:test'),assert=require('node:assert/strict'),load=require('./load-ts.cjs');
test('TikTok API status stays independent of browser and preserves last verified identity on a desktop read failure',()=>{
 const {tiktokServerIndicator}=load('src/renderer/src/components/tiktokServerStatus.ts'),status={state:'authorized',account:{id:'-ownedAccount',username:'logicatechnology',name:'Logica'},checkedAt:1800000000000,postingReady:true,property:{url:'https://sales.logicatechnology.com/marketing-media/',verified:true,checkedAt:1800000000000},blocker:'Ready'};
 const ready=tiktokServerIndicator(status,true);assert.equal(ready.transport.label,'Connected');assert.equal(ready.account.identity,'@logicatechnology');assert.equal(ready.access.tone,'online');assert.equal(ready.readyToPost,false);
 const historical=tiktokServerIndicator(status,false);assert.equal(historical.account.historical,true);assert.equal(historical.account.identity,'@logicatechnology');assert.equal(historical.lastVerified.checkedAt,ready.lastVerified.checkedAt);assert.equal(historical.access.tone,'attention');
 const setup=tiktokServerIndicator({...status,postingReady:false},true);assert.equal(setup.transport.label,'Connected');assert.equal(setup.account.label,'Verified account');assert.equal(setup.access.tone,'attention');
});
