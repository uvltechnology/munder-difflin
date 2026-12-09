import {hasReceiptMarker} from './marketing-store.mjs';
export class MarketingWorker {
  constructor({jobs,media,config,provider,now=Date.now}){Object.assign(this,{jobs,media,config,provider,now});this.running=null;this.polls=new Map();this.closed=false;this.cursor=0;}
  tick(){if(this.closed||this.running)return this.running??Promise.resolve();this.running=this.work().finally(()=>{this.running=null;});return this.running;}
  context(job,destination){
    const cfg=this.config.get(),attempt=job.attempts.find(a=>a.provider===destination.provider),currentBinding=()=>this.provider.fingerprint?.(destination)??this.config.metaFingerprint(),fingerprint=attempt.checkpoint.fingerprint??currentBinding();let saved={...attempt.checkpoint};
    return {job,destination,cfg,media:this.media,get saved(){return saved;},checkpoint:patch=>{saved={...saved,...patch};this.jobs.checkpoint(job.id,destination.provider,patch);},guard:()=>{
      this.jobs.guard(job.id,job.revision);if(this.closed||currentBinding()!==fingerprint||(saved.fingerprint&&saved.fingerprint!==fingerprint))throw new Error('Publishing connection changed; stop and review');
      for(const m of job.package.media)this.media.read(m.id);
    },fingerprint};
  }
  async work(){
    // Claim fresh due work independently of pending polls/history pagination.
    const due=this.jobs.claimDue();if(due)await this.workJob(due);
    const active=this.jobs.active().filter(j=>j.id!==due?.id&&j.attempts.some(a=>['queued','processing'].includes(a.state)&&(this.polls.get(j.id+':'+a.provider)??0)<=this.now()));
    if(active.length){const job=active[this.cursor%active.length];this.cursor++;await this.workJob(job);}
  }
  async workJob(job){
    // Bind all queued destinations before any provider await; later credential changes cannot be adopted mid-job.
    for(const d of job.package.destinations)this.jobs.bind(job.id,d.provider,this.provider.fingerprint?.(d)??this.config.metaFingerprint());
    for(const destination of job.package.destinations){
      const attempt=this.jobs.get(job.id).attempts.find(a=>a.provider===destination.provider);if(!['queued','processing'].includes(attempt.state)||this.closed)continue;
      if(job.state!=='processing'&&!(attempt.state==='processing'&&hasReceiptMarker(attempt)))continue;
      const key=job.id+':'+destination.provider;if((this.polls.get(key)??0)>this.now())continue;
      const ctx=this.context(this.jobs.get(job.id),destination);
      try{ctx.guard();if(ctx.saved.startedAt&&this.now()-ctx.saved.startedAt>15*60000)throw new Error('Provider processing or receipt check exceeded 15 minutes; review recorded IDs');ctx.checkpoint({fingerprint:ctx.fingerprint,startedAt:ctx.saved.startedAt??this.now()});const receipt=hasReceiptMarker({provider:destination.provider,checkpoint:ctx.saved})?await this.provider.reconcile(ctx):await this.provider.publish(ctx);if(receipt){this.jobs.complete(job.id,destination.provider,receipt);this.polls.delete(key);}else this.polls.set(key,this.now()+10000);}
      catch(e){this.jobs.hold(job.id,destination.provider,e.message,e.uncertain===true||!!ctx.saved.intent||ctx.saved.publishSubmitted===true);}
    }
  }
  async reconcile(id,revision){
    const job=this.jobs.get(id);if(!job||job.revision!==revision)throw new Error('Post revision changed; reload');if(this.running)throw new Error('Publisher is busy; wait for the current action');this.jobs.guard(id,revision);
    // Share the tick mutex: explicit reconciliation must not race an automatic read/write.
    const action=async()=>{for(const destination of job.package.destinations){const fresh=this.jobs.get(id),a=fresh.attempts.find(a=>a.provider===destination.provider);if(a?.state!=='needs-verification'&&!(a?.state==='processing'&&hasReceiptMarker(a)))continue;const ctx=this.context(fresh,destination);try{ctx.guard();const receipt=await this.provider.reconcile(ctx);ctx.guard();if(receipt)this.jobs.complete(id,destination.provider,receipt);}catch(e){this.jobs.hold(id,destination.provider,e.message,e.uncertain===true||!!ctx.saved.intent||ctx.saved.publishSubmitted===true);}}};
    this.running=action().finally(()=>{this.running=null;});await this.running;
  }
  async close(){this.closed=true;await this.running;}
}
