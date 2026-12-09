import { SOCIAL_MCP, type BrowserProvider, type BrowserStatus } from '@shared/browserSession';

export type SocialStatusTone = 'online' | 'attention' | 'offline';
export interface SocialStatusFact { tone: SocialStatusTone; label: string; detail: string }
export interface SocialIndicator {
  tone: SocialStatusTone;
  label: string;
  detail: string;
  transport: SocialStatusFact;
  access: SocialStatusFact;
  account: SocialStatusFact & { identity: string; historical: boolean };
  lastVerified: { label: string; checkedAt?: string };
  readyToPost: boolean;
}

export function browserSessionLabel(status: BrowserStatus | null): string {
  return status?.mode === 'managed' ? 'Logica browser' : 'Chrome';
}

/** Map known lifecycle refusals to fixed guidance; never expose raw IPC errors. */
export function browserActionError(error: unknown, managed: boolean, visible = false): string {
  const message = error instanceof Error ? error.message : '';
  const browser = managed ? 'the Logica browser' : 'Chrome';
  if (/browser prompt changed|stale.*prompt/i.test(message)) return 'This browser prompt changed. Review the current prompt before cancelling.';
  if (/(?:reserved.*(?:chooser|dialog)|(?:chooser|dialog).*reserved)/i.test(message)) {
    if (managed && !visible) return 'A file chooser or dialog is waiting in background. Use Cancel file selection or Dismiss browser dialog in these settings. Check existing results before retrying any post.';
    return `Finish or cancel the open file chooser or dialog in ${browser}, then try this action again.`;
  }
  if (/(?:(?:pending|in[- ]flight).*(?:action|operation|browser)|(?:action|operation|browser).*(?:pending|in[- ]flight))/i.test(message)) {
    return 'A browser action is still running. Wait for it to finish before changing browser mode or disconnecting.';
  }
  if (/shutdown|shut[- ]down|refused to close|close.*(?:needs attention|failed|timed out)|(?:could not|unable to|failed to).*close/i.test(message)) {
    return `Closing ${browser} needs attention. Finish or cancel any open action or dialog, then reconnect the browser.`;
  }
  if (/Logica browser is closed/i.test(message)) return 'The Logica browser is closed. Open it again before continuing.';
  return `This action could not finish. Check the platform page in ${browser}, then try again.`;
}

/** Browser transport has its own lifecycle; account verification age never changes it. */
export function browserTransportIndicator(status: BrowserStatus | null): SocialStatusFact {
  if (!status) return { tone: 'attention', label: 'Status unavailable', detail: 'Waiting for cached browser connection status.' };
  const labels: Record<BrowserStatus['state'], string> = {
    'not-configured': 'Not configured', connecting: 'Connecting', waiting: 'Approval needed',
    connected: 'Connected', disconnected: 'Disconnected', error: 'Connection error'
  };
  return {
    tone: status.state === 'connected' ? 'online' : ['disconnected', 'error'].includes(status.state) ? 'offline' : 'attention',
    label: labels[status.state], detail: status.detail
  };
}

export function formatManilaTime(iso?: string): string {
  if (!iso || !Number.isFinite(Date.parse(iso))) return 'Not verified yet';
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short'
  }).format(new Date(iso)) + ' (Asia/Manila)';
}

export function socialIndicator(status: BrowserStatus | null, provider: BrowserProvider, now = Date.now()): SocialIndicator {
  const platform = SOCIAL_MCP[provider].label;
  const transport = browserTransportIndicator(status);
  const granted = status?.worker?.providers?.[provider]?.granted === true;
  const access: SocialStatusFact = {
    tone: granted ? 'online' : 'attention', label: granted ? 'Enabled' : 'Not enabled',
    detail: granted ? `${status?.worker?.name ?? 'Employee'} has access to this platform.` : 'Enable platform access in social MCP settings.'
  };
  const observed = status?.accounts?.[provider];
  const observedDetail = status?.mode === 'managed' ? observed?.detail?.replace(/\bChrome\b/g, 'the Logica browser') : observed?.detail;
  const identity = observed?.name ? `${observed.kind === 'handle' ? '@' : ''}${observed.name}` : '';
  const checked = observed?.checkedAt ? Date.parse(observed.checkedAt) : NaN;
  const validTime = Number.isFinite(checked) && checked <= now;
  // unknown + stale retains a previous successful observation. A new unknown or
  // needs-login check has a timestamp too, but it is not successful verification.
  const hasVerification = observed?.state === 'signed-in' || (observed?.stale === true && observed.state !== 'needs-login');
  const lastVerified = hasVerification && validTime
    ? { label: formatManilaTime(observed?.checkedAt), checkedAt: observed?.checkedAt }
    : { label: 'Not verified yet' };
  const fresh = observed?.state === 'signed-in' && !observed.stale && validTime && now - checked <= 60000;
  let account: SocialIndicator['account'];
  if (observed?.state === 'needs-login') {
    account = { tone: 'offline', label: 'Sign in needed', detail: status?.mode === 'managed' ? 'Open this platform in the Logica browser, sign in, choose Use in background, then check the account again.' : observed.detail ?? 'Sign in to this platform in Chrome, then check the account again.', identity: '', historical: false };
  } else if (fresh) {
    account = { tone: 'online', label: 'Verified account', detail: identity || 'Signed-in account verified.', identity, historical: false };
  } else if (hasVerification) {
    account = {
      tone: 'attention', label: 'Verification expired',
      detail: `${identity ? `Last verified account: ${identity}. ` : ''}Recheck the current account before posting.`,
      identity, historical: true
    };
  } else {
    account = {
      tone: 'attention', label: observed?.state === 'unknown' ? 'Account not identified' : 'Account not checked',
      detail: observedDetail ?? 'Check the signed-in account before posting.', identity: '', historical: false
    };
  }
  const readyToPost = transport.tone === 'online' && granted && fresh && !status?.pendingModal && !(status?.mode === 'managed' && status.visible);
  const tone = transport.tone === 'offline' || account.tone === 'offline' ? 'offline' : readyToPost ? 'online' : 'attention';
  const summary = transport.tone !== 'online' ? transport.label : !granted ? 'Access not enabled' : account.label;
  return { tone, label: `${platform}: ${summary}`, detail: account.detail, transport, access, account, lastVerified, readyToPost };
}
