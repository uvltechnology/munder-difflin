import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SalesConfig } from './config.mjs';
import {MetaAccounts} from './metaAccounts.mjs';
import {TikTokConnection,tiktokRouter} from './tiktok-connection.mjs';
import {createTikTokPublisher} from './tiktok-publishing.mjs';
import {MarketingStore} from './marketing-store.mjs';
import {MarketingMedia} from './marketing-media.mjs';
import {MarketingAccess} from './marketing-access.mjs';
import {marketingRouter} from './marketing-http.mjs';
import {MarketingWorker} from './marketing-worker.mjs';
import {createMarketingProviders} from './marketing-providers.mjs';
import { SalesStore } from './store.mjs';
import { SalesWorker } from './worker.mjs';
import { createProviders } from './providers.mjs';
import { DesktopAccess } from './desktop-access.mjs';
import { ClientNames } from './clientNames.mjs';
import { BODY_LIMIT,ID,challenge,parseEvents,sameSecret,verifySignature } from './protocol.mjs';

const publicDir=fileURLToPath(new URL('../public/',import.meta.url));
const staticFiles={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/marketing.js':['marketing.js','text/javascript; charset=utf-8'],'/tiktok.js':['tiktok.js','text/javascript; charset=utf-8'],'/styles.css':['styles.css','text/css; charset=utf-8']};
function headers(res){res.setHeader('cache-control','no-store');res.setHeader('x-content-type-options','nosniff');res.setHeader('referrer-policy','no-referrer');res.setHeader('content-security-policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' https://*.fbcdn.net https://*.fbsbx.com data:; media-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");}
function reply(res,status,value,type='application/json; charset=utf-8') {if(res.headersSent)return;headers(res);res.writeHead(status,{'content-type':type});res.end(type.startsWith('application/json')?JSON.stringify(value):value);}
function fail(status,message){const error=new Error(message);error.status=status;return error;}
async function body(req,max=BODY_LIMIT){
  const chunks=[];let size=0;const timeout=setTimeout(()=>req.destroy(new Error('Request body timed out')),10000);timeout.unref();
  try{for await(const chunk of req){size+=chunk.length;if(size>max)throw fail(413,'Request too large');chunks.push(chunk);}return Buffer.concat(chunks);}finally{clearTimeout(timeout);}
}
async function jsonBody(req){if(!String(req.headers['content-type']??'').startsWith('application/json'))throw fail(415,'Use application/json');try{return JSON.parse((await body(req)).toString('utf8'));}catch(e){if(e.status)throw e;throw fail(400,'Invalid JSON');}}

export function createSalesApp({dataDir,adminToken,origin,providers,marketingProvider,tiktokFetcher,now=Date.now,timers=true}){
  if(typeof adminToken!=='string'||adminToken.length<32)throw new Error('A private admin token of at least 32 characters is required');
  const parsed=new URL(origin);if(parsed.origin!==origin||parsed.username||parsed.password||(parsed.protocol!=='https:'&&!(parsed.protocol==='http:'&&['127.0.0.1','localhost'].includes(parsed.hostname))))throw new Error('Use an HTTPS public origin or an explicit loopback test origin');
  const store=new SalesStore(join(dataDir,'sales.sqlite')),config=new SalesConfig(join(dataDir,'config.json'));
  if(config.get().pageId)store.bindPage(config.get().pageId);
  const sessions=new Map(),windows=new Map();
  const app={store,config,providers};
  const desktop=new DesktopAccess(store,now);app.desktop=desktop;
  providers??=createProviders(fetch,{websiteCache:{get:()=>{const row=store.get("SELECT value FROM metadata WHERE key='website-public-answers'");return row?JSON.parse(row.value):null;},set:value=>store.run("INSERT OR REPLACE INTO metadata(key,value) VALUES('website-public-answers',?)",JSON.stringify(value))}});
  app.providers=providers;
  const names=new ClientNames({store,config,providers,now});
  const metaAccounts=new MetaAccounts({config,providers,now});
  const marketing=new MarketingStore({store,now}),marketingMedia=new MarketingMedia({store,dir:join(dataDir,'marketing-media'),origin,now}),marketingAccess=new MarketingAccess(store,now);
  app.marketing=marketing;app.marketingMedia=marketingMedia;app.marketingAccess=marketingAccess;
  const tiktok=new TikTokConnection({dir:dataDir,store,origin,fetcher:tiktokFetcher,now,publisherReady:true});app.tiktok=tiktok;
  const metaPublisher=createMarketingProviders({checkAccounts:cfg=>providers.socialAccounts(cfg),now}),tikTokPublisher=createTikTokPublisher({connection:tiktok,fetcher:tiktokFetcher,now});
  const publisher=marketingProvider??{publish:ctx=>(ctx.destination.provider==='tiktok'?tikTokPublisher:metaPublisher).publish(ctx),reconcile:ctx=>(ctx.destination.provider==='tiktok'?tikTokPublisher:metaPublisher).reconcile(ctx),fingerprint:d=>d.provider==='tiktok'?tiktok.fingerprint():config.metaFingerprint()};
  const marketingWorker=new MarketingWorker({jobs:marketing,media:marketingMedia,config,provider:publisher,now});app.marketingWorker=marketingWorker;
  const queueFor=options=>{const page=store.queue(options);names.refresh(page.conversations);return page;};
  const detailFor=(psid,before)=>{const conversation=store.queueRow(psid);if(conversation)names.refresh([conversation]);return {conversation,...store.queueMessages(psid,{before}),draft:store.conversation(psid)?.draft??'',receipts:store.receipts(psid),unresolvedAttempt:store.unresolvedAttempt(psid)};};
  const worker=new SalesWorker({store,config,providers,now});app.worker=worker;
  function limited(bucket,max,period=60000){const time=now(),old=windows.get(bucket);if(!old||time-old.start>=period){windows.set(bucket,{start:time,count:1});return false;}old.count++;return old.count>max;}
  function auth(req){
    if(sameSecret(req.headers.authorization,'Bearer '+adminToken))return {bearer:true};
    const value=/(?:^|;\s*)sales_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie??'')?.[1];
    const session=value?sessions.get(value):null;
    if(!session||session.until<now()){if(value)sessions.delete(value);throw fail(401,'Sign in to the Sales inbox');}
    if(req.method==='POST'&&(req.headers.origin!==origin||!sameSecret(req.headers['x-sales-csrf'],session.csrf)))throw fail(403,'Reload and confirm this action from the Sales inbox');
    return session;
  }
  const ensureRevision=data=>{if(data.expectedRevision!==config.get().revision)throw fail(409,'Settings changed; reload before saving');};
  const routeMarketing=marketingRouter({jobs:marketing,media:marketingMedia,access:marketingAccess,meta:metaAccounts,tiktok,worker:marketingWorker,auth,jsonBody,reply,fail,limited,now});
  const routeTikTok=tiktokRouter({connection:tiktok,auth,jsonBody,reply,fail,limited,origin});
  const server=createServer(async(req,res)=>{
    headers(res);
    try{
      if(limited('all',2000))throw fail(429,'Too many requests; retry shortly');
      const url=new URL(req.url??'/','http://local.invalid'),path=url.pathname;
      if(await routeTikTok(req,res,path))return;
      if(await routeMarketing(req,res,path))return;
      if(req.method==='GET'&&path==='/health'){reply(res,200,{status:'ok',service:'logica-sales'});return;}
      if(path==='/webhook'){
        const cfg=config.get();
        if(req.method==='GET'){
          const value=cfg.pageId&&cfg.appId&&cfg.appSecret?challenge(url,cfg.verifyToken):null;
          if(value===null)throw fail(403,'Verification failed');config.recordWebhook();reply(res,200,value,'text/plain; charset=utf-8');return;
        }
        if(req.method!=='POST')throw fail(405,'Method not allowed');
        if(!cfg.appSecret||!cfg.pageId||typeof req.headers['x-hub-signature-256']!=='string')throw fail(401,'Invalid signature');
        const raw=await body(req);if(!verifySignature(raw,req.headers['x-hub-signature-256'],cfg.appSecret))throw fail(401,'Invalid signature');
        let parsedBody;try{parsedBody=JSON.parse(raw.toString('utf8'));}catch{throw fail(400,'Invalid JSON');}
        let events;try{events=parseEvents(parsedBody,cfg.pageId,now());}catch{throw fail(400,'Webhook batch too large');}
        store.ingestBatch(events,{first:cfg.graceSeconds*1000,followup:cfg.followupSeconds*1000},now());if(events.length){config.recordEvent();names.refresh([...new Set(events.map(e=>e.psid))].map(psid=>store.queueRow(psid)));}
        reply(res,200,'EVENT_RECEIVED','text/plain; charset=utf-8');return;
      }
      if(req.method==='GET'&&staticFiles[path]){
        const [name,type]=staticFiles[path];reply(res,200,readFileSync(join(publicDir,name)),type);return;
      }
      if(!path.startsWith('/api/'))throw fail(404,'Not found');
      if(req.method==='POST'&&path==='/api/login'){
        if(req.headers.origin!==origin)throw fail(403,'Use the Sales inbox origin');
        const input=await jsonBody(req);if(!sameSecret(input?.token,adminToken)){
          if(limited('login-failure',20,900000))throw fail(429,'Wait before another sign-in attempt');
          throw fail(401,'Invalid inbox access token');
        }
        const token=randomBytes(32).toString('hex'),csrf=randomBytes(32).toString('hex');
        for(const [key,value] of sessions)if(value.until<now())sessions.delete(key);
        if(sessions.size>=100)sessions.delete(sessions.keys().next().value);
        sessions.set(token,{csrf,until:now()+12*3600000});
        res.setHeader('set-cookie',`sales_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${parsed.protocol==='https:'?'; Secure':''}`);
        reply(res,200,{ok:true,csrf});return;
      }
      if(path==='/api/desktop/redeem'&&req.method==='POST'){
        const input=await jsonBody(req);try{reply(res,200,desktop.redeem(input.code));}catch{if(limited('pair-failures',30,900000))throw fail(429,'Wait before another pairing attempt');throw fail(403,'Invalid or expired pairing code');}return;
      }
      if(path.startsWith('/api/desktop/')){
        let device;try{device=desktop.authorize(String(req.headers.authorization??'').replace(/^Bearer /,''),'sales:read');}catch{throw fail(401,'Desktop connection expired or revoked; pair this device again');}
        if(path==='/api/desktop/status'&&req.method==='GET'){const summary=store.inboxSummary(),scope=value=>Object.fromEntries(Object.entries(value).filter(([role])=>device.roles.includes(role)));reply(res,200,{roles:device.roles,unread:scope(store.unreadCounts()),totals:scope(summary.totals),needsAnswer:scope(summary.needsAnswer),latestInboundSeq:scope(summary.latestInboundSeq),noticeRevision:scope(summary.noticeRevision),meta:metaAccounts.status(),mode:config.get().mode,ready:config.problems().length===0,serverNow:now()});return;}
        const route=/^\/api\/desktop\/roles\/(inquiries|quotes|booking)\/conversations(?:\/(\d{1,40})(\/seen)?)?$/.exec(path);
        if(!route)throw fail(404,'Not found');const [,role,psid,seen]=route;
        if(!device.roles.includes(role))throw fail(403,'This device cannot access that Sales role');
        if(!psid&&req.method==='GET'){try{reply(res,200,{...queueFor({role,cursor:url.searchParams.get('cursor')}),serverNow:now()});}catch{throw fail(400,'Invalid conversation cursor');}return;}
        const c=psid&&store.conversation(psid);
        if(c&&c.role!==role&&req.method==='GET'&&!seen&&url.searchParams.get('handoff')==='1'&&device.roles.includes(c.role)){reply(res,200,{movedToRole:c.role});return;}
        if(!c||c.role!==role)throw fail(404,'Conversation moved or is unavailable; refresh the queue');
        if(req.method==='GET'&&!seen){try{reply(res,200,detailFor(psid,url.searchParams.has('before')?Number(url.searchParams.get('before')):undefined));}catch{throw fail(400,'Invalid message cursor');}return;}
        if(req.method==='POST'&&seen){const input=await jsonBody(req);try{desktop.authorize(String(req.headers.authorization??'').replace(/^Bearer /,''),'sales:read',role);}catch{throw fail(401,'Desktop connection expired or revoked; pair again');}if(store.conversation(psid)?.role!==role)throw fail(404,'Conversation moved or is unavailable; refresh the queue');try{reply(res,200,{conversation:store.markSeen(psid,input.displayedInboundSeqs??input.displayedInboundSeq)});}catch{throw fail(409,'Displayed message changed; reopen the conversation');}return;}
        throw fail(405,'Read-only device connection');
      }
      const session=auth(req);
      if(req.method==='GET'&&path==='/api/devices'){reply(res,200,{devices:desktop.list()});return;}
      if(req.method==='GET'&&path==='/api/state'){
        reply(res,200,{config:config.view(),...queueFor({}),unread:store.unreadCounts(),serverNow:now(),counts:store.counts(),proof:store.testProof(),csrf:session.csrf??null,callback:origin+'/webhook'});return;
      }
      if(req.method==='GET'&&path==='/api/conversations'){
        try{reply(res,200,queueFor({role:url.searchParams.get('role')||undefined,cursor:url.searchParams.get('cursor'),limit:url.searchParams.has('limit')?Number(url.searchParams.get('limit')):100}));}catch{throw fail(400,'Invalid conversation page or cursor');}return;
      }
      const match=/^\/api\/conversations\/(\d{1,40})(?:\/(takeover|resume|approve|draft|reconcile|seen))?$/.exec(path);
      if(req.method==='GET'&&match&&!match[2]){const c=store.conversation(match[1]);if(!c)throw fail(404,'Conversation not found');try{reply(res,200,{...detailFor(c.psid,url.searchParams.has('before')?Number(url.searchParams.get('before')):undefined),conversation:{...c,...store.queueRow(c.psid)}});}catch{throw fail(400,'Invalid message cursor');}return;}
      if(req.method!=='POST')throw fail(405,'Method not allowed');
      const input=await jsonBody(req);
      if(path==='/api/devices/pair'){try{reply(res,200,desktop.issuePair(input));}catch(e){throw fail(400,e.message);}return;}
      if(path==='/api/devices/revoke'){try{desktop.revoke(input.deviceId);reply(res,200,{ok:true});}catch(e){throw fail(400,e.message);}return;}
      if(path==='/api/logout'){
        for(const [key,value] of sessions)if(value===session)sessions.delete(key);
        res.setHeader('set-cookie','sales_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'+(parsed.protocol==='https:'?'; Secure':''));reply(res,200,{ok:true});return;
      }
      if(path==='/api/config'){
        ensureRevision(input);if(!input.patch||typeof input.patch!=='object'||Array.isArray(input.patch))throw fail(400,'Use a configuration object');
        const candidate=Object.hasOwn(input.patch,'pageId')?input.patch.pageId:config.get().pageId,bound=store.boundPage();
        if(bound!==null&&candidate!==bound)throw fail(409,'This inbox is bound to one Page; use a separate service for another Page');
        config.update(input.patch);if(config.get().pageId)store.bindPage(config.get().pageId);store.invalidate(now());reply(res,200,{ok:true,config:config.view()});return;
      }
      if(path==='/api/knowledge/approve'){ensureRevision(input);config.approveKnowledge();store.invalidate(now());reply(res,200,{ok:true,config:config.view()});return;}
      if(path==='/api/mode'){ensureRevision(input);try{config.setMode(input.mode,store.testProof());}catch(e){throw fail(409,e.message);}store.invalidate(now());reply(res,200,{ok:true,config:config.view()});return;}
      if(path==='/api/check'||path==='/api/subscribe'){
        const cfg=config.get();
        try{
          if(path==='/api/subscribe'){
            if(!config.view().pageName)throw fail(409,'Check the exact Meta Page first');
            await providers.subscribe(cfg);
            if(cfg.revision!==config.get().revision)throw fail(409,'Credentials changed during Page subscription');config.recordSubscription();
          }else if(input.target==='meta'){
            const page=await providers.checkMeta(cfg);if(cfg.revision!==config.get().revision)throw fail(409,'Credentials changed during connection check');config.recordMeta(page);
          }else if(input.target==='gemini'){
            await providers.checkGemini(cfg);if(cfg.revision!==config.get().revision)throw fail(409,'Credentials changed during connection check');config.recordGemini();
          }else throw fail(400,'Choose Meta or Gemini');
        }catch(e){if(e.status)throw e;throw fail(502,'Connection check failed; verify credentials, model, permissions and provider availability');}
        reply(res,200,{ok:true,config:config.view()});return;
      }
      if(match&&match[2]){
        const c=store.conversation(match[1]);if(!c)throw fail(404,'Conversation not found');
        if(match[2]==='seen'){try{reply(res,200,{conversation:store.markSeen(c.psid,input.displayedInboundSeqs??input.displayedInboundSeq)});}catch{throw fail(409,'Invalid displayed message sequence');}return;}
        if(input.version!==c.version)throw fail(409,'Conversation changed; reload before taking action');
        try{
          if(match[2]==='takeover')store.takeover(c.psid,now());
          if(match[2]==='resume')store.resume(c.psid,{first:config.get().graceSeconds*1000,followup:config.get().followupSeconds*1000},now(),input.reviewed===true);
          if(match[2]==='approve')await worker.approve(c.psid,c.version);
          if(match[2]==='draft'&&!store.editDraft(c.psid,c.version,input.text,config.knowledgeHash(),now()))throw fail(409,'Draft changed or a send needs reconciliation');
          if(match[2]==='reconcile'){
            const pending=store.unresolvedAttempt(c.psid),attempt=pending?store.attempt(pending.id):null;
            if(!attempt||attempt.status!=='unknown')throw fail(409,'No uncertain send to reconcile');
            const cfg=config.get(),receipt=await providers.reconcile(cfg,attempt);
            if(cfg.revision!==config.get().revision)throw fail(409,'Credentials changed during reconciliation');
            if(!receipt?.mid)throw fail(409,'No matching receipt found; check Messenger. No reply was retried.');
            store.finishSend(attempt.id,receipt.mid,now());
          }
        }catch(e){throw fail(409,e.message);}
        reply(res,200,{ok:true,conversation:store.conversation(c.psid)});return;
      }
      throw fail(404,'Not found');
    }catch(error){reply(res,error.status??500,{ok:false,error:error.status?error.message:'Operation failed; review server health before retrying'});}
  });
  server.requestTimeout=180000;server.headersTimeout=5000;server.maxHeadersCount=50;
  const intervals=[];
  if(timers){intervals.push(setInterval(()=>{void worker.tick().catch(()=>{});void marketingWorker.tick().catch(()=>{});},1000));intervals.push(setInterval(()=>{try{store.prune(now());}catch{}},3600000));}
  app.listen=port=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>{server.off('error',reject);resolve('http://127.0.0.1:'+server.address().port);});});
  app.close=async()=>{for(const id of intervals)clearInterval(id);await marketingWorker.close();await new Promise(resolve=>server.close(resolve));await names.close();await metaAccounts.close();store.close();};
  return app;
}
