const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const load=require('./load-ts.cjs');
const {youtubeStudioCompatibilityUrl}=load('src/shared/browserSession.ts');
const target='https://studio.youtube.com/?approve_browser_access=true';
const notice=(url='https://studio.youtube.com/',href=target)=>`### Page URL: ${url}\n- generic: Improve your experience\n- generic: You are using an unsupported browser or an old browser version that may cause YouTube Studio to be slow or unreliable.\n- link "Skip to YouTube Studio" [ref=e39] [cursor=pointer]:\n  - /url: ${href}`;

test('Studio compatibility continuation requires its actual exact own link and compatibility page',()=>{
 assert.equal(typeof youtubeStudioCompatibilityUrl,'function');
 assert.equal(youtubeStudioCompatibilityUrl(notice()),target);
 assert.equal(youtubeStudioCompatibilityUrl(notice(undefined,'/?approve_browser_access=true')),target);
 for(const url of ['https://www.youtube.com/','https://studio.youtube.com.evil.example/','http://studio.youtube.com/','https://owner@studio.youtube.com/','https://studio.youtube.com/login','https://studio.youtube.com/channel/UCtest001']) assert.equal(youtubeStudioCompatibilityUrl(notice(url)),undefined,url);
 for(const href of ['https://evil.example/?approve_browser_access=true','https://studio.youtube.com/?approve_browser_access=false',target+'&next=https://evil.example/',target+'&approve_browser_access=false',target+'#other','https://owner@studio.youtube.com/?approve_browser_access=true']) assert.equal(youtubeStudioCompatibilityUrl(notice(undefined,href)),undefined,href);
 assert.equal(youtubeStudioCompatibilityUrl(notice().replace('Skip to YouTube Studio','Sign in')),undefined);
 assert.equal(youtubeStudioCompatibilityUrl(notice().replace('Improve your experience','Other page')),undefined);
 assert.equal(youtubeStudioCompatibilityUrl(notice().replace('You are using an unsupported browser or an old browser version','Some other warning')),undefined);
 assert.equal(youtubeStudioCompatibilityUrl(notice().replace('  - /url:','- /url:')),undefined,'unrelated sibling URL cannot authorize continuation');
});

function fixture(t,mode){
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'youtube-account-'));
 const events=path.join(home,'events.jsonl');
 const {BrowserSession}=load('src/main/browserSession.ts');
 const session=new BrowserSession({launch:()=>({command:process.execPath,args:[path.join(__dirname,'fixtures/youtube-account-mcp.cjs')],cwd:process.cwd(),env:{...process.env,YOUTUBE_MODE:mode,YOUTUBE_EVENTS:events}})});
 t.after(()=>{session.disconnect();fs.rmSync(home,{recursive:true,force:true});});
 return {session,events:()=>fs.existsSync(events)?fs.readFileSync(events,'utf8').trim().split('\n').map(JSON.parse):[]};
}

test('account check follows the exact Studio compatibility link once and identifies the actual channel',async t=>{
 const f=fixture(t,'ok');await f.session.connect('Default');
 const state=await f.session.checkAccount('youtube');
 assert.equal(state.accounts.youtube.state,'signed-in');assert.equal(state.accounts.youtube.name,'Sample Studio');
 assert.deepEqual(state.accounts.youtube.destination,{kind:'channel',identity:'https://www.youtube.com/channel/UCtest001',url:'https://www.youtube.com/channel/UCtest001'});
 const navigation=f.events().filter(e=>e.name==='browser_navigate');
 assert.deepEqual(navigation.map(e=>e.args.url),[target]);
 assert.ok(f.events().every(e=>['browser_tabs','browser_snapshot','browser_navigate'].includes(e.name)),'account checking performs only read/navigation tools');
});

test('missing or foreign compatibility links never navigate or invent a signed-in channel',async t=>{
 for(const mode of ['missing','foreign']){
  const f=fixture(t,mode);await f.session.connect('Default');const state=await f.session.checkAccount('youtube');
  assert.equal(state.accounts.youtube.state,'unknown');assert.equal(state.accounts.youtube.destination,undefined);
  assert.deepEqual(f.events().filter(e=>e.name==='browser_navigate'),[]);
 }
});

test('a failed compatibility continuation is not a successful verification or an automatic retry',async t=>{
 const f=fixture(t,'navigation-error');await f.session.connect('Default');const state=await f.session.checkAccount('youtube');
 assert.equal(state.accounts.youtube.state,'unknown');assert.equal(state.accounts.youtube.destination,undefined);
 assert.equal(f.events().filter(e=>e.name==='browser_navigate').length,1);
});
