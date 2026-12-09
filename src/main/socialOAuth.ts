import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { SocialProvider, SocialSetup } from '../shared/socialConnections';
import type { SocialCredential } from './socialSecrets';
import { YOUTUBE_SCOPES } from './socialProviders/youtube';
import { META_SCOPES } from './socialProviders/meta';
import { TIKTOK_BLOCKER } from './socialProviders/tiktok';
interface Transaction { provider: SocialProvider; setup: SocialSetup; state: string; verifier: string; expiresAt: number; generation: number }
interface OAuthDeps {
  now?: () => number;
  callbackReady: (p: SocialProvider) => boolean;
  exchange: (p: SocialProvider, code: string, setup: SocialSetup, verifier: string) => Promise<SocialCredential>;
  verify: (p: SocialProvider, c: SocialCredential, expected: string) => Promise<{ platformId: string }>;
  save: (p: SocialProvider, id: string, c: SocialCredential) => Promise<unknown>;
}
export function socialSetupNeeds(p: SocialProvider, setup: Partial<SocialSetup>, callbackReady = false): string[] {
  if (p === 'tiktok') return [TIKTOK_BLOCKER];
  const needs: string[] = [];
  if (!setup.clientId) needs.push(p === 'youtube' ? 'Desktop OAuth client ID' : 'Meta app ID with Facebook Login configured');
  if (!setup.expectedAccountId) needs.push(p === 'youtube' ? 'Expected YouTube channel ID' : p === 'facebook' ? 'Expected Facebook Page ID' : 'Expected Instagram Professional account ID');
  if (p !== 'youtube') {
    if (!setup.graphVersion) needs.push('Registered app Graph API version');
    if (!setup.redirectUri?.startsWith('https://')) needs.push('Registered HTTPS callback URL');
    if (!callbackReady) needs.push('Registered HTTPS callback receiver connected to this desktop app; no callback service is deployed');
  }
  return needs;
}
export class SocialOAuth {
  private transactions = new Map<string, Transaction>();
  private generations = new Map<SocialProvider, number>();
  private now: () => number;
  constructor(private deps: OAuthDeps) { this.now = deps.now ?? Date.now; }
  cancel(p: SocialProvider) {
    this.generations.set(p, (this.generations.get(p) ?? 0) + 1);
    for (const [id,t] of this.transactions) if (t.provider === p) this.transactions.delete(id);
  }
  async start(p: SocialProvider, setup: Partial<SocialSetup>) {
    const setupRequired = socialSetupNeeds(p, setup, this.deps.callbackReady(p));
    if (setupRequired.length) return { setupRequired };
    let redirect: URL; try { redirect = new URL(setup.redirectUri!); } catch { throw new Error('Authorization callback unavailable'); }
    if (p === 'youtube' && (redirect.protocol !== 'http:' || redirect.hostname !== '127.0.0.1' || !redirect.port || redirect.pathname !== '/callback' || redirect.search || redirect.hash)) throw new Error('Authorization callback unavailable');
    if (p !== 'youtube' && redirect.protocol !== 'https:') throw new Error('Authorization callback unavailable');
    this.cancel(p);
    const id = randomBytes(32).toString('base64url'), state = randomBytes(32).toString('base64url'), verifier = randomBytes(48).toString('base64url');
    const expiresAt = this.now() + 300000;
    this.transactions.set(id, { provider: p, setup: { ...setup } as SocialSetup, state, verifier, expiresAt, generation: this.generations.get(p)! });
    const u = new URL(p === 'youtube' ? 'https://accounts.google.com/o/oauth2/v2/auth' : `https://www.facebook.com/${setup.graphVersion}/dialog/oauth`);
    u.search = new URLSearchParams({ client_id: setup.clientId!, redirect_uri: setup.redirectUri!, response_type: 'code', state,
      scope: (p === 'youtube' ? YOUTUBE_SCOPES : META_SCOPES[p as 'facebook' | 'instagram']).join(p === 'youtube' ? ' ' : ',') }).toString();
    if (p === 'youtube') { u.searchParams.set('code_challenge', createHash('sha256').update(verifier).digest('base64url')); u.searchParams.set('code_challenge_method','S256'); u.searchParams.set('access_type','offline'); u.searchParams.set('prompt','consent'); }
    return { transactionId: id, authorizationUrl: u.toString(), expiresAt };
  }
  async complete(id: string, p: SocialProvider, callback: string) {
    const t = this.transactions.get(id); this.transactions.delete(id);
    try {
      if (!t || t.provider !== p || t.expiresAt <= this.now() || typeof callback !== 'string' || callback.length > 4096) throw new Error();
      const u = new URL(callback), expected = new URL(t.setup.redirectUri!);
      if (u.origin !== expected.origin || u.pathname !== expected.pathname || u.hash || u.username || u.password || u.searchParams.has('error')) throw new Error();
      if (u.searchParams.getAll('state').length !== 1 || u.searchParams.getAll('code').length !== 1) throw new Error();
      const state = u.searchParams.get('state') ?? '', code = u.searchParams.get('code') ?? '';
      if (!code || code.length > 2048 || Buffer.byteLength(state) !== Buffer.byteLength(t.state) || !timingSafeEqual(Buffer.from(state),Buffer.from(t.state))) throw new Error();
      const credential = await this.deps.exchange(p,code,t.setup,t.verifier);
      const identity = await this.deps.verify(p,credential,t.setup.expectedAccountId);
      if (identity.platformId !== t.setup.expectedAccountId || t.generation !== this.generations.get(p) || t.expiresAt <= this.now()) throw new Error();
      return await this.deps.save(p,identity.platformId,credential);
    } catch { throw new Error('Authorization failed or expired. Reconnect to try again.'); }
  }
}

/** Main-only Google desktop receiver. Never passes codes/tokens through the renderer. */
export async function googleLoopbackReceiver(onCallback: (url: string) => Promise<void>): Promise<{ redirectUri: string; close: () => void }> {
  let timer: ReturnType<typeof setTimeout>;
  const server: Server = createServer((req,res) => {
    const address = server.address(); const port = typeof address === 'object' && address ? address.port : 0;
    if (req.method !== 'GET' || req.headers.host !== `127.0.0.1:${port}` || !req.url?.startsWith('/callback?') || req.url.length > 4096) { res.writeHead(400); res.end('Invalid callback'); return; }
    res.setHeader('Content-Type','text/plain'); res.setHeader('Cache-Control','no-store'); res.setHeader('Referrer-Policy','no-referrer');
    onCallback(`http://127.0.0.1:${port}${req.url}`).then(() => { res.end('Authorization checked. Return to Logica.'); }, () => { res.writeHead(400); res.end('Authorization failed. Return to Logica and reconnect.'); }).finally(close);
  });
  const close = () => { clearTimeout(timer); server.close(); };
  await new Promise<void>((resolve,reject) => { server.once('error',() => reject(new Error('Local callback unavailable'))); server.listen(0,'127.0.0.1',() => resolve()); });
  const address = server.address(); if (!address || typeof address === 'string') { close(); throw new Error('Local callback unavailable'); }
  timer = setTimeout(close,300000); timer.unref();
  return { redirectUri: `http://127.0.0.1:${address.port}/callback`, close };
}
