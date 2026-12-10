const numeric=value=>typeof value==='string'&&/^\d{1,40}$/.test(value);
const postId=value=>typeof value==='string'&&/^\d{1,40}(?:_\d{1,40})?$/.test(value);
// Instagram AI info label: sent only when true and never on carousel children (Meta rejects it there); omitted otherwise so other payloads are unchanged.
const aiLabel=pkg=>pkg.aiGenerated===true?{is_ai_generated:true}:{};
function uncertain(message){const error=new Error(message);error.uncertain=true;return error;}
export function marketingBlockers(pkg,d){
  if(!['facebook','instagram'].includes(d.provider))return ['Server API publishing for '+d.provider+' is not connected; this destination remains selected'];
  const images=pkg.media.filter(m=>m.mime==='image/jpeg'),videos=pkg.media.filter(m=>m.mime==='video/mp4'),issues=[];
  if(videos.length&&(pkg.media.length!==1&&d.provider==='facebook'))issues.push('Facebook needs one MP4 video, or JPEG photos without a video');
  if(d.format==='reel'&&(videos.length!==1||pkg.media.length!==1))issues.push('A Reel needs exactly one MP4 video');
  if(d.provider==='instagram'){
    if(!pkg.media.length)issues.push('Instagram needs a JPEG image, carousel or MP4 Reel');
    if(pkg.caption.length>2200)issues.push('Instagram caption exceeds 2,200 characters');
    if(videos.length===1&&pkg.media.length===1&&d.format!=='reel')issues.push('Choose Reel for a single Instagram video');
    for(const m of images)if(m.bytes>8*1024*1024||!m.width||!m.height||m.width/m.height<0.8||m.width/m.height>1.91)issues.push('Instagram JPEG must be under 8 MiB with aspect ratio 4:5 to 1.91:1; convert and review before approval');
  }
  return issues;
}
export function createMarketingProviders({fetcher=fetch,checkAccounts,now=Date.now}){
  async function request(url,opts={}){
    let res;try{res=await fetcher(url,{...opts,redirect:'error',signal:AbortSignal.timeout(opts.method==='POST'?120000:20000)});}catch{throw opts.method==='POST'?uncertain('Meta response unavailable; verify the recorded attempt before retrying'):new Error('Meta read unavailable; check server connection');}
    const reader=res.body?.getReader(),chunks=[];let size=0;
    try{if(reader)for(;;){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>262144){await reader.cancel();throw new Error('Meta response too large');}chunks.push(r.value);}}catch{throw opts.method==='POST'?uncertain('Meta response interrupted; reconciliation required'):new Error('Meta read interrupted');}finally{reader?.releaseLock();}
    let data;try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw opts.method==='POST'?uncertain('Invalid Meta write response; reconciliation required'):new Error('Invalid Meta read response');}
    if(!res.ok||data.error){if(res.status>=500)throw uncertain('Meta server error; reconcile before retrying');const e=new Error('Meta rejected request (HTTP '+res.status+', code '+(Number(data.error?.code)||0)+', subcode '+(Number(data.error?.error_subcode)||0)+'). Check permissions, media and account requirements.');throw e;}return data;
  }
  function root(ctx){if(!/^v\d+\.0$/.test(ctx.cfg.graphVersion))throw new Error('Invalid Meta API version');return 'https://graph.facebook.com/'+ctx.cfg.graphVersion;}
  const auth=ctx=>({authorization:'Bearer '+ctx.cfg.pageToken});
  async function verify(ctx){const accounts=await checkAccounts(ctx.cfg),account=accounts[ctx.destination.provider];if(!account?.postingPermission||account.id!==ctx.destination.accountId||(ctx.destination.provider==='facebook'&&account.id!==ctx.cfg.pageId))throw new Error('Selected Meta account identity or publishing permission changed');ctx.guard();}
  const get=(ctx,path)=>request(root(ctx)+'/'+path,{headers:auth(ctx)});
  async function write(ctx,phase,path,data,{host,binary,form}={}){
    if(ctx.saved.intent)throw uncertain('An earlier write is uncertain; reconcile recorded IDs first');ctx.guard();ctx.checkpoint({intent:phase,phase});
    const result=await request((host??root(ctx))+'/'+path,{method:'POST',headers:binary?{authorization:'OAuth '+ctx.cfg.pageToken,offset:'0',file_size:String(binary.length),'content-type':'application/octet-stream'}:auth(ctx),body:binary??form??new URLSearchParams(Object.entries(data??{}).map(([k,v])=>[k,String(v)]))});
    // A successful response is checkpointed by its caller before the next awaited operation.
    return result;
  }
  function recordId(ctx,result,key,extra={}){if(!postId(result))throw uncertain('Meta write returned no valid ID; reconcile the attempt');ctx.checkpoint({[key]:result,intent:null,...extra});return result;}
  function validLink(link,provider){if(typeof link!=='string'||link.length>2000)throw new Error('Published receipt permalink missing');const relative=link.startsWith('/')&&!link.startsWith('//'),u=new URL(link,relative?(provider==='facebook'?'https://www.facebook.com':'https://www.instagram.com'):undefined);if(u.protocol!=='https:'||u.username||u.password||u.port||!(['facebook'].includes(provider)?['www.facebook.com','facebook.com']:['www.instagram.com','instagram.com']).includes(u.hostname))throw new Error('Published receipt permalink not trusted');return u.href;}
  async function reconcile(ctx){
    const reelId=ctx.destination.provider==='facebook'&&ctx.destination.format==='reel'&&ctx.saved.publishSubmitted===true&&ctx.saved.phase==='publish-reel'?ctx.saved.videoId:undefined;
    const id=ctx.saved.id??reelId;if(!postId(id))return null;await verify(ctx);
    if(ctx.destination.provider==='instagram'){
      const actual=await get(ctx,id+'?fields=id,owner,caption,permalink,timestamp');if(actual.id!==id||actual.owner?.id!==ctx.destination.accountId||(actual.caption??'')!==ctx.job.package.caption)return null;
      return {id,url:validLink(actual.permalink,'instagram'),accountId:ctx.destination.accountId,at:Number.isFinite(Date.parse(actual.timestamp))?Date.parse(actual.timestamp):now(),verifiedAt:now()};
    }
    const video=ctx.job.package.media.some(m=>m.mime==='video/mp4');
    const actual=await get(ctx,id+'?fields='+ (video?'id,from,description,published,status,permalink_url,created_time':'id,from,message,is_published,permalink_url,created_time'));
    if(actual.id!==id||actual.from?.id!==ctx.destination.accountId||(video?actual.description??'':actual.message??'')!==ctx.job.package.caption||(video?actual.published!==true:actual.is_published!==true))return null;
    return {id,url:validLink(actual.permalink_url,'facebook'),accountId:ctx.destination.accountId,at:Number.isFinite(Date.parse(actual.created_time))?Date.parse(actual.created_time):now(),verifiedAt:now()};
  }
  async function publish(ctx){
    const {job,destination:d}=ctx,pkg=job.package,issues=marketingBlockers(pkg,d);if(issues.length)throw new Error(issues.join('; '));await verify(ctx);
    if(ctx.saved.id)return reconcile(ctx);if(ctx.saved.intent)throw uncertain('An earlier write is uncertain; reconcile recorded IDs first');
    if(d.provider==='facebook'){
      const video=pkg.media[0]?.mime==='video/mp4'?pkg.media[0]:null;
      if(video&&d.format==='reel'){
        if(!ctx.saved.videoId){const start=await write(ctx,'start-reel',d.accountId+'/video_reels',{upload_phase:'start'});recordId(ctx,start.video_id,'videoId');}
        if(!ctx.saved.uploaded){const bytes=ctx.media.read(video.id);const uploaded=await write(ctx,'upload-reel','video-upload/'+ctx.cfg.graphVersion+'/'+ctx.saved.videoId,null,{host:'https://rupload.facebook.com',binary:bytes});if(uploaded.success!==true)throw uncertain('Reel upload not confirmed');ctx.checkpoint({uploaded:true,intent:null});}
        const status=(await get(ctx,ctx.saved.videoId+'?fields=status')).status;
        if(status?.video_status==='error'||status?.processing_phase?.status==='error')throw new Error('Meta Reel processing failed; review the approved media');
        // FINISH starts encoding; waiting for ready before FINISH deadlocks an uploaded Reel.
        if(status?.uploading_phase?.status!=='complete'&&!['upload_complete','ready'].includes(status?.video_status)&&!['complete','completed'].includes(status?.processing_phase?.status))return null;
        await verify(ctx);ctx.checkpoint({publishSubmitted:true});const done=await write(ctx,'publish-reel',d.accountId+'/video_reels',{upload_phase:'finish',video_id:ctx.saved.videoId,video_state:'PUBLISHED',description:pkg.caption,is_ai_generated:pkg.aiGenerated===true});if(done.success!==true)throw uncertain('Reel publication not confirmed');recordId(ctx,ctx.saved.videoId,'id');
      }else if(video){
        await verify(ctx);ctx.checkpoint({publishSubmitted:true});const link=ctx.media.grant(video.id,job.id).url;const result=await write(ctx,'publish-video',d.accountId+'/videos',{file_url:link,description:pkg.caption,published:'true'},{host:'https://graph-video.facebook.com/'+ctx.cfg.graphVersion});recordId(ctx,result.id,'id');
      }else{
        const photoIds=[...(ctx.saved.photoIds??[])];
        for(let i=photoIds.length;i<pkg.media.length;i++){const m=pkg.media[i],form=new FormData();form.set('published','false');form.set('source',new Blob([ctx.media.read(m.id)],{type:'image/jpeg'}),'approved-'+i+'.jpg');const result=await write(ctx,'upload-photo-'+i,d.accountId+'/photos',null,{form});if(!numeric(result.id))throw uncertain('Photo upload ID missing');photoIds.push(result.id);ctx.checkpoint({photoIds:[...photoIds],intent:null});}
        await verify(ctx);ctx.checkpoint({publishSubmitted:true});const result=await write(ctx,'publish',d.accountId+'/feed',{message:pkg.caption,...(photoIds.length?{attached_media:JSON.stringify(photoIds.map(id=>({media_fbid:id})))}:{})});recordId(ctx,result.id,'id');
      }
    }else{
      if(!ctx.saved.containerId){
        if(pkg.media.length>1){
          const children=[...(ctx.saved.children??[])];for(let i=children.length;i<pkg.media.length;i++){const m=pkg.media[i],link=ctx.media.grant(m.id,job.id).url;const result=await write(ctx,'create-child-'+i,d.accountId+'/media',{is_carousel_item:true,...(m.mime==='image/jpeg'?{image_url:link}:{video_url:link,media_type:'VIDEO'})});if(!numeric(result.id))throw uncertain('Instagram child ID missing');children.push(result.id);ctx.checkpoint({children:[...children],intent:null});}
          for(const child of children){const status=await get(ctx,child+'?fields=status_code');if(status.status_code==='IN_PROGRESS')return null;if(status.status_code!=='FINISHED')throw new Error('Instagram carousel child is not ready: '+String(status.status_code));}
          const result=await write(ctx,'create-carousel',d.accountId+'/media',{media_type:'CAROUSEL',children:children.join(','),caption:pkg.caption,...aiLabel(pkg)});recordId(ctx,result.id,'containerId');
        }else{const m=pkg.media[0],link=ctx.media.grant(m.id,job.id).url,result=await write(ctx,'create-container',d.accountId+'/media',{caption:pkg.caption,...aiLabel(pkg),...(m.mime==='image/jpeg'?{image_url:link}:{video_url:link,media_type:'REELS',share_to_feed:true})});recordId(ctx,result.id,'containerId');}
      }
      const status=await get(ctx,ctx.saved.containerId+'?fields=status_code');if(status.status_code==='IN_PROGRESS')return null;if(status.status_code!=='FINISHED')throw new Error('Instagram container is not ready: '+String(status.status_code));
      await verify(ctx);ctx.checkpoint({publishSubmitted:true});const result=await write(ctx,'publish',d.accountId+'/media_publish',{creation_id:ctx.saved.containerId});recordId(ctx,result.id,'id');
    }
    return reconcile(ctx);
  }
  return {publish,reconcile};
}
