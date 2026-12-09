import type { SocialSetup, SocialProvider } from '../../shared/socialConnections';
import type { SocialCredential } from '../socialSecrets';
import type { SocialPostJob } from '../../shared/socialPublishing';
import type { SocialPublishContext, SocialPublishResult } from '../socialPublisher';
import { bearer, officialSocialUrl, socialJson, type SocialHttp } from './http';
import { metaAccount, metaRoot } from './meta';
const safeId = (v: unknown): v is string => typeof v==='string' && /^[A-Za-z0-9_-]{1,160}$/.test(v);
function sessionUrl(raw: string): string {
  const u=officialSocialUrl(raw);
  if (!['www.googleapis.com','youtube.googleapis.com'].includes(u.hostname) || !u.pathname.startsWith('/upload/youtube/v3/videos') || !u.searchParams.has('upload_id')) throw new Error('Unsafe upload session');
  return u.href;
}
async function youtubeVideo(http: SocialHttp,c: SocialCredential,id: string) {
  if (!safeId(id)) throw new Error('Invalid provider receipt');
  const j=await socialJson(http,`https://www.googleapis.com/youtube/v3/videos?part=status,snippet,processingDetails,paidProductPlacementDetails&id=${id}`,{headers:bearer(c.accessToken)});
  return j.items?.find((v: any) => v.id===id);
}
function youtubeFailed(v:Record<string,any>|undefined):boolean{return !!v&&(['failed','rejected','deleted'].includes(v.status?.uploadStatus)||['failed','terminated'].includes(v.processingDetails?.processingStatus));}
function youtubeDisclosures(v:Record<string,any>,p:SocialPostJob['package']):boolean{return v.status?.selfDeclaredMadeForKids===p.disclosures.madeForKids&&v.status?.containsSyntheticMedia===p.disclosures.synthetic&&v.paidProductPlacementDetails?.hasPaidProductPlacement===p.disclosures.paidPromotion;}
export async function publishYouTube(http: SocialHttp,c: SocialCredential,ctx: SocialPublishContext): Promise<SocialPublishResult> {
  const p=ctx.job.package, dest=p.destinations.find(d=>d.provider==='youtube')!;
  let saved={...ctx.job.destinations.youtube?.transport};
  let id=saved.videoId, session=saved.session;
  const checkpoint=(patch: Record<string,string>) => { saved={...saved,...patch};ctx.checkpoint(saved); };
  const headers=bearer(c.accessToken);
  if (ctx.cover && ctx.cover.length>2*1024*1024) return {state:'blocked'};
  if (ctx.resume && !id && session) {
    // Probe first. An incomplete range is held rather than creating a replacement upload.
    const r=await http(sessionUrl(session),{method:'PUT',headers:{...headers,'content-length':'0','content-range':`bytes */${ctx.bytes.length}`},redirect:'error'});
    if (r.status===308) {
      const range=r.headers.get('range'); const match=range ? /^bytes=0-(\d+)$/.exec(range) : null;
      if (range && !match) return {state:'needs-reconciliation'};
      const offset=match ? Number(match[1])+1 : 0;
      if (!Number.isSafeInteger(offset) || offset<0 || offset>=ctx.bytes.length) return {state:'needs-reconciliation'};
      ctx.guard();
      const uploaded=await socialJson(http,sessionUrl(session),{method:'PUT',headers:{...headers,'content-range':`bytes ${offset}-${ctx.bytes.length-1}/${ctx.bytes.length}`,'content-type':'video/mp4'},body:new Uint8Array(ctx.bytes.subarray(offset))});
      if (!safeId(uploaded.id)) return {state:'needs-reconciliation'};
      id=uploaded.id;checkpoint({videoId:id});
    } else {
    if (!r.ok) return {state:'needs-reconciliation'};
    const j=await r.json(); if (!safeId(j.id)) return {state:'needs-reconciliation'};
    id=j.id;checkpoint({videoId:id});
    }
  }
  if (!id) {
    if (ctx.resume) return {state:'needs-reconciliation'};
    const body={snippet:{title:p.title,description:p.caption},status:{privacyStatus:'private',selfDeclaredMadeForKids:p.disclosures.madeForKids,containsSyntheticMedia:p.disclosures.synthetic},paidProductPlacementDetails:{hasPaidProductPlacement:p.disclosures.paidPromotion}};
    ctx.guard();
    const init=await http('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status,paidProductPlacementDetails',{
      method:'POST',headers:{...headers,'content-type':'application/json','x-upload-content-length':String(ctx.bytes.length),'x-upload-content-type':'video/mp4'},body:JSON.stringify(body),redirect:'error'});
    if (!init.ok) throw new Error('Upload initialization failed');
    session=sessionUrl(init.headers.get('location')??''); checkpoint({session});
    ctx.guard();
    const upload=await socialJson(http,session,{method:'PUT',headers:{...headers,'content-type':'video/mp4','content-length':String(ctx.bytes.length)},body:new Uint8Array(ctx.bytes)});
    if (!safeId(upload.id)) return {state:'needs-reconciliation'};
    id=upload.id;checkpoint({videoId:id});
  }
  const video=await youtubeVideo(http,c,id);
  if(youtubeFailed(video))return{state:'failed'};
  if (!video || video.processingDetails?.processingStatus!=='succeeded' || video.status?.uploadStatus!=='processed') return {state:'processing'};
  if (video.snippet?.channelId!==dest.platformId || video.snippet.title!==p.title || video.snippet.description!==p.caption || !youtubeDisclosures(video,p)) return {state:'needs-reconciliation'};
  if (ctx.cover && saved.coverApplied!=='true') {
    const png=ctx.cover[0]===0x89 && ctx.cover[1]===0x50;
    const jpeg=ctx.cover[0]===0xff && ctx.cover[1]===0xd8;
    if (!png && !jpeg) return {state:'blocked'};
    ctx.guard(); await socialJson(http,`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${id}&uploadType=media`,{method:'POST',headers:{...headers,'content-type':png?'image/png':'image/jpeg'},body:new Uint8Array(ctx.cover)});
    checkpoint({coverApplied:'true'});
  }
  if (saved.visibilitySubmitted!=='true') {
    // The durable intent precedes the write; a timeout is reconciled by reading this video ID.
    checkpoint({visibilitySubmitted:'true'}); ctx.guard();
    await socialJson(http,'https://www.googleapis.com/youtube/v3/videos?part=status',{method:'PUT',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({id,status:{privacyStatus:p.visibility,selfDeclaredMadeForKids:p.disclosures.madeForKids,containsSyntheticMedia:p.disclosures.synthetic}})});
  }
  const actual=await youtubeVideo(http,c,id);
  if (actual?.snippet?.channelId!==dest.platformId || actual.snippet.title!==p.title || actual.snippet.description!==p.caption || actual.status?.privacyStatus!==p.visibility || actual.status?.uploadStatus!=='processed' || !youtubeDisclosures(actual,p)) return {state:'needs-reconciliation'};
  return {state:'published',id,url:`https://www.youtube.com/watch?v=${id}`};
}
export async function reconcileYouTube(http: SocialHttp,c: SocialCredential,j: SocialPostJob): Promise<SocialPublishResult> {
  const saved=j.destinations.youtube?.transport, id=saved?.videoId;
  if (!id) return {state:'needs-reconciliation'};
  const actual=await youtubeVideo(http,c,id), p=j.package, dest=p.destinations.find(d=>d.provider==='youtube');
  if(youtubeFailed(actual))return{state:'failed'};
  if (actual?.status?.privacyStatus===p.visibility && actual.status.uploadStatus==='processed' && actual.snippet?.channelId===dest?.platformId && actual.snippet.title===p.title && actual.snippet.description===p.caption && youtubeDisclosures(actual,p) && (!p.cover || saved.coverApplied==='true')) return {state:'published',id,url:`https://www.youtube.com/watch?v=${id}`};
  return {state:actual?.processingDetails?.processingStatus==='processing'?'processing':'needs-reconciliation'};
}
export async function publishMeta(http: SocialHttp,c: SocialCredential,ctx: SocialPublishContext,setup: SocialSetup): Promise<SocialPublishResult> {
  const p=ctx.job.package, provider=ctx.provider as 'facebook'|'instagram';
  // Unsupported exact choices must stop before creating anything, never be silently dropped.
  if (p.visibility!=='public' || ctx.cover || p.disclosures.synthetic || p.disclosures.paidPromotion || p.disclosures.madeForKids) return {state:'blocked'};
  const dest=p.destinations.find(d=>d.provider===provider)!;
  const account=await metaAccount(http,provider,c,dest.platformId,setup), root=metaRoot(setup);
  let saved={...ctx.job.destinations[provider]?.transport};
  const checkpoint=(patch: Record<string,string>) => {saved={...saved,...patch};ctx.checkpoint(saved);};
  if (provider==='facebook') {
    const headers={authorization:`OAuth ${c.accessToken}`};
    if (!saved.session) {
      if (ctx.resume) return {state:'needs-reconciliation'};
      ctx.guard(); const j=await socialJson(http,`${root}/${encodeURIComponent(setup.clientId)}/uploads`,{method:'POST',headers:bearer(c.accessToken),body:new URLSearchParams({file_name:'approved-video.mp4',file_length:String(ctx.bytes.length),file_type:'video/mp4'})});
      if (typeof j.id!=='string' || !/^upload:[A-Za-z0-9_?=&:.-]+$/.test(j.id)) throw new Error('Invalid upload session'); checkpoint({session:j.id});
    }
    if (!saved.handle) {
      let offset=0;
      if (ctx.resume) {const j=await socialJson(http,`${root}/${encodeURIComponent(saved.session!)}`,{headers});offset=Number(j.file_offset);if (!Number.isSafeInteger(offset) || offset<0 || offset>=ctx.bytes.length) return {state:'needs-reconciliation'};}
      ctx.guard(); const j=await socialJson(http,`${root}/${encodeURIComponent(saved.session!)}`,{method:'POST',headers:{...headers,file_offset:String(offset)},body:new Uint8Array(ctx.bytes.subarray(offset))});
      if (typeof j.h!=='string' || j.h.length>4096) return {state:'needs-reconciliation'};checkpoint({handle:j.h});
    }
    if (!saved.videoId) {
      if (saved.publishSubmitted==='true') return {state:'needs-reconciliation'};
      checkpoint({publishSubmitted:'true'});ctx.guard();
      const j=await socialJson(http,`https://graph-video.facebook.com/${setup.graphVersion}/${dest.platformId}/videos`,{method:'POST',headers:bearer(account.pageToken),body:new URLSearchParams({title:p.title,description:p.caption,fbuploader_video_file_chunk:saved.handle!,published:'true'})});
      if (!safeId(j.id)) return {state:'needs-reconciliation'};checkpoint({videoId:j.id});
    }
    return reconcileMeta(http,c,ctx.job.id ? {...ctx.job,destinations:{...ctx.job.destinations,facebook:{...ctx.job.destinations.facebook!,transport:saved}}} : ctx.job,'facebook',setup);
  }
  // Local resumable Instagram uploads require Facebook Login for Business; runtime login remains gated on that setup.
  if (!saved.containerId) {
    if (ctx.resume) return {state:'needs-reconciliation'};
    ctx.guard(); const j=await socialJson(http,`${root}/${dest.platformId}/media`,{method:'POST',headers:bearer(account.pageToken),body:new URLSearchParams({media_type:'REELS',upload_type:'resumable',caption:p.caption,share_to_feed:'true'})});
    if (!safeId(j.id)) return {state:'needs-reconciliation'};checkpoint({containerId:j.id});
  }
  if(saved.uploaded!=='true'&&saved.uploadSubmitted!=='true'){
    checkpoint({uploadSubmitted:'true'});ctx.guard();await socialJson(http,`https://rupload.facebook.com/ig-api-upload/${setup.graphVersion}/${saved.containerId}`,{method:'POST',headers:{authorization:`OAuth ${account.pageToken}`,offset:'0',file_size:String(ctx.bytes.length)},body:new Uint8Array(ctx.bytes)});
    checkpoint({uploaded:'true'});
  }
  const status=await socialJson(http,`${root}/${saved.containerId}?fields=status_code`,{headers:bearer(account.pageToken)});
  if (status.status_code==='PUBLISHED' && !saved.mediaId) return {state:'needs-reconciliation'};
  if (status.status_code!=='FINISHED') return {state:status.status_code==='IN_PROGRESS'?'processing':'needs-reconciliation'};
  checkpoint({uploaded:'true'});
  if (!saved.mediaId) {
    if (saved.publishSubmitted==='true') return {state:'needs-reconciliation'};
    checkpoint({publishSubmitted:'true'});ctx.guard();
    const j=await socialJson(http,`${root}/${dest.platformId}/media_publish`,{method:'POST',headers:bearer(account.pageToken),body:new URLSearchParams({creation_id:saved.containerId!})});
    if (!safeId(j.id)) return {state:'needs-reconciliation'};checkpoint({mediaId:j.id});
  }
  return reconcileMeta(http,c,{...ctx.job,destinations:{...ctx.job.destinations,instagram:{...ctx.job.destinations.instagram!,transport:saved}}},'instagram',setup);
}
export async function reconcileMeta(http: SocialHttp,c: SocialCredential,j: SocialPostJob,p: 'facebook'|'instagram',setup: SocialSetup): Promise<SocialPublishResult> {
  const dest=j.package.destinations.find(d=>d.provider===p)!, saved=j.destinations[p]?.transport;
  const id=p==='facebook'?saved?.videoId:saved?.mediaId;
  if (!safeId(id)) return {state:'needs-reconciliation'};
  const account=await metaAccount(http,p,c,dest.platformId,setup);
  const actual=await socialJson(http,`${metaRoot(setup)}/${id}?fields=${p==='facebook'?'id,from,description,title,published,status':'id,owner,caption,permalink'}`,{headers:bearer(account.pageToken)});
  if (p==='facebook') {
    if (actual.from?.id!==dest.platformId || actual.published!==true || actual.description!==j.package.caption || actual.title!==j.package.title) return {state:actual.status?.video_status==='processing'?'processing':'needs-reconciliation'};
    return {state:'published',id,url:`https://www.facebook.com/${id}`};
  }
  if (actual.owner?.id!==dest.platformId || actual.caption!==j.package.caption || typeof actual.permalink!=='string') return {state:'needs-reconciliation'};
  return {state:'published',id,url:actual.permalink};
}
export async function reconcileProvider(http: SocialHttp,c: SocialCredential,j: SocialPostJob,p: SocialProvider,setup: SocialSetup) {
  return p==='youtube'?reconcileYouTube(http,c,j):p==='facebook'||p==='instagram'?reconcileMeta(http,c,j,p,setup):{state:'blocked' as const};
}
