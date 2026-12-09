import { SocialPostStore } from './socialPostStore';
import type { SocialPostJob } from '../shared/socialPublishing';
interface SocialSchedulesDeps {
  store: SocialPostStore; now?: () => number; lichtyId: () => string | undefined;
  arm: (id: string,when: number,fn: () => void) => void; disarm: (id: string) => void;
  handoff: (id: string,job: SocialPostJob) => void | Promise<void>;
}
/** One-shot work registered with the existing Triggers timer lifecycle, no agent polling. */
export class SocialSchedules {
  private armed=new Set<string>();
  private now: () => number;
  constructor(private deps: SocialSchedulesDeps) {this.now=deps.now ?? Date.now;}
  private clear() {for (const id of this.armed) this.deps.disarm(`social:${id}`);this.armed.clear();}
  sync(reason: 'boot'|'resume'|'sync'='sync') {
    this.clear();
    for (const j of this.deps.store.list()) {
      if (!j.approval || !['scheduled','handed-off','recovering'].includes(j.state)) continue;
      if(j.state==='recovering'){if(reason==='boot'||reason==='resume')this.deps.store.transition(j.id,['recovering'],'overdue');continue;}
      const due=Date.parse(j.package.scheduledAt);
      if ((reason==='boot' || reason==='resume') && (due<=this.now() || j.state==='handed-off')) {
        this.deps.store.transition(j.id,['scheduled','handed-off'],'overdue');continue;
      }
      if (j.state!=='scheduled') continue;
      this.armed.add(j.id);this.deps.arm(`social:${j.id}`,due,()=>{void this.handleDue(j.id).catch(()=>{this.deps.store.transition(j.id,['scheduled','handed-off'],'overdue');});});
    }
  }
  async handleDue(id: string) {
    const j=this.deps.store.get(id);
    if (j.state!=='scheduled' || !j.approval) return;
    const due=Date.parse(j.package.scheduledAt),now=this.now();
    if (now<due) {this.sync('sync');return;}
    if (now-due>90000) {this.deps.store.transition(id,['scheduled'],'overdue');return;}
    const lichty=this.deps.lichtyId();
    if (!lichty) {this.deps.store.transition(id,['scheduled'],'overdue');return;}
    const claimed=this.deps.store.transition(id,['scheduled'],'handed-off');
    if (!claimed) return;
    this.deps.disarm(`social:${id}`);this.armed.delete(id);
    try {await this.deps.handoff(lichty,claimed);} catch {this.deps.store.transition(id,['handed-off'],'overdue');}
  }
  suspend() {
    this.clear();
    for (const j of this.deps.store.list()) if (j.state==='handed-off'||j.state==='recovering' || Object.values(j.destinations).some(a=>a.state==='uploading')) this.deps.store.transition(j.id,['scheduled','handed-off','recovering'],'overdue');
  }
  close() {this.clear();}
}
