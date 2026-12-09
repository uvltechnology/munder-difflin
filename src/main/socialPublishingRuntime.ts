import { createHash, randomBytes } from 'node:crypto';
import { join } from 'node:path';
import type { SocialProvider } from '../shared/socialConnections';
import type { SocialPostJob } from '../shared/socialPublishing';
import type { createSocialRuntime } from './socialRuntime';
import { SocialPostStore, type SocialActor } from './socialPostStore';
import { SocialPublisher } from './socialPublisher';
import { SocialSchedules } from './socialSchedules';
import { publishMeta, publishYouTube, reconcileProvider } from './socialProviders/publishing';
import { socialFetch } from './socialProviders/http';
export function createSocialPublishingRuntime(deps: {
  dataDir: string; root: string; activeRoot: () => string | null;
  social: ReturnType<typeof createSocialRuntime>; lichtyId: () => string | undefined;
  arm: (id:string,when:number,fn:()=>void)=>void; disarm:(id:string)=>void;
  handoff:(id:string,job:SocialPostJob,route?:'publish'|'resume')=>void;
}) {
  const rootKey=createHash('sha256').update(deps.root.toLowerCase()).digest('hex').slice(0,24);
  const keyRef=`social-approval:${rootKey}`;
  let key=deps.social.sealed.get(keyRef,{kind:'app'});
  if (!key) { key=randomBytes(32).toString('hex'); if (!deps.social.sealed.set(keyRef,{kind:'app'},key).ok) throw new Error('Secure approval storage unavailable'); }
  const store=new SocialPostStore({file:join(deps.dataDir,`social-posts-${rootKey}.json`),mediaRoot:deps.root,key:Buffer.from(key,'hex')});
  const sameOffice=() => {if (deps.activeRoot()!==deps.root) throw new Error('Active office changed; reopen post review');};
  const boundLichtyId=deps.lichtyId();
  const lichtyId=()=> deps.lichtyId()===boundLichtyId ? boundLichtyId : undefined;
  const credential=(p:SocialProvider,job:SocialPostJob)=> {
    const dest=job.package.destinations.find(d=>d.provider===p);if(!dest)throw new Error('Unknown destination');
    const c=deps.social.secrets.get(p,dest.platformId);if(!c)throw new Error('Reconnect the account');return c;
  };
  const publisher=new SocialPublisher({store,lichtyId,
    testIdentity:async p=>{sameOffice();return deps.social.connections.test(p);},
    publish:async context=>{
      sameOffice();const c=credential(context.provider,context.job),originalGuard=context.guard;
      const guard=()=>{sameOffice();originalGuard();const live=deps.social.connections.list().find(v=>v.provider===context.provider);const dest=context.job.package.destinations.find(d=>d.provider===context.provider);if(!live?.canPublishPublicly||live.platformId!==dest?.platformId)throw new Error('Account disconnected or changed');};
      guard();return context.provider==='youtube'?publishYouTube(socialFetch,c,{...context,guard}):context.provider==='facebook'||context.provider==='instagram'?publishMeta(socialFetch,c,{...context,guard},deps.social.setupOf(context.provider)):{state:'blocked'};
    },
    reconcile:async(job,p)=>{sameOffice();return reconcileProvider(socialFetch,credential(p,job),job,p,deps.social.setupOf(p));}
  });
  const schedules=new SocialSchedules({store,lichtyId,arm:deps.arm,disarm:deps.disarm,handoff:deps.handoff});
  return {store,publisher,schedules,
    approve(id:string,revision:string,actor:SocialActor){sameOffice();if(!lichtyId())throw new Error('Registered Lichty is required before scheduling');const result=store.approve(id,revision,actor);schedules.sync();return result;},
    continueExisting(id:string,actor:SocialActor){sameOffice();const worker=lichtyId();if(!worker)throw new Error('Registered Lichty is required');const result=store.authorizeContinuation(id,actor);deps.handoff(worker,result,'resume');return result;},
    revise(id:string,when:string){sameOffice();const old=store.validate(id);const remaining=old.package.destinations.filter(d=>!old.destinations[d.provider]?.attemptId && ['pending','blocked','cancelled'].includes(old.destinations[d.provider]?.state??''));
      if(!remaining.length)throw new Error('Reconcile started attempts before preparing a replacement');
      const p=old.package;const draft=store.createDraft({mediaPath:p.media.path,coverPath:p.cover?.path,title:p.title,caption:p.caption,destinations:remaining,visibility:p.visibility,disclosures:p.disclosures,scheduledAt:when,timezone:p.timezone});store.cancel(id);schedules.sync();return draft;
    },
    async workerRequest(actorId:string,route:string,input:unknown){sameOffice();if(!lichtyId()||actorId!==lichtyId())return{status:403,body:{error:'Only registered Lichty can access approved social work'}};
      const x=input as {jobId?:unknown};if(!x||typeof x.jobId!=='string'||x.jobId.length>80)return{status:400,body:{error:'Exact job ID required'}};
      const actor:SocialActor={kind:'agent',id:actorId};
      if(route==='publish')await publisher.publishApprovedPost(x.jobId,actor);
      else if(route==='resume')await publisher.resumeSocialAttempt(x.jobId,actor);
      else return{status:404,body:{error:'Unknown social worker operation'}};
      return{status:200,body:{job:store.publicList().find(j=>j.id===x.jobId)}};
    }
  };
}
