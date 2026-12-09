import { officeRoleOf, type OfficeIdentity } from './officeRoles';
export const SALES_ORIGIN='https://sales.logicatechnology.com';
export const SALES_ROLES=['inquiries','quotes','booking'] as const;
export type SalesRole=typeof SALES_ROLES[number];
export type SalesMode='draft'|'auto'|'off';
export interface SalesConversation{
  psid:string;clientName?:string;role:SalesRole;state:string;owner:string;version:number;client_at:number;updated_at:number;due_at:number;
  reason:string;review_required:number;lastMessage:string;lastMessageAt:number;lastInboundSeq:number;seenInboundSeq:number;unread:number;
  pendingClientReply?:boolean;
}
export interface SalesPage{conversations:SalesConversation[];total:number;nextCursor:string|null;serverNow:number}
export interface SalesMetaAccount{id:string;name:string;postingPermission:boolean}
export interface SalesMetaStatus{state:'checking'|'verified'|'unavailable';checkedAt:number|null;facebook:SalesMetaAccount|null;instagram:SalesMetaAccount|null}
export interface SalesStatus{roles:SalesRole[];unread:Partial<Record<SalesRole,number>>;totals?:Partial<Record<SalesRole,number>>;needsAnswer?:Partial<Record<SalesRole,number>>;latestInboundSeq?:Partial<Record<SalesRole,number>>;noticeRevision?:Partial<Record<SalesRole,number>>;meta?:SalesMetaStatus;mode:SalesMode;ready:boolean;serverNow:number}
export interface SalesDetail{conversation:SalesConversation;messages:{mid:string;direction:string;text:string;at:number;attachment:number;delivery_seq:number;seen:number;imageUrls?:string[]}[];nextMessageCursor:number|null;draft:string;receipts:{id:string;status:string;mid:string|null;finished_at:number|null}[];unresolvedAttempt:{id:string;status:string;started_at:number}|null}
export interface SalesHandoff{movedToRole:SalesRole}
export type SalesDetailResult=SalesDetail|SalesHandoff;
export function salesImageUrls(value:unknown):string[]{
  if(value===undefined)return [];if(!Array.isArray(value)||value.length>10)throw new Error('Invalid image previews');
  return value.map(v=>{if(typeof v!=='string'||v.length>4096||/[\u0000-\u0020\u007f]/.test(v))throw new Error('Invalid image URL');const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password||u.port||!['fbcdn.net','fbsbx.com'].some(host=>u.hostname===host||u.hostname.endsWith('.'+host)))throw new Error('Invalid image destination');return u.href;});
}
export const SALES_NAMES:Record<SalesRole,string>={inquiries:'Lockon',quotes:'Feldt',booking:'Mileina'};
export function salesInboxAlerts(previous:SalesStatus|null,next:SalesStatus):SalesRole[]{return next.roles.filter(role=>{
  const unread=next.unread[role]??0,needs=next.needsAnswer?.[role]??0;
  if(!previous)return unread>0||needs>0;
  return (next.noticeRevision?.[role]??0)>(previous.noticeRevision?.[role]??0)||unread>(previous.unread[role]??0)||needs>(previous.needsAnswer?.[role]??0)||(next.latestInboundSeq?.[role]??0)>(previous.latestInboundSeq?.[role]??0);
});}
export function salesClientLabel(c:Pick<SalesConversation,'psid'|'clientName'>){return c.clientName?.trim()||'Client '+c.psid;}
export function salesRoleFor(member:OfficeIdentity):SalesRole|null{const id=officeRoleOf(member)?.id;return id==='inquiries'||id==='quotes'||id==='booking'?id:null;}
export class SalesSelection{private revision=0;private psid:string|null=null;select(psid:string|null){this.psid=psid;return ++this.revision;}current(revision:number,psid:string){return revision===this.revision&&psid===this.psid;}}
export function salesNextAction(c:Pick<SalesConversation,'state'|'owner'|'due_at'|'review_required'|'reason'|'pendingClientReply'>,now:number,mode:SalesMode,ready=true){
  if(c.state==='unknown')return {label:'Needs your answer',detail:c.reason||'Check the earlier delivery before another reply.',tone:'attention'};
  if(c.state==='human'&&c.pendingClientReply===false)return {label:'Handled by team',detail:'The team has replied. Sales remains paused until Resume Sales; no automatic follow-up is queued.',tone:'neutral'};
  if(c.review_required)return {label:'Review attachment',detail:'Review an image preview in the secure inbox, or the original attachment in Messenger. Then choose Reviewed attachment; resume Sales when ready.',tone:'attention'};
  if(c.state==='attention')return {label:'Needs your answer',detail:c.reason||'Review this conversation before another reply.',tone:'attention'};
  if(c.owner==='human'||c.state==='human')return {label:'Needs your answer',detail:c.reason||'You / team are handling this chat. Sales stays paused until Resume Sales.',tone:'attention'};
  if(c.state==='closed')return {label:'Closed',detail:'No pending question. A new client message reopens this conversation.',tone:'neutral'};
  if(c.state==='replied')return {label:'Waiting for client',detail:'Reply confirmed by Messenger. No follow-up will be sent unless the client messages again.',tone:'good'};
  if(c.state==='draft')return {label:'For review',detail:'Review the exact reply and client before approving.',tone:'attention'};
  if(c.state==='sending')return {label:'Sending',detail:'Waiting for the Messenger receipt. Do not resend.',tone:'neutral'};
  if(mode==='off')return {label:'Waiting for team',detail:'Sales is paused. Open the inbox to resume or reply yourself.',tone:'attention'};
  if(!ready)return {label:'Waiting for team',detail:'Reply setup needs attention. Check Connection & mode in the inbox.',tone:'attention'};
  if(c.state==='preparing')return {label:'Preparing reply',detail:mode==='draft'?'Preparing a draft for your review.':'Preparing the fallback reply.',tone:'neutral'};
  const seconds=Math.max(0,Math.ceil((c.due_at-now)/1000));
  return {label:'Waiting for team',detail:seconds?`Fallback in ${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}${mode==='draft'?' · draft for review':''}`:'Fallback due · waiting for server to prepare a reply',tone:'neutral'};
}
