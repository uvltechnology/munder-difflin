import { SOCIAL_MCP, employeeBrowserProvider, validBrowserDestination, type BrowserAccount, type BrowserProvider, type BrowserStatus } from './browserSession';

export const SOCIAL_DESTINATION_ORDER: readonly BrowserProvider[] = ['facebook', 'instagram', 'tiktok', 'youtube'];
export interface SocialWorker { id: string; name: string; archived?: boolean; engine?: string; sessionRunning?: boolean }
export interface SocialSelection { state: 'needs-destination' | 'selected'; providers: BrowserProvider[] }

/** Explicit destination values only, not an attempt to interpret an owner's whole message. */
export function socialDestinations(value?: string | null): SocialSelection {
  const text = value?.trim().toLowerCase() ?? '';
  if (['all', 'lahat', 'all platforms', 'lahat ng platform'].includes(text)) return { state: 'selected', providers: [...SOCIAL_DESTINATION_ORDER] };
  const aliases: Record<string, BrowserProvider> = { fb: 'facebook', facebook: 'facebook', ig: 'instagram', instagram: 'instagram', tiktok: 'tiktok', 'tik tok': 'tiktok', yt: 'youtube', youtube: 'youtube' };
  const parts = text.split(/\s*(?:,|\+|\band\b|\bat\b)\s*/);
  if (!text || parts.some(p => !Object.hasOwn(aliases, p))) return { state: 'needs-destination', providers: [] };
  const selected = new Set(parts.map(p => aliases[p]));
  return { state: 'selected', providers: SOCIAL_DESTINATION_ORDER.filter(p => selected.has(p)) };
}

/** Public capability directory. Pick every field; never spread session/agent/config objects. */
export function socialMcpDiscovery(status: BrowserStatus, workers: readonly SocialWorker[], allowed: (id: string, provider: BrowserProvider) => boolean, publisherAllowed: (id: string) => boolean = () => false) {
  return {
    transport: { state: status.state, ...(status.mode === 'managed' ? { mode: 'managed' as const, visible: status.visible === true } : {}), ...(status.checkedAt ? { checkedAt: status.checkedAt } : {}) },
    platforms: SOCIAL_DESTINATION_ORDER.map(provider => {
      const observed = status.state === 'connected' ? status.accounts[provider] : undefined;
      const account: BrowserAccount = observed ? {
        state: observed.state,
        ...(observed.name ? { name: observed.name } : {}),
        ...(observed.kind ? { kind: observed.kind } : {}),
        ...(validBrowserDestination(provider, observed.destination) ? { destination: { kind: observed.destination.kind, identity: observed.destination.identity, url: observed.destination.url } } : {}),
        ...(observed.checkedAt ? { checkedAt: observed.checkedAt } : {}),
        ...(observed.stale ? { stale: true } : {})
      } : { state: 'not-checked' };
      // BrowserSession.status sets stale only when an earlier signed-in observation expires.
      // Preserve that timestamped evidence independently of current readiness, so sequential
      // multi-platform verification cannot turn into a perpetual all-caches-green loop.
      const lastVerification = observed?.name && observed.checkedAt && (observed.state === 'signed-in' || observed.stale === true)
        ? { state: 'signed-in' as const, name: observed.name, ...(observed.kind ? { kind: observed.kind } : {}), checkedAt: observed.checkedAt }
        : undefined;
      const browser=employeeBrowserProvider(provider);
      return {
        provider, route: browser ? 'browser-mcp' as const : 'server-api' as const,
        server: browser ? 'munder-' + SOCIAL_MCP[provider].id : null,
        ...(browser ? {account} : {browserEvidence:account,tool:'md-marketing'}),
        nextStep:browser?'Use browser_session_status and social_account_check on the YouTube server.':'Run md-marketing status for current API readiness and the exact approved server job; missing Marketing pairing or scope is a blocker.',
        ...(lastVerification ? { lastVerification } : {}),
        workers: workers.filter(w => !w.archived && (browser?allowed(w.id, provider):publisherAllowed(w.id))).map(w => ({
          id: w.id, name: w.name,
          ...(w.engine ? { engine: w.engine } : {}),
          ...(typeof w.sessionRunning === 'boolean' ? { sessionRunning: w.sessionRunning } : {})
        }))
      };
    }),
    nextStep: 'Read-only discovery is available to all staff. Delegate approved posting through Sumeragi to the actual authorized Lichty worker. Facebook, Instagram and TikTok use md-marketing server APIs; API readiness is separate from historical browser evidence. YouTube alone uses its granted browser MCP and requires browser_session_status and social_account_check. An empty integrations list is not proof that server publishing is disconnected. lastVerification is dated browser evidence, not API posting permission. Recheck only the selected account immediately before its exact approved action.',
    posting: 'No destination: ask the owner. all/lahat: all four platforms, including unavailable ones which must be reported as blocked. FB or an explicit platform: only that selection. Retain exact owner-approved media/copy/account/time (Asia/Manila). Do not silently adapt unsupported media, skip targets, retry uncertain publication or claim a post without a visible receipt.'
  };
}
