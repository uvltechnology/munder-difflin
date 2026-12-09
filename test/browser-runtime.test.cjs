const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {installedBrowserLaunch}=require('./load-ts.cjs')('src/main/browserRuntime.ts');
test('packaged app resolves its own unpacked MCP and never depends on the Codex tools folder',t=>{
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'social-runtime-'));t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
 const appPath=path.join(home,'app.asar');const deps={appPath,node:process.execPath,root:home,output:path.join(home,'output')};
 assert.equal(installedBrowserLaunch(deps,'Default'),null,'a packaged app must report a missing bundled runtime');
 const pkg=path.join(home,'app.asar.unpacked','node_modules','@playwright','mcp');fs.mkdirSync(pkg,{recursive:true});fs.writeFileSync(path.join(pkg,'package.json'),JSON.stringify({name:'@playwright/mcp',version:'0.0.84'}));fs.writeFileSync(path.join(pkg,'cli.js'),'');
 assert.equal(installedBrowserLaunch(deps,'Default'),null,'a missing guard adapter must fail closed');
 fs.writeFileSync(path.join(home,'browser-guarded-mcp.cjs'),'');
 const launch=installedBrowserLaunch(deps,'Default');assert.equal(launch.args[0],path.join(home,'browser-guarded-mcp.cjs'));assert.equal(launch.args[1],path.join(pkg,'cli.js'));assert.ok(!launch.args.includes('--extension'));
 assert.equal(launch.args[launch.args.indexOf('--user-data-dir')+1],path.join(home,'social-browser'));
 assert.ok(launch.args.includes('--headless'));
});

test('managed launch keeps one persistent app profile across visible login and background without extension credentials',()=>{
 const deps={appPath:process.cwd(),node:process.execPath,root:process.cwd(),output:path.join(os.tmpdir(),'logica-data','browser-output'),token:'do-not-forward'};
 const background=installedBrowserLaunch(deps,'Default');
 const visible=installedBrowserLaunch({...deps,visible:true},'Default');
 for(const launch of [background,visible]) {
  assert.equal(launch.args[launch.args.indexOf('--user-data-dir')+1],path.join(os.tmpdir(),'logica-data','social-browser'));
  assert.equal(launch.args[launch.args.indexOf('--browser')+1],'chrome');
  assert.equal(launch.env.PLAYWRIGHT_MCP_EXTENSION_TOKEN,undefined);
  for(const forbidden of ['--extension','--profile-dir-name','--cdp-endpoint','--no-sandbox','--ignore-https-errors']) assert.ok(!launch.args.includes(forbidden),forbidden);
 }
 assert.ok(background.args.includes('--headless'));
 assert.ok(!visible.args.includes('--headless'));
});
test('development uses the pinned app dependency before any legacy development fallback',()=>{
 const launch=installedBrowserLaunch({appPath:process.cwd(),node:process.execPath,root:process.cwd(),output:os.tmpdir()},'Default');
 assert.equal(launch.args[0],path.join(process.cwd(),'resources','browser-guarded-mcp.cjs'));
 assert.equal(launch.args[1],path.join(process.cwd(),'node_modules','@playwright','mcp','cli.js'));
 assert.equal(require('../package.json').dependencies['@playwright/mcp'],'0.0.84');
});

test('queued owner recovery keeps the displayed prompt revision rather than adopting its replacement',async t=>{
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'social-runtime-cancel-'));
 const {createBrowserRuntime}=require('./load-ts.cjs')('src/main/browserRuntime.ts');
 const runtime=createBrowserRuntime({dataDir:home,appPath:process.cwd(),node:()=>process.execPath,root:()=>home});
 t.after(async()=>{await runtime.dispose();fs.rmSync(home,{recursive:true,force:true});});
 let release,entered;
 const gate=new Promise(resolve=>{release=resolve;});
 const started=new Promise(resolve=>{entered=resolve;});
 runtime.session.shutdown=async()=>{entered();await gate;};
 let currentRevision='displayed-A';const sent=[];
 runtime.session.cancelPendingModal=async revision=>{
  sent.push(revision);
  if(revision!==currentRevision)throw new Error('The browser prompt changed');
  throw new Error('Unexpected clearing of replacement prompt');
 };
 const previous=runtime.close();await started;
 const cancellation=assert.rejects(runtime.cancelPending('displayed-A'),/prompt changed/);
 currentRevision='replacement-B';release();await previous;await cancellation;
 assert.deepEqual(sent,['displayed-A']);
});
