import {useTikTokStatus,refreshTikTokStatus} from '../hooks/useTikTokStatus';
import {MARKETING_ORIGIN} from '@shared/marketingJobs';
import {SocialPlatformMark} from './SocialStatusIcons';
import {tiktokServerIndicator} from './tiktokServerStatus';
export function TikTokServerAccountCard(){
 const data=useTikTokStatus(),state=tiktokServerIndicator(data.status,data.connected);
 return <section className="social-platform-card" aria-label="TikTok server connection"><div className="social-platform-heading"><SocialPlatformMark provider="tiktok"/><strong>TikTok</strong><span className={'social-state-badge '+state.account.tone} role="status">{state.account.label}</span></div><dl className="social-status-facts social-settings-facts"><div><dt>Connection source</dt><dd>Logica server · TikTok Business API</dd></div><div><dt>Server</dt><dd className={state.transport.tone}>{state.transport.label}</dd></div><div><dt>Account</dt><dd>{state.account.identity||'Not verified yet'}</dd></div><div><dt>Posting</dt><dd className={state.access.tone}>{state.access.label}</dd></div><div><dt>Last verified</dt><dd>{state.lastVerified.label}</dd></div></dl><small>{state.detail}</small><div className="social-platform-actions"><button type="button" onClick={()=>void refreshTikTokStatus()}>Refresh server status</button><button type="button" onClick={()=>void window.cth.openExternal(MARKETING_ORIGIN+'/#tiktok')}>Open TikTok API settings ↗</button></div></section>;
}
