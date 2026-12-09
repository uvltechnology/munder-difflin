import { useEffect, useRef, useState } from 'react';
import { SOCIAL_MCP, type BrowserStatus, type BrowserProvider } from '@shared/browserSession';
import { useBrowserStatus } from '@/hooks/useBrowserStatus';
import { SocialPlatformMark } from './SocialStatusIcons';
import { browserActionError, browserSessionLabel, browserTransportIndicator, formatManilaTime, socialIndicator } from './socialStatus';
import './socialStatus.css';
import {TikTokServerAccountCard} from './TikTokServerAccountCard';
import {MetaServerAccountCard} from './MetaServerAccountCard';
const PROVIDERS: BrowserProvider[] = ['facebook', 'instagram', 'tiktok', 'youtube'];

export function BrowserSessionCard() {
  const { status, error: fetchError, refresh, updateStatus } = useBrowserStatus();
  const [busy, setBusy] = useState(''), [actionError, setActionError] = useState('');
  const [profile, setProfile] = useState('Default');
  const managed = status?.mode === 'managed';
  const browserLabel = browserSessionLabel(status);
  const pendingRevision = status?.pendingModal?.revision;
  const generation = useRef(0);
  const profileSynced = useRef(false);
  useEffect(() => {
    if (status && (!profileSynced.current || status.state === 'connected')) {
      setProfile(status.profile); profileSynced.current = true;
    }
  }, [status]);
  useEffect(() => () => { ++generation.current; }, []);
  const act = async (name: string, call: () => Promise<BrowserStatus>) => {
    const token = ++generation.current;
    setBusy(name); setActionError('');
    try {
      const next = await call();
      if (token === generation.current) updateStatus(next);
    } catch (error) {
      if (token === generation.current) {
        setActionError(browserActionError(error, managed, status?.visible === true));
        await refresh();
      }
    } finally { if (token === generation.current) setBusy(''); }
  };
  const connected = status?.state === 'connected';
  const transport = browserTransportIndicator(status);
  const controlsReady = typeof window.cth.browserProviderConnect === 'function' && typeof window.cth.browserProviderDisconnect === 'function' && !!status?.worker?.providers;
  const openReady = typeof window.cth.browserOpen === 'function';
  const backgroundReady = typeof window.cth.browserBackground === 'function';
  return <div className="social-connections-settings">
    <div className="social-settings-intro">
      <strong>Social media accounts</strong>
      <small>Facebook/Instagram use Meta API and TikTok uses Business API on the Logica server. YouTube uses the Logica browser. Account verification and posting permissions are shown separately.</small>
      {!!status && !controlsReady && <small role="alert">Separate social controls are unavailable. Restart Logica if it was just updated.</small>}
      {(actionError || fetchError) && <small role="alert">{actionError || fetchError}</small>}
    </div>
    <section className="social-chrome-summary" aria-label={`${browserLabel} transport`}>
      <div className={`social-chrome-heading ${transport.tone}`}>
        <span className="social-fact-dot" aria-hidden="true" />
        <strong>{browserLabel} - YouTube</strong><span role="status">{transport.label}</span>
      </div>
      <small>{status?.profile ?? 'Profile not loaded'}{status?.worker ? ` · ${status.worker.name}` : ''}</small>
      <small>Account verification expires separately; it does not disconnect {browserLabel}.</small>
      {managed && <>
        <small>Saved logins belong to Logica and are separate from your personal Chrome. Sign in once for each platform; your personal Chrome stays available for your own work.</small>
        <small>1. Open the platform and sign in. 2. Choose Use in background. 3. Check the account and enable employee access.</small>
        <small role="status">{connected && status?.visible ? 'Sign-in window open. Finish signing in, then use the browser in background.' : connected ? 'Running in background with saved logins.' : 'Open the Logica browser to sign in or reconnect.'}</small>
        <div className="social-platform-actions">
          <button type="button" disabled={!!busy || !openReady} onClick={() => { void act('open', () => window.cth.browserOpen()); }}>{busy === 'open' ? 'Opening...' : 'Open Logica browser'}</button>
          {status?.visible && <button type="button" disabled={!!busy || !backgroundReady} onClick={() => { void act('background', window.cth.browserBackground); }}>{busy === 'background' ? 'Switching...' : 'Use in background'}</button>}
        </div>
        {status?.pendingModal && <div className="social-chrome-controls-body" role="status">
          <strong>{status.pendingModal.kind === 'file-chooser' ? 'File selection is waiting' : 'A browser dialog is waiting'}{status.pendingModal.provider ? ` on ${SOCIAL_MCP[status.pendingModal.provider].label}` : ''}</strong>
          <small>The current browser prompt must finish before Logica can change browser mode or check other accounts.</small>
          <div className="social-platform-actions">
            <button type="button" disabled={!!busy || !pendingRevision || typeof window.cth.browserCancelPending !== 'function'} onClick={() => { if (pendingRevision) void act('cancel-pending', () => window.cth.browserCancelPending(pendingRevision)); }}>{busy === 'cancel-pending' ? 'Cancelling...' : status.pendingModal.kind === 'file-chooser' ? 'Cancel file selection' : 'Dismiss browser dialog'}</button>
          </div>
          <small>This only cancels the pending prompt. Check existing results before retrying any post.</small>
        </div>}
      </>}
    </section>
    <div className="social-platform-grid">
      {PROVIDERS.map(provider => {
        if(provider==='tiktok')return <TikTokServerAccountCard key={provider}/>;
        if(provider==='facebook'||provider==='instagram')return <MetaServerAccountCard key={provider} provider={provider}/>;
        const { label } = SOCIAL_MCP[provider];
        const state = socialIndicator(status, provider);
        const enabled = status?.worker?.providers?.[provider]?.granted === true;
        const account = status?.accounts[provider];
        return <section key={provider} aria-label={label + ' connection'} className="social-platform-card">
          <div className="social-platform-heading">
            <SocialPlatformMark provider={provider} /><strong>{label}</strong>
            <span className={`social-state-badge ${state.account.tone}`} role="status" data-social-provider={provider}>
              <span className="social-fact-dot" aria-hidden="true" />{state.account.label}
            </span>
          </div>
          <dl className="social-status-facts social-settings-facts">
            <div><dt>Platform access</dt><dd className={state.access.tone}>{enabled ? `Enabled for ${status?.worker?.name ?? 'employee'}` : 'Not enabled'}</dd></div>
            <div><dt>{state.account.historical ? 'Last verified account' : 'Account'}</dt><dd>{state.account.identity || 'Not identified'}{state.account.identity && !state.account.historical && account?.kind === 'page' ? ' · Managed Page' : state.account.identity && !state.account.historical && account?.kind === 'channel' ? ' · Your channel' : ''}</dd></div>
            <div><dt>Last verified</dt><dd><time dateTime={state.lastVerified.checkedAt}>{state.lastVerified.label}</time></dd></div>
          </dl>
          {!state.readyToPost && <small className="social-account-note">{managed && status?.pendingModal ? 'Finish or cancel the pending browser prompt before using this account.' : state.account.tone === 'online' ? enabled ? managed && status?.visible ? 'Choose Use in background before using this account.' : `Connect ${browserLabel} before using this account.` : 'Enable platform access before using this account.' : state.account.historical && state.account.identity ? 'Verification expired. Recheck this account before posting.' : state.account.detail}</small>}
          {managed && status?.visible && <small>Finish signing in, then choose Use in background before checking this account.</small>}
          <div className="social-platform-actions">
            {managed ? <>
              <button type="button" disabled={!!busy || !openReady} onClick={() => { void act(`open-${provider}`, () => window.cth.browserOpen(provider)); }}>Open {label}</button>
              <button type="button" disabled={!!busy || !connected || status?.visible === true || !!status?.pendingModal || typeof window.cth.browserAccount !== 'function'} onClick={() => { void act(provider, () => window.cth.browserAccount(provider)); }}>{busy === provider ? 'Checking...' : `Check ${label} account`}</button>
              <button type="button" className="social-secondary-action" disabled={!!busy || !controlsReady || !status?.worker} onClick={() => { void act(`access-${provider}`, () => enabled ? window.cth.browserProviderDisconnect(provider) : window.cth.browserProviderConnect(provider, 'Default')); }}>{enabled ? 'Disable access' : `Enable ${label}`}</button>
            </> : <>
            <button type="button" disabled={!!busy || !controlsReady || !status?.worker || (enabled && !connected)}
              onClick={() => { void act(provider, () => enabled ? window.cth.browserAccount(provider) : window.cth.browserProviderConnect(provider, profile)); }}>
              {busy === provider ? 'Checking…' : enabled ? `Check ${label} account` : `Enable ${label}`}
            </button>
            {enabled && <button type="button" className="social-secondary-action" disabled={!!busy || !controlsReady} onClick={() => { void act(provider, () => window.cth.browserProviderDisconnect(provider)); }}>Disable access</button>}
            </>}
          </div>
        </section>;
      })}
    </div>
    {managed ? <details className="social-chrome-controls">
      <summary>Manage Logica browser</summary>
      <div className="social-chrome-controls-body">
        <small>{transport.detail}</small>
        <small>Last transport check: {status?.checkedAt ? formatManilaTime(status.checkedAt) : 'Not checked yet'}</small>
        <div className="social-platform-actions">
          <button type="button" disabled={!!busy || !status || !connected || status.visible === true} onClick={() => { void act('check', window.cth.browserCheck); }}>Check connection</button>
          <button type="button" className="social-secondary-action" disabled={!!busy || !status || ['not-configured', 'disconnected'].includes(status.state)} onClick={() => { void act('disconnect', window.cth.browserDisconnect); }}>Disconnect Logica browser</button>
        </div>
        <small>Disconnecting stops browser access. Saved logins stay in Logica's browser profile.</small>
      </div>
    </details> : <details className="social-chrome-controls">
      <summary>Manage Chrome connection</summary>
      <div className="social-chrome-controls-body">
        <label>Chrome profile <select aria-label="Chrome profile" value={profile} disabled={!!busy || connected} onChange={e => setProfile(e.target.value)}>{['Default', ...Array.from({ length: 9 }, (_, i) => 'Profile ' + (i + 1))].map(p => <option key={p}>{p}</option>)}</select></label>
        <small>{transport.detail}</small>
        <small>Last transport check: {status?.checkedAt ? formatManilaTime(status.checkedAt) : 'Not checked yet'}</small>
        <div className="social-platform-actions">
          {!status?.autoReconnect && <button type="button" disabled={!!busy || typeof window.cth.browserRememberConnection !== 'function'} onClick={() => { void act('remember', () => window.cth.browserRememberConnection(profile)); }}>Use copied Chrome connection key</button>}
          <button type="button" disabled={!!busy || connected || typeof window.cth.browserConnect !== 'function'} onClick={() => { void act('connect', () => window.cth.browserConnect(profile)); }}>Connect Chrome</button>
          <button type="button" disabled={!!busy || !status || ['not-configured', 'disconnected'].includes(status.state)} onClick={() => { void act('check', window.cth.browserCheck); }}>Check connection</button>
          <button type="button" className="social-secondary-action" disabled={!!busy || !status || ['not-configured', 'disconnected'].includes(status.state)} onClick={() => { void act('disconnect', window.cth.browserDisconnect); }}>Disconnect Chrome</button>
        </div>
        <small>{status?.autoReconnect ? 'Automatic Chrome reconnect enabled.' : 'For automatic reconnect, copy the token from Playwright Extension → Manage clients, then use the copied key above. Windows encrypts it; employees never receive it.'}</small>
      </div>
    </details>}
    <small>Account checks identify the active account and do not publish. Lichty needs your approval of the exact video, caption, destination and posting time (Asia/Manila). {managed ? 'Scheduled browser actions require Logica to remain open, the Logica browser to be running in background, and the computer awake.' : 'Scheduled browser actions require Logica and Chrome to remain open and the computer awake.'}</small>
  </div>;
}
