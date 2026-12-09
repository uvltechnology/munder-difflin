import { useState } from 'react';
import { SALES_ORIGIN } from '@shared/salesInbox';
import { useSalesInbox,resetSalesInbox } from '../../hooks/useSalesInbox';
export function salesServerOrigin(value:string):string|null{return value.trim().replace(/\/$/,'')===SALES_ORIGIN?SALES_ORIGIN:null;}
export function SalesServerSettings(){
  const inbox=useSalesInbox(),[code,setCode]=useState(''),[note,setNote]=useState(''),[busy,setBusy]=useState(false);
  async function pair(){setBusy(true);setNote('');const value=code.trim();setCode('');try{await window.cth.salesPair(value);resetSalesInbox();setNote('Connected. Open a Sales employee → Client conversations.');}catch(e){setNote(e instanceof Error?e.message:'Could not pair the Sales inbox');}finally{setBusy(false);}}
  return <section style={{padding:20,maxWidth:660,lineHeight:1.7}}>
    <h2 style={{marginTop:0}}>Sales · Messenger inbox</h2>
    <p>Lockon handles inquiries, Feldt handles quotes, and Mileina handles bookings. The server receives messages while Logica is closed.</p>
    <p role="status">{inbox.connected?'● Desktop connected':'○ Desktop not connected'}{inbox.verifiedAt?' · Last checked '+new Date(inbox.verifiedAt).toLocaleTimeString():''}</p>
    <p>1. Open the protected inbox → <strong>Connect Logica desktop</strong> → Create pairing code.</p>
    <button type="button" onClick={()=>void window.cth.openExternal(SALES_ORIGIN)}>Open protected Sales inbox ↗</button>
    <label style={{display:'block',marginTop:18}}>2. Paste the one-time pairing code
      <input type="password" autoComplete="off" value={code} maxLength={24} onChange={e=>setCode(e.target.value)} placeholder="24-character code · expires in 5 minutes" style={{display:'block',width:'100%',padding:10,marginTop:8}}/>
    </label>
    <button type="button" onClick={()=>void pair()} disabled={busy||!/^[a-f0-9]{24}$/.test(code.trim())}>{busy?'Connecting…':'Connect employee inboxes'}</button>{inbox.status&&<button type="button" disabled={busy} onClick={()=>{void window.cth.salesDisconnect().then(()=>{resetSalesInbox();setNote('Disconnected on this computer. The Sales server keeps running.');});}} style={{marginLeft:8}}>Disconnect desktop</button>}
    <p role="status">{note||inbox.error}</p>
    <p style={{fontSize:12,color:'var(--cth-ink-500)'}}>This read-only connection displays chats and saves Read status. Reply editing, takeover and exact-send approval open the protected inbox. Device access is encrypted on this computer and can be revoked there. Meta and Gemini keys stay on the server.</p>
  </section>;
}
