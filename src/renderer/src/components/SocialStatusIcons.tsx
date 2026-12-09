import {useTikTokStatus} from '../hooks/useTikTokStatus';
import {tiktokServerIndicator} from './tiktokServerStatus';
import { useId } from 'react';
import type { BrowserProvider } from '@shared/browserSession';
import { useBrowserStatus } from '@/hooks/useBrowserStatus';
import { browserSessionLabel, browserTransportIndicator, socialIndicator } from './socialStatus';
import {useSalesInbox} from '../hooks/useSalesInbox';
import {metaServerIndicator} from './metaServerStatus';
import './socialStatus.css';

const PROVIDERS: BrowserProvider[] = ['facebook', 'instagram', 'tiktok', 'youtube'];
export function SocialPlatformMark({ provider }: { provider: BrowserProvider }) {
  const gradient = useId();
  return <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    {provider === 'facebook' && <><circle cx="12" cy="12" r="11" fill="#1877f2" /><path fill="#fff" d="M13.7 22v-8.5h2.8l.4-3.3h-3.2V8.1c0-1 .3-1.7 1.7-1.7h1.7v-3c-.3 0-1.3-.1-2.5-.1-2.5 0-4.3 1.5-4.3 4.4v2.5H7.5v3.3h2.8V22z" /></>}
    {provider === 'instagram' && <>
      <defs><linearGradient id={gradient} x1="0" y1="1" x2="1" y2="0"><stop stopColor="#ffb140" /><stop offset=".45" stopColor="#e1306c" /><stop offset="1" stopColor="#833ab4" /></linearGradient></defs>
      <rect x="1" y="1" width="22" height="22" rx="6" fill={`url(#${gradient})`} /><rect x="5.5" y="5.5" width="13" height="13" rx="4" fill="none" stroke="#fff" strokeWidth="1.8" /><circle cx="12" cy="12" r="3.3" fill="none" stroke="#fff" strokeWidth="1.8" /><circle cx="16.8" cy="7.4" r="1.1" fill="#fff" />
    </>}
    {provider === 'tiktok' && <>
      <rect x="1" y="1" width="22" height="22" rx="6" fill="#17171c" />
      <path fill="#25f4ee" d="M12 5h3c.2 2 1.5 3.2 3.3 3.5v3a8 8 0 0 1-3.3-1v5a5 5 0 1 1-5-5v3a2 2 0 1 0 2 2z" transform="translate(-.6 -.4)" />
      <path fill="#fe2c55" d="M12 5h3c.2 2 1.5 3.2 3.3 3.5v3a8 8 0 0 1-3.3-1v5a5 5 0 1 1-5-5v3a2 2 0 1 0 2 2z" transform="translate(.6 .4)" />
      <path fill="#fff" d="M12 5h3c.2 2 1.5 3.2 3.3 3.5v3a8 8 0 0 1-3.3-1v5a5 5 0 1 1-5-5v3a2 2 0 1 0 2 2z" />
    </>}
    {provider === 'youtube' && <><rect x="1" y="4" width="22" height="16" rx="5" fill="#f03" /><path fill="#fff" d="m10 8 7 4-7 4z" /></>}
  </svg>;
}

export function SocialStatusIcons() {
  const inbox=useSalesInbox(),tiktok=useTikTokStatus();
  const { status } = useBrowserStatus();
  const tooltipId = useId();
  const transport = browserTransportIndicator(status);
  const browserLabel = browserSessionLabel(status);
  return <div className="cth-titlebar-nodrag social-status-icons" role="group" aria-label="Social media accounts">
    <span className={`social-transport-label ${transport.tone}`} role="status" title={`${browserLabel} transport: ${transport.label}. ${transport.detail}`} aria-label={`${browserLabel} transport: ${transport.label}`}>
      <span className="social-fact-dot" aria-hidden="true" />{browserLabel}
    </span>
    {PROVIDERS.map(provider => {
      const server=provider!=='youtube',sourceLabel=server?'Logica server':browserLabel;
      const state = provider==='tiktok'?tiktokServerIndicator(tiktok.status,tiktok.connected):server?metaServerIndicator(inbox.status?.meta,inbox.connected,provider as 'facebook'|'instagram'):socialIndicator(status, provider);
      const description = `${state.label}. ${sourceLabel}: ${state.transport.label}. Platform access: ${state.access.label}. Account: ${state.account.label}. ${state.detail} Last verified: ${state.lastVerified.label}. Open social settings.`;
      return <div key={provider} className="social-status-item">
      <button type="button" className={`social-status-icon ${state.tone}`} aria-label={description} aria-describedby={`${tooltipId}-${provider}`}
        data-social-icon={provider} data-connection={state.tone}
        onClick={() => window.dispatchEvent(new CustomEvent('cth:open-settings', { detail: { section: 'MCP Servers' } }))}>
        <SocialPlatformMark provider={provider} /><span className="social-status-dot" aria-hidden="true" />
      </button>
      <div id={`${tooltipId}-${provider}`} className="social-status-tooltip" role="tooltip">
        <strong>{state.label.split(':')[0]}</strong>
        <dl className="social-status-facts">
          <div><dt>{sourceLabel}</dt><dd className={state.transport.tone}>{state.transport.label}</dd></div>
          <div><dt>Platform access</dt><dd className={state.access.tone}>{state.access.label}</dd></div>
          <div><dt>Account</dt><dd className={state.account.tone}>{state.account.label}</dd></div>
          <div><dt>Last verified</dt><dd><time dateTime={state.lastVerified.checkedAt}>{state.lastVerified.label}</time></dd></div>
        </dl>
        <small>{state.account.detail}</small>
        <span className="social-status-tooltip-hint">Open social settings</span>
      </div>
      </div>;
    })}
  </div>;
}
