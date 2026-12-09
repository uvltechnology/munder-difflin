import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, extname, isAbsolute, relative, resolve } from 'node:path';
import { isSocialProvider, socialText, type SocialProvider } from '../shared/socialConnections';
import { manilaSchedule, revisionHash, type SocialPostPackage, type SocialPostJob, type SocialAttempt, type SocialMedia } from '../shared/socialPublishing';
import { readSocialJson, writeSocialJson } from './socialFiles';
export interface SocialActor { kind: 'owner'|'agent'; id: string }
export interface SocialStoreDeps { file: string; mediaRoot: string; key: Buffer; now?: () => number }
const MAX_MEDIA_BYTES = 512 * 1024 * 1024;
// The Electron host owns the profile through requestSingleInstanceLock. Mutations
// are synchronous and shared across windows; a persistent wx marker would strand
// recovery after a process kill. No disk lock survives this main process.
const MUTATING = new Set<string>();
function contained(root: string, file: string): string {
  if (typeof file !== 'string' || !isAbsolute(file)) throw new Error('Absolute media path required');
  const actualRoot = realpathSync(root), actual = realpathSync(file), rel = relative(actualRoot,actual);
  if (!rel || rel === '..' || rel.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`) || isAbsolute(rel)) throw new Error('Media must stay inside the office folder');
  return actual;
}
export function socialMediaBytes(root: string, media: SocialMedia): Buffer {
  const file = contained(root,media.path), st = statSync(file);
  if (!st.isFile() || st.size < 1 || st.size > MAX_MEDIA_BYTES || st.size !== media.size) throw new Error('Media changed or is unsupported');
  const bytes = readFileSync(file);
  if (createHash('sha256').update(bytes).digest('hex') !== media.sha256) throw new Error('Media changed since owner review');
  return bytes;
}
function sourceMedia(root: string, file: string): SocialMedia {
  const actual = contained(root,file), st = statSync(actual);
  if (!st.isFile() || st.size < 1 || st.size > MAX_MEDIA_BYTES) throw new Error('Media must be a file of at most 512 MiB');
  return {path:actual,sha256:createHash('sha256').update(readFileSync(actual)).digest('hex'),size:st.size};
}
export function socialPostPackage(root: string, input: unknown): SocialPostPackage {
  const x = input as Record<string,any>;
  if (!x || typeof x !== 'object' || x.timezone !== 'Asia/Manila') throw new Error('Asia/Manila timezone required');
  if (!Array.isArray(x.destinations) || !x.destinations.length || x.destinations.length > 4) throw new Error('Choose at least one exact destination');
  const seen = new Set();
  const destinations = x.destinations.map((d: any) => {
    if (!d || !isSocialProvider(d.provider) || !socialText(d.platformId,128) || !/^[A-Za-z0-9_-]+$/.test(d.platformId) || seen.has(d.provider)) throw new Error('Invalid or duplicate destination');
    seen.add(d.provider); return {provider:d.provider,platformId:d.platformId as string};
  });
  if (typeof x.title !== 'string' || x.title.length > 100 || !x.title.trim() || typeof x.caption !== 'string' || x.caption.length > 5000 || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(x.caption)) throw new Error('Exact title and caption required');
  if (!['public','private','unlisted'].includes(x.visibility)) throw new Error('Choose visibility');
  const d = x.disclosures;
  if (!d || ['madeForKids','synthetic','paidPromotion'].some(k => typeof d[k] !== 'boolean')) throw new Error('Choose all disclosure options explicitly');
  if(typeof x.mediaPath!=='string'||!['.mp4','.mov','.webm','.m4v'].includes(extname(x.mediaPath).toLowerCase()))throw new Error('Choose a video file');
  if(x.coverPath && (typeof x.coverPath!=='string'||!['.png','.jpg','.jpeg'].includes(extname(x.coverPath).toLowerCase())))throw new Error('Choose a PNG or JPEG cover');
  return {media:sourceMedia(root,x.mediaPath),...(x.coverPath ? {cover:sourceMedia(root,x.coverPath)} : {}),title:x.title,caption:x.caption,destinations,visibility:x.visibility,
    disclosures:{madeForKids:d.madeForKids,synthetic:d.synthetic,paidPromotion:d.paidPromotion},scheduledAt:manilaSchedule(x.scheduledAt),timezone:'Asia/Manila'};
}
export class SocialPostStore {
  private now: () => number;
  constructor(readonly deps: SocialStoreDeps) {
    if (deps.key.length !== 32) throw new Error('Social approval integrity key unavailable');
    this.now = deps.now ?? Date.now;
    // An interrupted external write is never made pending again on restart.
    this.change(jobs => { for (const j of Object.values(jobs)) for (const a of Object.values(j.destinations)) if (a.state === 'uploading') { a.state='needs-reconciliation'; a.blocker='App stopped during upload; inspect the saved provider attempt before retry'; } });
  }
  private mac(payload: string): string { return createHmac('sha256',this.deps.key).update(payload).digest('hex'); }
  private read(): Record<string,SocialPostJob> {
    const raw = readSocialJson(this.deps.file) as {payload?:unknown;mac?:unknown} | undefined;
    if (raw === undefined) return {};
    if (typeof raw?.payload !== 'string' || typeof raw.mac !== 'string' || !/^[a-f0-9]{64}$/.test(raw.mac)) throw new Error('Social approval state integrity check failed');
    if (!timingSafeEqual(Buffer.from(this.mac(raw.payload)),Buffer.from(raw.mac))) throw new Error('Social approval state integrity check failed');
    try { const jobs = JSON.parse(raw.payload); if (!jobs || typeof jobs !== 'object' || Array.isArray(jobs)) throw new Error(); return jobs; } catch { throw new Error('Invalid social approval state'); }
  }
  private change<T>(fn: (jobs: Record<string,SocialPostJob>) => T): T {
    mkdirSync(dirname(this.deps.file),{recursive:true});
    const lock = resolve(this.deps.file);
    if(MUTATING.has(lock))throw new Error('Social state mutation is already in progress');
    MUTATING.add(lock);
    try { const jobs=this.read(); const result=fn(jobs); const payload=JSON.stringify(jobs); writeSocialJson(this.deps.file,{payload,mac:this.mac(payload)}); return structuredClone(result); }
    finally { MUTATING.delete(lock); }
  }
  list(): SocialPostJob[] { return structuredClone(Object.values(this.read())); }
  get(id: string): SocialPostJob { const j=this.read()[id]; if (!j) throw new Error('Unknown social post'); return structuredClone(j); }
  publicList(): SocialPostJob[] { return this.list().map(j => ({...j,destinations:Object.fromEntries(Object.entries(j.destinations).map(([p,a]) => [p,{state:a.state,attemptId:a.attemptId,receipt:a.receipt,blocker:a.blocker}]))})); }
  createDraft(input: unknown): SocialPostJob {
    const p = socialPostPackage(this.deps.mediaRoot,input);
    return this.change(jobs => {
      const duplicate=Object.values(jobs).find(j=>j.revisionHash===revisionHash(p));if(duplicate)return duplicate;
      const j: SocialPostJob={id:randomUUID(),package:p,revisionHash:revisionHash(p),state:'draft',createdAt:this.now(),destinations:Object.fromEntries(p.destinations.map(d => [d.provider,{state:'pending'}]))}; jobs[j.id]=j; return j;
    });
  }
  validate(id: string): SocialPostJob {
    const j=this.get(id);
    if (revisionHash(j.package)!==j.revisionHash || (j.approval && j.approval.revisionHash!==j.revisionHash)) throw new Error('Approved revision changed');
    socialMediaBytes(this.deps.mediaRoot,j.package.media); if (j.package.cover) socialMediaBytes(this.deps.mediaRoot,j.package.cover);
    return j;
  }
  approve(id: string, revision: string, actor: SocialActor): SocialPostJob {
    if (actor.kind!=='owner' || !actor.id) throw new Error('Owner approval required');
    this.validate(id);
    return this.change(jobs => {
      const j=jobs[id]; if (!j || !['draft','changes-requested'].includes(j.state) || revision!==j.revisionHash || Date.parse(j.package.scheduledAt)<=this.now()) throw new Error('Revision is stale or schedule has passed; prepare a new draft');
      j.approval={id:randomUUID(),owner:actor.id,approvedAt:this.now(),revisionHash:j.revisionHash}; j.state='scheduled'; return j;
    });
  }
  cancel(id: string): SocialPostJob {
    return this.change(jobs => { const j=jobs[id]; if (!j) throw new Error('Unknown social post'); j.state='cancelled'; for (const a of Object.values(j.destinations)) if (['pending','blocked','failed'].includes(a.state)) a.state='cancelled'; return j; });
  }
  feedback(id: string, text: string, actor: SocialActor): SocialPostJob {
    if (actor.kind!=='owner' || typeof text!=='string' || !text.trim() || text.length>4000) throw new Error('Owner feedback required');
    return this.change(jobs => { const j=jobs[id]; if (!j || !['draft','scheduled','overdue','changes-requested'].includes(j.state)) throw new Error('Post already started; cancel remaining work instead'); j.state='changes-requested'; j.feedback=text; delete j.approval; return j; });
  }
  transition(id: string, from: SocialPostJob['state'][], to: SocialPostJob['state']): SocialPostJob | null {
    return this.change(jobs => { const j=jobs[id]; if (!j || !from.includes(j.state)) return null; j.state=to; if (to==='handed-off') j.handedOffAt=this.now(); return j; });
  }
  claim(id: string,p: SocialProvider,startedAt=this.now()): string | null {
    return this.change(jobs => { const j=jobs[id], a=j?.destinations[p]; if (!j?.approval || !['scheduled','handed-off'].includes(j.state) || !a || a.state!=='pending') return null;
      const attemptId=randomUUID(); a.state='uploading'; a.attemptId=attemptId;a.startedAt=startedAt; return attemptId; });
  }
  authorizeContinuation(id:string,actor:SocialActor,now=this.now()):SocialPostJob {
    if(actor.kind!=='owner'||!actor.id)throw new Error('Owner continuation required');
    this.validate(id);
    return this.change(jobs=>{const j=jobs[id];if(!j?.approval||!['overdue','cancelled','handed-off','recovering'].includes(j.state))throw new Error('Existing approved attempts required');
      const attemptIds=Object.values(j.destinations).filter(a=>a.attemptId&&a.transport&&['needs-reconciliation','processing'].includes(a.state)).map(a=>a.attemptId!);
      if(!attemptIds.length)throw new Error('No existing attempt can continue');
      j.continuation={owner:actor.id,confirmedAt:now,expiresAt:now+15*60000,revisionHash:j.revisionHash,attemptIds};j.state='recovering';return j;
    });
  }
  updateAttempt(id: string,p: SocialProvider,attemptId: string, patch: Partial<SocialAttempt>): void {
    this.change(jobs => { const j=jobs[id], a=j?.destinations[p]; if (!a || a.attemptId!==attemptId || a.state==='published') return;
      Object.assign(a,patch,{attemptId}); if (Object.values(j.destinations).every(x => x.state==='published')) j.state='complete'; });
  }
  block(id: string,p: SocialProvider,blocker: string): void {
    this.change(jobs => { const a=jobs[id]?.destinations[p]; if (a?.state==='pending') {a.state='blocked';a.blocker=blocker;} });
  }
}
