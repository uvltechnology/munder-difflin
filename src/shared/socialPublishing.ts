import { createHash } from 'node:crypto';
import type { SocialProvider } from './socialConnections';
export interface SocialMedia { path: string; sha256: string; size: number }
export interface SocialDestination { provider: SocialProvider; platformId: string }
export interface SocialPostPackage {
  media: SocialMedia; cover?: SocialMedia; title: string; caption: string;
  destinations: SocialDestination[]; visibility: 'public'|'unlisted'|'private';
  disclosures: { madeForKids: boolean; synthetic: boolean; paidPromotion: boolean };
  scheduledAt: string; timezone: 'Asia/Manila';
}
export type SocialAttemptState = 'pending'|'uploading'|'processing'|'published'|'blocked'|'failed'|'needs-reconciliation'|'cancelled';
export interface SocialReceipt { id: string; url: string }
export interface SocialAttempt {
  state: SocialAttemptState; attemptId?: string; receipt?: SocialReceipt; blocker?: string;
  startedAt?: number;
  /** Provider upload session URLs are main-only; public views omit this field. */
  transport?: Record<string,string>;
}
export interface SocialPostJob {
  id: string; package: SocialPostPackage; revisionHash: string;
  state: 'draft'|'scheduled'|'handed-off'|'overdue'|'recovering'|'changes-requested'|'cancelled'|'complete';
  createdAt: number; handedOffAt?: number;
  approval?: { id: string; owner: string; approvedAt: number; revisionHash: string };
  continuation?: { owner:string; confirmedAt:number; expiresAt:number; revisionHash:string; attemptIds:string[] };
  destinations: Partial<Record<SocialProvider,SocialAttempt>>;
  feedback?: string;
}
/** Explicit canonical publish fields; unknown draft metadata cannot acquire approval. */
export function revisionHash(p: SocialPostPackage): string {
  const media = (m: SocialMedia) => ({path:m.path,sha256:m.sha256,size:m.size});
  return createHash('sha256').update(JSON.stringify({media:media(p.media),cover:p.cover ? media(p.cover) : null,title:p.title,caption:p.caption,
    destinations:p.destinations.map(d => ({provider:d.provider,platformId:d.platformId})).sort((a,b) => a.provider.localeCompare(b.provider)),
    visibility:p.visibility,disclosures:{madeForKids:p.disclosures.madeForKids,synthetic:p.disclosures.synthetic,paidPromotion:p.disclosures.paidPromotion},scheduledAt:p.scheduledAt,timezone:p.timezone})).digest('hex');
}
export function manilaSchedule(dateTime: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:\+08:00|Z)$/.test(dateTime)) throw new Error('Choose an exact date and time in Asia/Manila');
  const ms = Date.parse(dateTime);
  if (!Number.isFinite(ms)) throw new Error('Invalid scheduled date');
  // Date.parse normalizes impossible dates; require exact round-trip wall time.
  const utc = new Date(ms + (dateTime.endsWith('+08:00') ? 8*3600000 : 0)).toISOString().slice(0,19);
  const wall = dateTime.replace(/(?:\+08:00|Z)$/,'');
  if (utc !== (wall.length === 16 ? `${wall}:00` : wall)) throw new Error('Invalid scheduled date');
  return new Date(ms).toISOString();
}
