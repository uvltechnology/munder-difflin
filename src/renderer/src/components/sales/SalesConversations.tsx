import { useEffect,useRef,useState } from 'react';
import { SALES_NAMES,SALES_ORIGIN,SalesSelection,salesNextAction,salesClientLabel,type SalesRole,type SalesPage,type SalesDetail } from '@shared/salesInbox';
import { useSalesInbox,refreshSalesInbox } from '../../hooks/useSalesInbox';
import './salesConversations.css';
import {SalesImage} from './SalesImage';
import {useStore} from '../../store/store';
import {openSalesRole,takeSalesTarget} from './salesNavigation';
const time=(value:number)=>new Date(value).toLocaleString('en-PH',{timeZone:'Asia/Manila',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' Manila';
export function SalesConversations({role}:{role:SalesRole}){
  const inbox=useSalesInbox(),[page,setPage]=useState<SalesPage|null>(null),[detail,setDetail]=useState<SalesDetail|null>(null),[error,setError]=useState(''),[now,setNow]=useState(Date.now()),[loading,setLoading]=useState(false);
  const selection=useRef(new SalesSelection()),selected=useRef<string|null>(null),currentDetail=useRef(detail),loadRun=useRef(0),olderPages=useRef(false),olderMessages=useRef(false);currentDetail.current=detail;
  const serverTime=now+(inbox.status&&inbox.verifiedAt?inbox.status.serverNow-inbox.verifiedAt:0);
  const [handoff,setHandoff]=useState<{psid:string;role:SalesRole|null}|null>(null);
  // Keep the consumed navigation intent through StrictMode's effect replay.
  const handoffTarget=useRef<{role:SalesRole;psid:string}|null>(null);
  function moved(id:string,destination:SalesRole|null){selection.current.select(null);selected.current=null;currentDetail.current=null;olderMessages.current=false;setDetail(null);setLoading(false);setError('');setHandoff({psid:id,role:destination});setPage(p=>p?{...p,total:Math.max(0,p.total-(p.conversations.some(c=>c.psid===id)?1:0)),conversations:p.conversations.filter(c=>c.psid!==id)}:p);void refreshSalesInbox();}
  async function open(id:string){const run=selection.current.select(id);selected.current=id;setLoading(true);setError('');setHandoff(null);if(currentDetail.current?.conversation.psid!==id)setDetail(null);try{const d=await window.cth.salesDetail(role,id);if(selection.current.current(run,id)){if('movedToRole' in d){moved(id,d.movedToRole);return;}olderMessages.current=false;setDetail(d);setLoading(false);}}catch(e){if(selection.current.current(run,id)){const message=e instanceof Error?e.message:'Could not load conversation';if(message.includes('Conversation moved'))moved(id,null);else{setError(message);setLoading(false);}}}}
  async function refresh(cursor?:string,background=false){if(background&&(olderPages.current||olderMessages.current)){if(selected.current&&!olderMessages.current)await open(selected.current);return;}const run=++loadRun.current;try{if(typeof window.cth.salesQueue!=='function')throw new Error('Restart Logica to activate Client conversations, then connect this computer in Settings → Sales.');const next=await window.cth.salesQueue(role,cursor);if(run!==loadRun.current)return;olderPages.current=!!cursor;setPage(old=>cursor&&old?{...next,conversations:[...old.conversations,...next.conversations.filter(c=>!old.conversations.some(x=>x.psid===c.psid))]}:next);setError('');if(selected.current&&!cursor)await open(selected.current);}catch(e){if(run===loadRun.current)setError(e instanceof Error?e.message:'Could not refresh inbox');}}
  async function loadHistory(){const shown=currentDetail.current;if(!shown?.nextMessageCursor)return;const id=shown.conversation.psid,run=selection.current.select(id);setLoading(true);try{const d=await window.cth.salesDetail(role,id,shown.nextMessageCursor);if(selection.current.current(run,id)&&currentDetail.current===shown){if('movedToRole' in d){moved(id,d.movedToRole);return;}olderMessages.current=true;setDetail({...d,messages:[...d.messages,...shown.messages.filter(m=>!d.messages.some(x=>x.mid===m.mid))]});}}catch(e){if(selection.current.current(run,id)){if(e instanceof Error&&e.message.includes('Conversation moved'))moved(id,null);else setError(e instanceof Error?e.message:'Could not load message history');}}finally{if(selection.current.current(run,id))setLoading(false);}}
  useEffect(()=>{selection.current.select(null);selected.current=null;currentDetail.current=null;olderPages.current=false;olderMessages.current=false;setDetail(null);setPage(null);setLoading(false);setError('');setHandoff(null);const target=takeSalesTarget(role)??(handoffTarget.current?.role===role?handoffTarget.current.psid:null);handoffTarget.current=target?{role,psid:target}:null;if(target)void open(target);void refresh();const interval=setInterval(()=>{if(!document.hidden)void refresh(undefined,true);},10000);const clock=setInterval(()=>setNow(Date.now()),1000);return()=>{clearInterval(interval);clearInterval(clock);loadRun.current++;selection.current.select(null);};},[role]);
  useEffect(()=>{
    const displayed=detail,seqs=(detail?.messages??[]).filter(m=>m.direction==='in'&&!m.seen).map(m=>m.delivery_seq).slice(0,100);if(!displayed||displayed.conversation.role!==role||!seqs.length||!inbox.connected)return;
    let cancelled=false;
    let acknowledging=false;const acknowledge=()=>{if(cancelled||acknowledging||document.hidden||!document.hasFocus()||currentDetail.current!==displayed)return;acknowledging=true;void window.cth.salesSeen(role,displayed.conversation.psid,seqs).then(c=>{if(cancelled||currentDetail.current!==displayed)return;setDetail({...displayed,messages:displayed.messages.map(m=>seqs.includes(m.delivery_seq)?{...m,seen:1}:m),conversation:{...displayed.conversation,seenInboundSeq:c.seenInboundSeq,unread:c.unread}});setPage(p=>p?{...p,conversations:p.conversations.map(row=>row.psid===c.psid?c:row)}:p);void refreshSalesInbox();}).catch(()=>{acknowledging=false;if(!cancelled)setError('Read status was not saved. Reopen this conversation when connected.');});};
    const frame=requestAnimationFrame(acknowledge);document.addEventListener('visibilitychange',acknowledge);window.addEventListener('focus',acknowledge);return()=>{cancelled=true;cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',acknowledge);window.removeEventListener('focus',acknowledge);};
  },[detail,inbox.connected,role]);
  const c=detail?.conversation,next=c?salesNextAction(c,serverTime,inbox.status?.mode??'off',inbox.status?.ready??false):null;
  // Layout state. These hooks come AFTER every existing one on purpose (the display test feeds useState by position).
  // In a narrow panel the list and the chat take turns (master → detail); `chatOpen` says which one is showing.
  const chatPane=useRef<HTMLElement>(null),chatOpen=!!detail||(loading&&!!selected.current);
  const total=page?.total??0,unread=inbox.status?.unread[role]??0,plural=(n:number,word:string)=>`${n} ${word}${n===1?'':'s'}`;
  function back(){selection.current.select(null);selected.current=null;olderMessages.current=false;setDetail(null);setLoading(false);setError('');}
  // A chat reads from the bottom: when a conversation is opened, land on the latest message and the reply button.
  useEffect(()=>{const pane=chatPane.current;if(pane&&c?.psid)pane.scrollTop=pane.scrollHeight;},[c?.psid]);
  return <section className="sales-conversations" aria-label={`${SALES_NAMES[role]} client conversations`}>
    <header><div><h2>Client conversations</h2><small>Assigned to {SALES_NAMES[role]} · server inbox</small></div><button onClick={()=>{void refreshSalesInbox();void refresh();}}>Refresh</button></header>
    <div className="sales-status">
      <p className={'sales-chip '+(inbox.connected?'sales-connection':'sales-warning')} role="status">{inbox.connected?'● Connected':'○ Offline / not paired'} · {inbox.verifiedAt?'Last checked '+time(inbox.verifiedAt):'Pair this computer in Settings → Sales.'}{!inbox.connected&&inbox.status?' · showing saved view':''}</p>
      <p className="sales-chip sales-mode" data-mode={inbox.status?.mode??'off'}>{inbox.status?.mode==='auto'?'Automatic replies on - Sales responds after the fallback wait':inbox.status?.mode==='draft'?'Draft mode - replies need your review before sending':'Sales replies paused'}</p>
    </div>
    <nav aria-label="Sales inboxes" className="sales-role-navigation">{inbox.status?.roles?.map(destination=><button key={destination} aria-current={destination===role?'page':undefined} onClick={()=>openSalesRole(useStore.getState(),destination)}>{SALES_NAMES[destination]} · {inbox.status?.totals?.[destination]??0} chat{(inbox.status?.needsAnswer?.[destination]??0)>0?` · ${inbox.status?.needsAnswer?.[destination]} needs your answer`:''}{(inbox.status?.unread[destination]??0)>0?` · ${inbox.status?.unread[destination]} unread`:''}</button>)}</nav>
    {(error||inbox.error)&&<p className="sales-warning" role="alert">{error||inbox.error}</p>}
    {handoff&&<p className="sales-note" role="status">{handoff.role?`This conversation is now assigned to ${SALES_NAMES[handoff.role]}.`:'This conversation is no longer in this inbox. Check the Sales inboxes above.'}{handoff.role&&<button onClick={()=>openSalesRole(useStore.getState(),handoff.role!,handoff.psid)}>Open {SALES_NAMES[handoff.role]} conversation</button>}</p>}
    <div className="sales-inbox-columns" data-view={chatOpen?'chat':'list'}><aside aria-label="Client list">
      <p className="sales-list-head">{plural(total,'conversation')} · {plural(unread,'unread message')}</p>
      {olderPages.current&&<p className="sales-note">Browsing older conversations · Refresh to return to the latest list.</p>}
      {!page&&!error&&!inbox.error&&<p className="sales-empty">Loading conversations…</p>}
      {page?.conversations.map(row=>{const na=salesNextAction(row,serverTime,inbox.status?.mode??'off',inbox.status?.ready??false);return <button key={row.psid} className={'sales-thread '+(row.psid===c?.psid?'selected':'')} aria-current={row.psid===c?.psid?'true':undefined} data-unread={row.unread?'true':undefined} onClick={()=>void open(row.psid)}>
        <strong>{salesClientLabel(row)}</strong><span className={row.unread?'sales-new':'sales-read'}>{row.unread?`● New · ${row.unread} unread`:'Read'}</span><span className="sales-preview">{row.lastMessage||'Attachment / retained content'}</span><small>{time(row.lastMessageAt)}</small><small className="sales-thread-state" data-tone={na.tone}>Assigned: {SALES_NAMES[row.role]} · {na.label}</small>
      </button>;})}
      {page&&!page.total&&<p className="sales-empty">No conversations assigned to {SALES_NAMES[role]} right now.<small>Check the Sales inboxes above; a chat may be assigned to Feldt or Mileina.</small></p>}
      {page?.nextCursor&&<button className="sales-more" onClick={()=>void refresh(page.nextCursor!)}>Load older conversations</button>}
    </aside><article className="sales-chat" aria-busy={loading} data-empty={detail?undefined:'true'} ref={chatPane}>
      <div className="sales-chat-bar"><button className="sales-back" onClick={back}>← All conversations</button>{detail&&<div className="sales-chat-title" title={`Messenger ID: ${c!.psid}`}><h3>{salesClientLabel(c!)}</h3><small>Assigned: {SALES_NAMES[c!.role]} · <span className={c!.unread?'sales-new':'sales-read'}>{c!.unread?'New':'Read'}</span></small></div>}{detail&&<span className="sales-chip sales-state" data-tone={next!.tone}>{next!.label}</span>}</div>
      {!detail?<p className="sales-empty">{loading?'Opening conversation…':'Choose a client to open the full conversation. Opening an employee card does not mark messages read.'}</p>:<div className="sales-chat-body">
        <div className={'sales-next '+(next!.tone==='attention'?'attention':'')} role="status"><strong>{next!.label}</strong><p>{next!.detail}</p></div>
        {olderMessages.current&&<p className="sales-note">Browsing message history · Refresh to see the latest chat. Unread counts keep updating.</p>}
        {detail.nextMessageCursor&&<button className="sales-more" disabled={loading} onClick={()=>void loadHistory()}>Load older messages</button>}
        <div className="sales-message-list">{detail.messages.map(m=><div key={m.mid} className={'sales-message '+(m.direction==='out'?'out':'')}><small>{m.direction==='in'?salesClientLabel(c!):'Page reply'} · {time(m.at)}</small><p>{m.attachment&&m.text==='[Attachment: owner review required]'?(m.direction==='out'?'[Page attachment]':'[Attachment received]'):m.text||'[Content removed after retention period]'}</p>{m.imageUrls?.map((url,index)=><SalesImage key={url} url={url} index={index}/>)}{!!m.attachment&&<strong>{m.direction==='out'?(m.imageUrls?.length?'Image sent by Page':'Attachment sent by Page'):(m.imageUrls?.length?'Image received':'Attachment received')}</strong>}{m.direction==='in'&&!!m.attachment&&!m.imageUrls?.length&&<small>Open the original attachment in Messenger to review it.</small>}</div>)}</div>
        <div className="sales-reply">
          <h4>{detail.draft?'Reply for review':'Reply to this client'}</h4>
          {detail.draft&&<textarea aria-label="Exact reply draft" value={detail.draft} readOnly rows={4}/>}
          <p>Replies are written and approved in the secure inbox, so you and the team always see the same conversation.</p>
          <button className="sales-primary" onClick={()=>void window.cth.openExternal(SALES_ORIGIN+'/#conversation='+c!.psid)}>{next!.label==='Review attachment'?'Review attachment in inbox ↗':next!.label==='Handled by team'?'Open team conversation ↗':'Open reply box / review reply ↗'}</button>
          {/* Sent replies already show as "Page reply" bubbles above, so their raw message-id receipts are not listed.
              Only a delivery that was NOT confirmed is surfaced, as a plain warning (the id stays in the tooltip). */}
          {detail.receipts.filter(r=>r.status!=='sent').map(r=><p key={r.id} className="sales-warning sales-receipt" role="alert" title={r.mid?`Message ID: ${r.mid}`:undefined}>⚠ Delivery {r.status} · verify before resending</p>)}
        </div>
      </div>}
    </article></div>
  </section>;
}
