import type { SocialConnectionView, SocialProvider } from '../shared/socialConnections';
import type { SocialAttempt, SocialPostJob } from '../shared/socialPublishing';
import { SocialPostStore, socialMediaBytes, type SocialActor } from './socialPostStore';
export interface SocialPublishResult { state: 'published'|'processing'|'needs-reconciliation'|'blocked'|'failed'; id?: string; url?: string; blocker?: string }
export interface SocialPublishContext {
  job: SocialPostJob; provider: SocialProvider; attemptId: string; bytes: Buffer; cover?: Buffer;
  checkpoint: (transport: Record<string,string>) => void;
  /** Rechecked immediately before each external write, including final publication. */
  guard: () => void;
  resume: boolean;
}
export interface SocialPublisherDeps {
  store: SocialPostStore; now?: () => number; lichtyId: () => string | undefined;
  testIdentity: (p: SocialProvider) => Promise<Pick<SocialConnectionView,'provider'|'platformId'|'canPublishPublicly'>>;
  publish: (c: SocialPublishContext) => Promise<SocialPublishResult>;
  reconcile: (job: SocialPostJob,p: SocialProvider) => Promise<SocialPublishResult>;
}
/** Exact bound worker identity, never the body/display-name or an integration capability alone. */
export class SocialPublisher {
  private active = new Map<string,Promise<void>>();
  private now: () => number;
  constructor(private deps: SocialPublisherDeps) { this.now=deps.now ?? Date.now; }
  private requester(actor: SocialActor) {
    const id=this.deps.lichtyId(); if (actor.kind!=='agent' || !id || actor.id!==id) throw new Error('Only registered Lichty may request publication');
  }
  async publishApprovedPost(id: string,actor: SocialActor): Promise<void> {
    this.requester(actor);
    if (this.active.has(id)) return this.active.get(id);
    const promise=this.dispatch(id,false); this.active.set(id,promise);
    try { await promise; } finally { this.active.delete(id); }
  }
  async resumeSocialAttempt(id: string,actor: SocialActor): Promise<void> {
    this.requester(actor);
    if (this.active.has(id)) return this.active.get(id);
    const promise=this.dispatch(id,true); this.active.set(id,promise);
    try { await promise; } finally { this.active.delete(id); }
  }
  private eligible(j: SocialPostJob,attemptId?:string): boolean {
    if(!j.approval||j.approval.revisionHash!==j.revisionHash)return false;
    if(j.state==='recovering')return !!j.continuation&&j.continuation.revisionHash===j.revisionHash&&j.continuation.expiresAt>this.now()&&(!attemptId||j.continuation.attemptIds.includes(attemptId));
    if(!['scheduled','handed-off'].includes(j.state)||Date.parse(j.package.scheduledAt)>this.now())return false;
    if(attemptId){const attempt=Object.values(j.destinations).find(a=>a.attemptId===attemptId);return attempt?.startedAt!==undefined&&this.now()-attempt.startedAt<=15*60000;}
    return this.now()-Date.parse(j.package.scheduledAt)<=90000;
  }
  private async dispatch(id: string,resume: boolean): Promise<void> {
    let initial: SocialPostJob;
    try { initial=this.deps.store.validate(id); } catch {
      for (const d of this.deps.store.get(id).package.destinations) this.deps.store.block(id,d.provider,'Approved media or revision changed. Prepare a new draft.'); return;
    }
    if (!this.eligible(initial) && !(resume&&Object.values(initial.destinations).some(a=>a.attemptId&&this.eligible(initial,a.attemptId)))) return;
    if(initial.state==='recovering'&&!resume)return;
    for (const dest of initial.package.destinations) {
      const p=dest.provider, before=this.deps.store.get(id).destinations[p];
      if (!before || (!resume && before.state!=='pending') || (resume && !['processing','needs-reconciliation'].includes(before.state))) continue;
      if (p==='tiktok') { this.deps.store.block(id,p,'TikTok eligible audited client required; public posting is blocked'); continue; }
      let identity: Awaited<ReturnType<SocialPublisherDeps['testIdentity']>>;
      try { identity=await this.deps.testIdentity(p); } catch { this.deps.store.block(id,p,'Identity verification failed; reconnect'); continue; }
      if (!identity.canPublishPublicly || identity.platformId!==dest.platformId || identity.provider!==p) { this.deps.store.block(id,p,'Exact account identity and public publishing permissions must be verified'); continue; }
      let job: SocialPostJob, bytes: Buffer, cover: Buffer | undefined;
      try {
        job=this.deps.store.validate(id); if (!this.eligible(job,resume?before.attemptId:undefined)) continue;
        // Freeze verified bytes before awaiting the provider, avoiding source-file TOCTOU.
        bytes=socialMediaBytes(this.deps.store.deps.mediaRoot,job.package.media);
        cover=job.package.cover ? socialMediaBytes(this.deps.store.deps.mediaRoot,job.package.cover) : undefined;
      } catch { this.deps.store.block(id,p,'Media changed after approval; prepare a new draft'); continue; }
      const attemptId=resume ? before.attemptId : this.deps.store.claim(id,p,this.now());
      if (!attemptId || (resume && !before.transport)) continue;
      const guard=() => { const current=this.deps.store.validate(id); if (!this.eligible(current,attemptId) || current.revisionHash!==job.revisionHash || current.destinations[p]?.attemptId!==attemptId) throw new Error('Publication permission is no longer current'); };
      try {
        guard();
        const result=await this.deps.publish({job:this.deps.store.get(id),provider:p,attemptId,bytes,cover,resume,guard,
          // A receipt can arrive after cancellation; retain it for reconciliation even
          // though guard() will refuse every subsequent external write.
          checkpoint: transport => { this.deps.store.updateAttempt(id,p,attemptId,{transport}); }});
        this.record(id,p,attemptId,result);
      } catch { this.deps.store.updateAttempt(id,p,attemptId,{state:'needs-reconciliation',blocker:'Provider outcome uncertain. Inspect this attempt before any retry.'}); }
    }
  }
  private record(id: string,p: SocialProvider,attemptId: string,result: SocialPublishResult) {
    let patch: Partial<SocialAttempt>;
    if (result.state==='published' && result.id && /^[A-Za-z0-9_-]{1,160}$/.test(result.id)) {
      const url=p==='youtube' ? `https://www.youtube.com/watch?v=${result.id}` : p==='facebook' ? `https://www.facebook.com/${result.id}` : result.url;
      // Instagram permalink still must be an official exact host.
      if (!url || (p==='instagram' && !/^https:\/\/www\.instagram\.com\/(?:p|reel)\/[A-Za-z0-9_-]+\/$/.test(url))) patch={state:'needs-reconciliation',blocker:'Provider receipt is incomplete; inspect before retry'};
      else patch={state:'published',receipt:{id:result.id,url},blocker:undefined};
    } else patch={state:result.state==='published' ? 'needs-reconciliation' : result.state,blocker:result.state==='blocked' ? 'Provider setup or media requirements prevent this exact package' : result.state==='failed'?'Provider rejected the upload or processing failed. Inspect the provider console; no replacement was created.':'Provider processing or outcome unconfirmed; reconcile this attempt'};
    this.deps.store.updateAttempt(id,p,attemptId,patch);
  }
  async reconcileSocialAttempt(id: string,p: SocialProvider): Promise<void> {
    const j=this.deps.store.get(id), a=j.destinations[p];
    if (!a?.attemptId || !['processing','needs-reconciliation'].includes(a.state)) return;
    try { this.record(id,p,a.attemptId,await this.deps.reconcile(j,p)); }
    catch { this.deps.store.updateAttempt(id,p,a.attemptId,{state:'needs-reconciliation',blocker:'Read-only reconciliation failed. No replacement post was created.'}); }
  }
}
