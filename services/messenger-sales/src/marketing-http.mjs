export function marketingView(job){if(!job)return null;return {...job,attempts:job.attempts.map(({provider,state,reason,receipt,checkpoint})=>({provider,state,reason,receipt,phase:checkpoint.phase??''}))};}
export function mediaResponse(req,res,media,id){
  const item=media.meta(id),bytes=media.read(id);let start=0,end=bytes.length-1,status=200;
  if(req.headers.range){const match=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range);if(!match||Number(match[1])>=bytes.length||(match[2]&&Number(match[2])<Number(match[1]))){res.writeHead(416,{'content-range':'bytes */'+bytes.length});res.end();return;}start=Number(match[1]);end=match[2]?Math.min(Number(match[2]),end):end;status=206;res.setHeader('content-range',`bytes ${start}-${end}/${bytes.length}`);}
  res.writeHead(status,{'content-type':item.mime,'content-length':end-start+1,'accept-ranges':'bytes','content-disposition':'inline','cache-control':'private, no-store'});res.end(req.method==='HEAD'?undefined:bytes.subarray(start,end+1));
}
export function marketingRouter({jobs,media,access,meta,tiktok,worker,auth,jsonBody,reply,fail,limited,now}){
  return async(req,res,path)=>{
    if(path.startsWith('/marketing-media/')){if(!['GET','HEAD'].includes(req.method))throw fail(405,'Read-only media');try{const m=media.fromGrant(path.slice(17));mediaResponse(req,res,media,m.id);}catch{throw fail(404,'Media grant unavailable');}return true;}
    const device=path.startsWith('/api/marketing-device/'),owner=path.startsWith('/api/marketing/');if(!device&&!owner)return false;
    const action=path.slice(device?22:15);
    if(device&&action==='redeem'&&req.method==='POST'){if(limited('marketing-pair',30,900000))throw fail(429,'Wait before pairing again');try{reply(res,200,access.redeem((await jsonBody(req)).code));}catch{throw fail(403,'Invalid or expired Marketing pairing code');}return true;}
    const scope=req.method==='GET'||req.method==='HEAD'?'marketing:read':action==='approve'||action==='cancel'?'marketing:approve':action==='execute'?'marketing:execute':action==='reconcile'?'marketing:read':'marketing:draft';
    let grant;if(device){try{grant=access.authorize(String(req.headers.authorization??'').replace(/^Bearer /,''),scope);}catch(e){throw fail(e.status??401,e.status?e.message:'Pair this device with explicit Marketing permissions');}}else auth(req);
    if(action==='media'&&req.method==='POST'){req.setTimeout(60000);let item;try{item=await media.upload(req,String(req.headers['content-type']??'').split(';')[0]);}catch(e){throw fail(400,e.message);}reply(res,200,{media:item});return true;}
    if(/^media\/[a-f0-9]{64}$/.test(action)&&['GET','HEAD'].includes(req.method)){try{mediaResponse(req,res,media,action.slice(6));}catch{throw fail(404,'Media unavailable');}return true;}
    if(req.method==='GET'){
      if(action==='status'){const t=tiktok?.view();reply(res,200,{meta:meta.status(),...(t?{tiktok:{state:t.state,account:t.account,postingReady:t.postingReady,checkedAt:t.checkedAt,property:t.property,blocker:t.blocker}}:{}),scopes:grant?.scopes??['marketing:read','marketing:draft','marketing:approve','marketing:execute'],serverNow:now()});return true;}
      if(action==='jobs'){const raw=new URL(req.url,'http://localhost').searchParams.get('offset')??'0';if(!/^\d{1,7}$/.test(raw))throw fail(400,'Invalid post history offset');const offset=Number(raw),page=jobs.list(offset);reply(res,200,{jobs:page.map(marketingView),nextOffset:page.length===100?offset+100:null,serverNow:now()});return true;}
      if(/^jobs\/[a-f0-9]{24}$/.test(action)){const j=jobs.get(action.slice(5));if(!j)throw fail(404,'Post not found');reply(res,200,{job:marketingView(j)});return true;}
      if(owner&&action==='devices'){reply(res,200,{devices:access.list()});return true;}
    }
    if(req.method!=='POST')throw fail(405,'Unsupported Marketing action');const input=await jsonBody(req);
    try{
      if(owner&&action==='pair'){reply(res,200,access.issue(input));return true;}
      if(owner&&action==='revoke'){access.revoke(input.id);reply(res,200,{ok:true});return true;}
      let job;if(action==='save')job=jobs.saveDraft(input.id,input.revision,input.package);
      else if(action==='approve')job=jobs.approve(input.id,input.revision,input.hash);
      else if(action==='cancel')job=jobs.cancel(input.id,input.revision);
      else if(action==='execute'){jobs.guard(input.id,input.revision);job=jobs.get(input.id);if(!['approved','scheduled','processing','published','partial'].includes(job.state))throw new Error('Post is blocked or needs verification; no retry was made');}
      else if(action==='reconcile'){await worker.reconcile(input.id,input.revision);job=jobs.get(input.id);}
      else throw fail(404,'Marketing action not found');reply(res,200,{job:marketingView(job)});return true;
    }catch(e){throw fail(e.status??409,e.message);}
  };
}
