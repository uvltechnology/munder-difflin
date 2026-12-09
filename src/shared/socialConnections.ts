/** Public social connection contracts. Credentials never cross this boundary. */
export const SOCIAL_PROVIDERS = ['facebook', 'instagram', 'youtube', 'tiktok'] as const;
export type SocialProvider = typeof SOCIAL_PROVIDERS[number];
export type SocialConnectionState = 'not-connected' | 'setup-required' | 'connecting' | 'unverified' | 'connected' | 'limited' | 'needs-reconnection';
export interface SocialConnectionView {
  provider: SocialProvider;
  targetUrl?: string;
  platformId?: string;
  name?: string;
  handle?: string;
  accountType?: string;
  connectionState: SocialConnectionState;
  canPublishPublicly: boolean;
  verifiedAt?: number;
  expiresAt?: number;
  blockers: string[];
}
export interface SocialSetup {
  clientId: string;
  expectedAccountId: string;
  redirectUri?: string;
  graphVersion?: string;
}
export interface SocialSetupView extends SocialSetup { hasClientSecret: boolean; setupRequired: string[] }
export const SOCIAL_CONSOLES: Record<SocialProvider, string> = {
  facebook: 'https://developers.facebook.com/apps/', instagram: 'https://developers.facebook.com/apps/',
  youtube: 'https://console.cloud.google.com/apis/credentials', tiktok: 'https://developers.tiktok.com/apps/'
};
export function isSocialProvider(p: unknown): p is SocialProvider { return SOCIAL_PROVIDERS.includes(p as SocialProvider); }
export function socialText(v: unknown, max = 200): string | undefined {
  return typeof v === 'string' && v.length > 0 && v.length <= max && !/[\x00-\x1f\x7f]/.test(v) ? v : undefined;
}
export function requireSocialProvider(p: unknown): SocialProvider {
  if (!isSocialProvider(p)) throw new Error('Invalid social provider'); return p;
}
export function parseSocialSetup(input: unknown): SocialSetup {
  const x = input as Partial<SocialSetup> | null;
  if (!x || typeof x !== 'object') throw new Error('Invalid social setup');
  const clientId = socialText(x.clientId, 256) ?? '';
  const expectedAccountId = socialText(x.expectedAccountId, 128) ?? '';
  if (expectedAccountId && !/^[A-Za-z0-9_-]+$/.test(expectedAccountId)) throw new Error('Enter the platform account ID');
  const redirectUri = socialText(x.redirectUri, 1024);
  if (redirectUri) {
    let u: URL; try { u = new URL(redirectUri); } catch { throw new Error('Invalid registered callback'); }
    if (u.protocol !== 'https:' || u.username || u.password || u.hash || u.search) throw new Error('Registered HTTPS callback required');
  }
  const graphVersion = socialText(x.graphVersion, 12);
  if (graphVersion && !/^v\d+\.0$/.test(graphVersion)) throw new Error('Invalid Graph API version');
  return { clientId, expectedAccountId, ...(redirectUri ? { redirectUri } : {}), ...(graphVersion ? { graphVersion } : {}) };
}
