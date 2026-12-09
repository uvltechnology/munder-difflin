import { requireSocialProvider, type SocialProvider } from '../shared/socialConnections';
export interface SocialOwnerContext { senderId: number; mainFrame: boolean; url: string }
interface SocialIpcDeps {
  trusted: (c: SocialOwnerContext) => boolean;
  list: () => unknown;
  setup: (p: SocialProvider, input?: unknown) => Promise<unknown>;
  connect: (p: SocialProvider) => Promise<unknown>;
  test: (p: SocialProvider) => Promise<unknown>;
  disconnect: (p: SocialProvider) => Promise<unknown>;
  cancelLogin: (p: SocialProvider) => unknown;
}
export function createSocialHandlers(deps: SocialIpcDeps) {
  return { async invoke(c: SocialOwnerContext, operation: string, payload?: unknown): Promise<unknown> {
    if (!deps.trusted(c)) throw new Error('Owner window required');
    if (operation === 'list') return deps.list();
    if (!['setup','connect','test','disconnect','cancelLogin'].includes(operation)) throw new Error('Unknown social operation');
    const x = payload as { provider?: unknown; setup?: unknown } | undefined;
    const p = requireSocialProvider(x?.provider);
    if (operation === 'setup') return deps.setup(p,x?.setup);
    if (operation === 'connect') return deps.connect(p);
    if (operation === 'test') return deps.test(p);
    if (operation === 'disconnect') return deps.disconnect(p);
    return deps.cancelLogin(p);
  } };
}
export function safeSocialAuthorizationUrl(p: SocialProvider, value: string): boolean {
  try {
    const u = new URL(value);
    if (u.protocol !== 'https:' || u.username || u.password || u.port || u.hash) return false;
    if (p === 'youtube') return u.hostname === 'accounts.google.com' && u.pathname === '/o/oauth2/v2/auth';
    if (p === 'facebook' || p === 'instagram') return u.hostname === 'www.facebook.com' && /^\/v\d+\.0\/dialog\/oauth$/.test(u.pathname);
    return false;
  } catch { return false; }
}
