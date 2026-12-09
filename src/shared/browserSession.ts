export const BROWSER_MCP_ID = 'browser-session';
export const BROWSER_PROVIDERS = ['tiktok', 'facebook', 'instagram', 'youtube'] as const;
export type BrowserProvider = typeof BROWSER_PROVIDERS[number];
/** FB/IG employee authority belongs exclusively to server Marketing approval. */
export const employeeBrowserProvider = (provider: BrowserProvider) => provider === 'youtube';
export const SOCIAL_MCP = {
  facebook: { id: 'social-facebook', label: 'Facebook' },
  instagram: { id: 'social-instagram', label: 'Instagram' },
  tiktok: { id: 'social-tiktok', label: 'TikTok' },
  youtube: { id: 'social-youtube', label: 'YouTube' }
} as const;
export const isBrowserProvider = (value: unknown): value is BrowserProvider => typeof value === 'string' && BROWSER_PROVIDERS.includes(value as BrowserProvider);
export const socialProviderForMcp = (id: string): BrowserProvider | undefined => BROWSER_PROVIDERS.find(p => SOCIAL_MCP[p].id === id);
export type BrowserState = 'not-configured' | 'connecting' | 'waiting' | 'connected' | 'disconnected' | 'error';
export interface BrowserDestination { kind: 'handle' | 'page' | 'profile' | 'channel'; identity: string; url: string }
export interface BrowserAccount { state: 'not-checked' | 'unknown' | 'signed-in' | 'needs-login'; name?: string; kind?: BrowserDestination['kind']; destination?: BrowserDestination; detail?: string; checkedAt?: string; stale?: boolean }
export interface BrowserStatus {
  state: BrowserState; profile: string; detail: string; checkedAt?: string;
  mode?: 'managed' | 'extension';
  /** Owner sign-in window; employees resume only after Use in background. */
  visible?: boolean;
  pendingModal?: { kind: 'file-chooser' | 'dialog'; provider?: BrowserProvider; revision: string };
  accounts: Record<BrowserProvider, BrowserAccount>;
  autoReconnect?: boolean;
  worker?: { name: string; granted: boolean; checkedAt?: string; providers?: Record<BrowserProvider, { granted: boolean; checkedAt?: string }> };
}
export const BROWSER_DESTINATIONS: Record<BrowserProvider, string> = {
  tiktok: 'https://www.tiktok.com/tiktokstudio', facebook: 'https://www.facebook.com/me',
  instagram: 'https://www.instagram.com/', youtube: 'https://studio.youtube.com/'
};
export const VISIBLE_BROWSER_TOOLS = new Set([
  'browser_tabs', 'browser_snapshot', 'browser_navigate', 'browser_navigate_back', 'browser_click',
  'browser_drag', 'browser_file_upload', 'browser_fill_form', 'browser_handle_dialog', 'browser_hover',
  'browser_press_key', 'browser_select_option', 'browser_take_screenshot', 'browser_type', 'browser_wait_for', 'browser_find'
]);
export function emptyBrowserAccounts(): BrowserStatus['accounts'] {
  return Object.fromEntries(BROWSER_PROVIDERS.map(p => [p, { state: 'not-checked' }])) as BrowserStatus['accounts'];
}
export function browserPageUrl(text: string): URL | null {
  try { return new URL(/(?:Page URL:|^URL:)\s*(https?:\/\/[^\s]+)/mi.exec(text)?.[1] ?? ''); } catch { return null; }
}
/** Only YouTube's own compatibility notice may supply this read-only Studio
 * continuation. It is neither a login decision nor evidence of an account. */
export function youtubeStudioCompatibilityUrl(text: string): string | undefined {
  const current = browserPageUrl(text);
  if (!current || current.origin !== 'https://studio.youtube.com' || current.pathname !== '/' || current.username || current.password) return;
  if (!text.includes('Improve your experience') || !text.includes('You are using an unsupported browser or an old browser version')) return;
  const expected = 'https://studio.youtube.com/?approve_browser_access=true';
  const lines = text.split('\n');
  for (let i = 0; i + 1 < lines.length; i++) {
    if (!/^\s*-\s*link "Skip to YouTube Studio"(?:\s+\[[^\]\r\n]*\])*\s*:\s*$/.test(lines[i])) continue;
    const href = /^\s*-\s*\/url:\s*(\S+)\s*$/.exec(lines[i + 1])?.[1];
    if (!href || lines[i + 1].search(/\S/) <= lines[i].search(/\S/)) continue;
    try { if (new URL(href, current).href === expected) return expected; } catch { /* invalid observed link */ }
  }
  return;
}
export function providerOwnsUrl(provider: BrowserProvider, value: string | URL): boolean {
  try { const url = new URL(value); const domain = provider + '.com'; return url.protocol === 'https:' && !url.username && !url.password && (url.hostname === domain || url.hostname.endsWith('.' + domain)); } catch { return false; }
}
const FACEBOOK_NAVIGATION = new Set(['me', 'feed', 'home', 'home.php', 'profile.php', 'groups', 'pages', 'people', 'watch', 'reel', 'reels', 'stories', 'marketplace', 'business', 'professional_dashboard', 'settings', 'notifications', 'messages', 'login', 'logout', 'events', 'search', 'photo', 'photos', 'permalink.php', 'story.php', 'dialog', 'share', 'help', 'ads', 'adsmanager', 'bookmarks', 'memories', 'friends', 'gaming', 'saved', 'create']);
const INSTAGRAM_NAVIGATION = new Set(['accounts', 'direct', 'explore', 'p', 'reel', 'reels', 'stories', 'create', 'developer', 'about', 'web', 'challenge']);

/** Canonicalize an already authenticated own destination, never a public-page
 * observation. Identity deliberately includes its platform's canonical URL. */
function canonicalBrowserDestination(provider: BrowserProvider, kind: BrowserDestination['kind'], value: string | URL): BrowserDestination | undefined {
  try {
    const url = new URL(value);
    if (!providerOwnsUrl(provider, url) || url.port) return undefined;
    let canonical: string | undefined;
    if (provider === 'facebook' && ['page', 'profile'].includes(kind) && ['facebook.com', 'www.facebook.com', 'm.facebook.com', 'mbasic.facebook.com'].includes(url.hostname)) {
      if (url.pathname === '/profile.php') {
        const ids = url.searchParams.getAll('id');
        if (ids.length === 1 && /^[1-9]\d{0,31}$/.test(ids[0])) canonical = 'https://www.facebook.com/profile.php?id=' + ids[0];
      } else {
        const slug = /^\/([A-Za-z0-9._-]+)\/?$/.exec(url.pathname)?.[1].toLowerCase();
        if (slug && !FACEBOOK_NAVIGATION.has(slug)) canonical = 'https://www.facebook.com/' + slug;
      }
    } else if (provider === 'youtube' && kind === 'channel' && ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'studio.youtube.com'].includes(url.hostname)) {
      const id = /^\/channel\/(UC[A-Za-z0-9_-]+)(?:\/|$)/.exec(url.pathname)?.[1];
      const handle = /^\/@([A-Za-z0-9_.-]+)\/?$/.exec(url.pathname)?.[1].toLowerCase();
      if (id) canonical = 'https://www.youtube.com/channel/' + id;
      else if (handle) canonical = 'https://www.youtube.com/@' + handle;
    } else if (provider === 'tiktok' && kind === 'handle' && ['tiktok.com', 'www.tiktok.com'].includes(url.hostname)) {
      const handle = /^\/@([A-Za-z0-9_.-]+)\/?$/.exec(url.pathname)?.[1].toLowerCase();
      if (handle) canonical = 'https://www.tiktok.com/@' + handle;
    } else if (provider === 'instagram' && kind === 'handle' && ['instagram.com', 'www.instagram.com'].includes(url.hostname)) {
      const handle = /^\/([A-Za-z0-9_.]+)\/?$/.exec(url.pathname)?.[1].toLowerCase();
      if (handle && !INSTAGRAM_NAVIGATION.has(handle)) canonical = 'https://www.instagram.com/' + handle + '/';
    }
    return canonical ? { kind, identity: canonical, url: canonical } : undefined;
  } catch { return undefined; }
}

/** Reject destination records whose provider, kind, identity or canonical URL
 * disagree. A display name and a generic dashboard URL are never identities. */
export function validBrowserDestination(provider: BrowserProvider, value: unknown): value is BrowserDestination {
  if (!isBrowserProvider(provider) || !value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Partial<BrowserDestination>;
  if (typeof row.url !== 'string' || typeof row.identity !== 'string' || !['handle', 'page', 'profile', 'channel'].includes(row.kind ?? '')) return false;
  const canonical = canonicalBrowserDestination(provider, row.kind!, row.url);
  return !!canonical && canonical.url === row.url && canonical.identity === row.identity;
}
/** Authentication evidence comes from visible management/navigation controls.
 * Public profile names, pictures inside a feed and page titles never suffice. */
export function browserAccount(provider: BrowserProvider, text: string): BrowserAccount {
  const unknown: BrowserAccount = { state: 'unknown', detail: 'The page opened, but its active account could not be identified. Check the account in Chrome, then try again.' };
  const url = browserPageUrl(text);
  if (!url || !providerOwnsUrl(provider, url)) return unknown;
  if (/\/(?:login|accounts\/login|signin)(?:\/|$)/i.test(url.pathname)
    || /(?:button|heading) "(?:Log in|Sign in|Log into Facebook)"/i.test(text)) return { state: 'needs-login', detail: 'Sign in to this platform in Chrome, then check again.' };
  const lines = text.split('\n');
  const nodes = lines.map((line, i) => {
    const match = /^\s*-\s*'?(link|button|heading|generic|img|navigation|textbox|menuitem)\b(.*)/.exec(line);
    if (!match) return null;
    const label = /"([^"\n]*)"/.exec(match[2])?.[1] ?? /^\s*(?:\[[^\]]*\])?\s*:\s*(.+?)\s*$/.exec(match[2])?.[1] ?? '';
    const indent = line.search(/\S/); let end = i + 1;
    while (end < lines.length && (!lines[end].trim() || lines[end].search(/\S/) > indent)) end++;
    const block = lines.slice(i, end).join('\n');
    const address = /^\s*-\s*\/url:\s*(\S+)/m.exec(block)?.[1];
    let href: URL | undefined; try { if (address) href = new URL(address, url); } catch { /* malformed link */ }
    return { role: match[1], label, href, block, i };
  }).filter((n): n is NonNullable<typeof n> => !!n);
  const has = (label: RegExp, roles?: string[]) => nodes.some(n => (!roles || roles.includes(n.role)) && label.test(n.label));
  const links = nodes.filter(n => n.role === 'link' && n.href && providerOwnsUrl(provider, n.href));
  if (provider === 'tiktok' && /^\/tiktokstudio(?:\/|$)/.test(url.pathname) && has(/^Key metrics$/i, ['button'])) {
    for (const link of links) {
      const handle = /^\/@([A-Za-z0-9_.-]+)\/?$/.exec(link.href!.pathname)?.[1];
      if (handle && link.label === handle) return { state: 'signed-in', name: handle, kind: 'handle', destination: canonicalBrowserDestination(provider, 'handle', link.href!) };
    }
  }
  if (provider === 'instagram') {
    const firstMain = lines.findIndex(line => /^\s*-\s*main\b/.test(line));
    const navigation = firstMain < 0 ? [] : nodes.filter(n => n.i < firstMain);
    if (navigation.some(n => n.href?.pathname === '/direct/inbox/')) for (const link of links.filter(n => navigation.includes(n))) {
      const handle = /^\/([A-Za-z0-9_.]+)\/?$/.exec(link.href!.pathname)?.[1];
      if (handle && new RegExp('img "' + handle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "'s profile picture\"", 'i').test(link.block)) return { state: 'signed-in', name: handle, kind: 'handle', destination: canonicalBrowserDestination(provider, 'handle', link.href!) };
    }
  }
  if (provider === 'facebook') {
    const managed = has(/^Manage Page$/i) && has(/^(?:Business|Professional) Dashboard$/i, ['link','button']) && has(/^Edit(?: Page| profile)?$/i, ['link','button']);
    if (managed) {
      const ownLink = links.find(n => n.label && !/^Edit\b/i.test(n.label) && n.href!.pathname === url.pathname && n.href!.searchParams.get('id') === url.searchParams.get('id'));
      const heading = nodes.find(n => n.role === 'heading' && n.label && !/^Manage Page$/i.test(n.label));
      const name = ownLink?.label || heading?.label;
      if (name) return { state: 'signed-in', name, kind: 'page', destination: canonicalBrowserDestination(provider, 'page', url) };
    }
    if (has(/^Account, your profile$/i, ['button']) && has(/^Edit profile$/i, ['link','button'])) {
      const name = nodes.find(n => n.role === 'heading' && n.label && !/Facebook|Notifications/i.test(n.label))?.label;
      if (name) return { state: 'signed-in', name, kind: 'profile', destination: canonicalBrowserDestination(provider, 'profile', url) };
    }
  }
  if (provider === 'youtube' && url.hostname === 'studio.youtube.com'
    && (has(/^Search across your channel$/i, ['textbox']) || has(/^Search$/i, ['button'])) && has(/^Create$/i, ['button'])) {
    const own = nodes.findIndex(n => n.role === 'generic' && n.label === 'Your channel');
    const name = own >= 0 ? nodes[own + 1] : undefined;
    if (name?.role === 'generic' && name.label && name.label.length <= 120) {
      const current = canonicalBrowserDestination(provider, 'channel', url);
      const ownLinks = links.filter(link => /^(?:Your channel|View (?:your )?channel)$/i.test(link.label))
        .map(link => canonicalBrowserDestination(provider, 'channel', link.href!)).filter((value): value is BrowserDestination => !!value);
      // A Studio channel ID is stronger than its own optional handle link. Two
      // different explicit IDs (or unresolved conflicting links) fail closed.
      const differentId = current && ownLinks.some(link => link.url.includes('/channel/') && link.identity !== current.identity);
      const identities = new Map(ownLinks.map(link => [link.identity, link]));
      const destination = current ? differentId ? undefined : current : identities.size === 1 ? [...identities.values()][0] : undefined;
      return { state: 'signed-in', name: name.label, kind: 'channel', destination };
    }
  }
  return unknown;
}
