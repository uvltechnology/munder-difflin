import { salesRoleFor,type SalesRole } from '@shared/salesInbox';
import type { OfficeIdentity } from '@shared/officeRoles';
import { useSalesInbox } from '../../hooks/useSalesInbox';
import { useStore } from '../../store/store';
import { openSalesConversation } from './salesNavigation';
export function SalesUnreadBadge({member,agentId,passive}:{member:OfficeIdentity;agentId?:string;passive?:boolean}){const role=salesRoleFor(member);return role?<Badge role={role} agentId={agentId} passive={passive}/>:null;}
function Badge({role,agentId,passive}:{role:SalesRole;agentId?:string;passive?:boolean}){
  const inbox=useSalesInbox(),count=inbox.status?.unread[role]??0,needs=inbox.status?.needsAnswer?.[role]??0,total=inbox.status?.totals?.[role];
  const allowed=inbox.status?.roles.includes(role),label=inbox.connected?(allowed?(count?`● ${count} unread${needs?` · ${needs} needs you`:''}`:needs?`${needs} needs your answer`:total===0?'Inbox · empty':total?`${total} chat · read`:'Inbox · read'):'Inbox · no access'):(inbox.status?`${count} unread · offline`:'Inbox · connect');
  const title=inbox.connected?`${total??0} assigned chats · ${count} unread Messenger messages · ${needs} need your answer · Open this Sales inbox`:(inbox.error||'Checking Sales inbox connection');
  const active=inbox.connected&&allowed&&(count||needs);
  // A pill of fixed height that never outgrows its parent: the label ellipsises instead of spilling over its neighbours.
  // Unread = blue, needs-your-answer = amber (the theme's own amber with its dark on-accent ink, so it reads in light and dark),
  // nothing waiting = quiet text. (`#2563eb` is pinned by the display test.)
  const style={font:'inherit',fontSize:11,lineHeight:'18px',height:18,boxSizing:'border-box' as const,display:'inline-block',maxWidth:'100%',minWidth:0,overflow:'hidden',textOverflow:'ellipsis',verticalAlign:'middle',border:'none',background:active?(count?'#2563eb':'var(--cth-lemon)'):'transparent',color:active?(count?'#fff':'var(--cth-on-accent)'):'var(--cth-ink-500)',fontWeight:active?600:400,borderRadius:999,padding:active?'0 9px':'0 2px',cursor:'pointer',whiteSpace:'nowrap' as const};
  if(passive)return <span data-sales-unread={role} title={title} style={style}>{label}</span>;
  return <button type="button" data-sales-unread={role} title={title} onClick={e=>{e.stopPropagation();if(agentId)openSalesConversation(useStore.getState(),agentId);}} style={style}>{label}</button>;
}
