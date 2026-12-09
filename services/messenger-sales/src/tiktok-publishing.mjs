const numeric=value=>typeof value==='string'&&/^\d{1,40}$/.test(value);
const shareId=value=>typeof value==='string'&&/^[A-Za-z0-9_.~:-]{1,256}$/.test(value);
const uncertain=message=>Object.assign(new Error(message),{uncertain:true});
export function validateTikTokVideo(info,maxDuration){
 if(!info||!Number.isFinite(info.width)||!Number.isFinite(info.height)||info.width<360||info.height<360||!Number.isFinite(info.duration)||info.duration<3||info.duration>Math.min(600,maxDuration)||!Number.isFinite(info.fps)||info.fps<23||info.fps>60)throw Error('TikTok MP4 must be 360px or larger, 23–60 FPS and 3–'+Math.min(600,maxDuration)+' seconds');
}
export function createTikTokPublisher({connection,fetcher=fetch,now=Date.now,inspectVideo=(media,id)=>media.videoInfo(id)}){
 async function request(endpoint,token,body){
  const write=body!==undefined;let response;
  try{response=await fetcher('https://business-api.tiktok.com/open_api/v1.3/'+endpoint,{method:write?'POST':'GET',headers:{'Access-Token':token,...(write?{'content-type':'application/json'}:{})},...(write?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(20000)});}catch{throw write?uncertain('TikTok write response unavailable; check the recorded attempt without retrying'):Error('TikTok receipt read unavailable');}
  const reader=response.body?.getReader();let size=0;const chunks=[];
  try{if(reader)for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>262144)throw Error();chunks.push(value);}const parsed=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!response.ok||parsed.code!==0||!parsed.data)throw Error();return {data:parsed.data,requestId:typeof parsed.request_id==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(parsed.request_id)?parsed.request_id:null};}
  catch{try{await reader?.cancel();}catch{}throw write?uncertain('TikTok write not confirmed; check the recorded attempt without retrying'):Error('TikTok receipt response invalid');}finally{reader?.releaseLock();}
 }
 async function tokenFor(ctx){ctx.guard();const token=await connection.credentials();if(token.openId!==ctx.destination.accountId)throw Error('Selected TikTok account identity changed');ctx.guard();return token;}
 async function reconcile(ctx){
  if(!shareId(ctx.saved.shareId))return null;const token=await tokenFor(ctx);
  const q=new URLSearchParams({business_id:token.openId,publish_id:ctx.saved.shareId});const {data}=await request('business/publish/status/?'+q,token.accessToken);ctx.guard();
  if(data.status==='FAILED'){ctx.checkpoint({publishSubmitted:false,failureConfirmed:true});throw Error('TikTok confirmed that this publishing task failed; review the media before creating a new post');}
  if(data.status==='SEND_TO_USER_INBOX')throw uncertain('TikTok returned a draft notification, not a public post; no replacement was sent');
  if(data.status!=='PUBLISH_COMPLETE'||!Array.isArray(data.post_ids)||data.post_ids.length!==1||!numeric(data.post_ids[0]))return null;
  const id=data.post_ids[0],query=new URLSearchParams({business_id:token.openId,fields:JSON.stringify(['item_id','caption','share_url','create_time']),filters:JSON.stringify({video_ids:[id]})});
  const {data:actual}=await request('business/video/list/?'+query,token.accessToken);ctx.guard();
  if(!Array.isArray(actual.videos)||actual.videos.length!==1)return null;const video=actual.videos[0];if(video.item_id!==id||(video.caption??'')!==ctx.job.package.caption||typeof video.share_url!=='string')return null;
  let u;try{u=new URL(video.share_url);}catch{return null;}
  if(u.protocol!=='https:'||!['www.tiktok.com','tiktok.com'].includes(u.hostname)||u.port||u.username||u.password||u.pathname!=='/@logicatechnology/video/'+id)return null;
  ctx.checkpoint({id,phase:'public-receipt-verified',intent:null});const seconds=Number(video.create_time);
  return {id,url:u.origin+u.pathname,accountId:token.openId,at:Number.isFinite(seconds)&&seconds>0?seconds*1000:now(),verifiedAt:now()};
 }
 async function publish(ctx){
  ctx.guard();if(ctx.saved.shareId)return reconcile(ctx);if(ctx.saved.intent)throw uncertain('An earlier TikTok write is uncertain; no automatic retry is allowed');
  const pkg=ctx.job.package;if(pkg.media.length!==1||pkg.media[0].mime!=='video/mp4'||pkg.caption.length>2200||pkg.tiktokDisclosure!=='own-business')throw Error('TikTok needs one MP4, a caption under 2,200 characters and the approved own-business disclosure');
  const ready=await connection.checkReadiness();ctx.guard();if(!ready.status.postingReady||ready.token.openId!==ctx.destination.accountId)throw Error('TikTok account or public posting readiness changed');
  const info=await inspectVideo(ctx.media,pkg.media[0].id);validateTikTokVideo(info,ready.settings.max_video_post_duration_sec);ctx.guard();
  const grant=ctx.media.grant(pkg.media[0].id,ctx.job.id),property=connection.view().property;let u;try{u=new URL(grant.url);}catch{throw Error('TikTok media URL invalid');}
  if(!property?.verified||!u.href.startsWith(property.url)||u.protocol!=='https:'||u.username||u.password||u.hash||u.search||grant.expires<now()+1800000)throw Error('TikTok media URL must use the verified Logica prefix and remain available for 30 minutes');
  ctx.guard();ctx.checkpoint({phase:'publish-tiktok-video',intent:'publish-tiktok-video',publishSubmitted:true});
  const response=await request('business/video/publish/',ready.token.accessToken,{business_id:ready.token.openId,video_url:u.href,post_info:{caption:pkg.caption,is_brand_organic:true,is_branded_content:false,is_ai_generated:pkg.aiGenerated===true,upload_to_draft:false,is_ads_only:false,disable_comment:ready.settings.comment_disabled!==false,disable_duet:ready.settings.duet_disabled!==false,disable_stitch:ready.settings.stitch_disabled!==false}});
  if(!shareId(response.data.share_id))throw uncertain('TikTok accepted no valid publishing task ID; no automatic retry is allowed');
  ctx.checkpoint({shareId:response.data.share_id,providerRequestId:response.requestId,phase:'awaiting-tiktok-public-receipt',intent:null});return null;
 }
 return {publish,reconcile,fingerprint:()=>connection.fingerprint()};
}
