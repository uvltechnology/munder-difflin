const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs'); const path = require('node:path'); const load = require('./load-ts.cjs');
const mod = fs.existsSync(path.join(__dirname, '../src/main/socialIpc.ts')) ? load('src/main/socialIpc.ts') : {};
function fixture() {
  assert.equal(typeof mod.createSocialHandlers,'function','trusted owner social IPC must exist');
  let calls = 0;
  const routes = mod.createSocialHandlers({ trusted: c => c.senderId === 1 && c.mainFrame && c.url === 'file:///app/index.html',
    list: () => { calls++; return [{provider:'youtube',connectionState:'not-connected',canPublishPublicly:false,blockers:[]}]; },
    setup: async () => { calls++; return {hasClientSecret:true}; }, connect: async () => { calls++; return {setupRequired:['Desktop OAuth client ID']}; },
    test: async () => { calls++; return {connectionState:'needs-reconnection'}; }, disconnect: async () => { calls++; return {}; }, cancelLogin: () => { calls++; } });
  return { routes, count: () => calls, ctx: {senderId:1,mainFrame:true,url:'file:///app/index.html'} };
}
test('all owner social operations reject foreign windows, subframes and origins before side effects', async () => {
  const {routes,count,ctx} = fixture();
  for (const bad of [{...ctx,senderId:2},{...ctx,mainFrame:false},{...ctx,url:'https://evil.test/'}]) {
    for (const op of ['list','setup','connect','test','disconnect','cancelLogin']) await assert.rejects(routes.invoke(bad,op,{provider:'youtube'}),/Owner/);
  }
  assert.equal(count(),0);
});
test('invalid providers and unknown/token getter routes are rejected', async () => {
  const {routes,ctx,count} = fixture(); await assert.rejects(routes.invoke(ctx,'connect',{provider:'evil'}));
  await assert.rejects(routes.invoke(ctx,'getToken',{provider:'youtube'})); assert.equal(count(),0);
});
test('official authorization URL validation rejects userinfo, alternate ports and lookalike hosts', () => {
  fixture();
  assert.equal(mod.safeSocialAuthorizationUrl('youtube','https://accounts.google.com/o/oauth2/v2/auth?state=x'),true);
  for (const u of ['https://accounts.google.com.evil.test/o/oauth2/v2/auth','https://evil@accounts.google.com/o/oauth2/v2/auth','https://accounts.google.com:123/o/oauth2/v2/auth','http://accounts.google.com/o/oauth2/v2/auth']) assert.equal(mod.safeSocialAuthorizationUrl('youtube',u),false);
});
test('authorized owner receives sanitized connection results and can cancel login', async () => {
  const {routes,ctx,count} = fixture(); assert.equal((await routes.invoke(ctx,'list')).length,1);
  await routes.invoke(ctx,'cancelLogin',{provider:'youtube'}); assert.equal(count(),2);
});
