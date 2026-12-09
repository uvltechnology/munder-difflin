import {useSalesInbox,refreshSalesInbox} from '../hooks/useSalesInbox';
import {SALES_ORIGIN} from '@shared/salesInbox';
import {SocialPlatformMark} from './SocialStatusIcons';
import {metaServerIndicator} from './metaServerStatus';
export function MetaServerAccountCard({provider}:{provider:'facebook'|'instagram'}){
  const inbox=useSalesInbox(),state=metaServerIndicator(inbox.status?.meta,inbox.connected,provider),label=provider==='facebook'?'Facebook':'Instagram';
  return <section className="social-platform-card" aria-label={label+' server connection'}><div className="social-platform-heading"><SocialPlatformMark provider={provider}/><strong>{label}</strong><span className={'social-state-badge '+state.account.tone} role="status">{state.account.label}</span></div><dl className="social-status-facts social-settings-facts"><div><dt>Connection source</dt><dd>Logica server · Meta API</dd></div><div><dt>Server</dt><dd className={state.transport.tone}>{state.transport.label}</dd></div><div><dt>Account</dt><dd>{state.account.identity||'Not verified yet'}</dd></div><div><dt>Posting</dt><dd className={state.access.tone}>{state.access.label}</dd></div><div><dt>Last verified</dt><dd>{state.lastVerified.label}</dd></div></dl><small>{state.detail}</small><div className="social-platform-actions"><button type="button" onClick={()=>void refreshSalesInbox()}>Refresh server status</button><button type="button" onClick={()=>void window.cth.openExternal(SALES_ORIGIN)}>Open server settings</button></div></section>;
}
