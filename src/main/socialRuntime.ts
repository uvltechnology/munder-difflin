import { join } from 'node:path';
import { createSealedStore } from './sealedStore';
import { secretCipher } from '../core/secrets';
import { socialSecretStore, socialClientSecretRef } from './socialSecrets';
import { SocialConnectionsService } from './socialConnections';
import { SocialOAuth, googleLoopbackReceiver, socialSetupNeeds } from './socialOAuth';
import { socialFetch } from './socialProviders/http';
import { exchangeYouTube, revokeYouTube, refreshYouTube, youtubeIdentity, YOUTUBE_SCOPES } from './socialProviders/youtube';
import { exchangeMeta, metaIdentity, metaScopes, revokeMeta } from './socialProviders/meta';
import { SOCIAL_PROVIDERS, parseSocialSetup, type SocialProvider, type SocialSetup, type SocialSetupView, type SocialConnectionView } from '../shared/socialConnections';
import { readSocialJson, writeSocialJson } from './socialFiles';
import { safeSocialAuthorizationUrl } from './socialIpc';

export function createSocialRuntime(deps: { dataDir: string; officeRoot: () => string | null; openExternal: (url: string) => Promise<void> }) {
  const sealed = createSealedStore({ secretsFile: join(deps.dataDir,'social-secrets.json'), keyFile: join(deps.dataDir,'social-secret-store.key'), cipher: secretCipher });
  const secrets = socialSecretStore(sealed);
  const setupFile = join(deps.dataDir,'social-setup.json');
  const setups: Partial<Record<SocialProvider, SocialSetup>> = {};
  const raw = readSocialJson(setupFile);
  if (raw !== undefined && (!raw || typeof raw !== 'object' || Array.isArray(raw))) throw new Error('Invalid social setup state');
  for (const p of SOCIAL_PROVIDERS) { const x = (raw as Partial<Record<SocialProvider, unknown>> | undefined)?.[p]; if (x) setups[p] = parseSocialSetup(x); }
  const setupOf = (p: SocialProvider): SocialSetup => setups[p] ?? { clientId:'',expectedAccountId:'' };
  const targets: Partial<Record<SocialProvider,string>> = {};
  // Hints only; deliberately ignore any connection/readiness flags in worker-writable files.
  try {
    const root = deps.officeRoot(); const file = root ? readSocialJson(join(root,'video-production','publishing','accounts.json')) : null;
    const text = JSON.stringify(file ?? {});
    for (const p of SOCIAL_PROVIDERS) {
      const domain = p === 'facebook' ? 'facebook.com' : p === 'instagram' ? 'instagram.com' : p === 'youtube' ? 'youtube.com' : 'tiktok.com';
      const urls = text.match(/https:\/\/[^\s"\\<>]+/g) ?? [];
      targets[p] = urls.find(url => { try { const u = new URL(url); return !u.username && !u.password && (u.hostname === domain || u.hostname === `www.${domain}`); } catch { return false; } });
    }
  } catch { /* a missing hint never grants access */ }
  const verify = async (p: SocialProvider, c: Parameters<typeof youtubeIdentity>[1], expected: string) => {
    if (p === 'youtube') return youtubeIdentity(socialFetch,c);
    if (p === 'facebook' || p === 'instagram') return metaIdentity(socialFetch,p,c,expected,setupOf(p));
    throw new Error('TikTok eligible client required');
  };
  const connections = new SocialConnectionsService({ file:join(deps.dataDir,'social-connections.json'), secrets, targets, verify,
    refresh:async(p,c)=>{if(p!=='youtube')throw new Error('Reconnect required');return refreshYouTube(socialFetch,c,setupOf(p),sealed.get(socialClientSecretRef(p,setupOf(p).clientId),{kind:'app'}));},
    requiredScopes: p => p === 'youtube' ? YOUTUBE_SCOPES : metaScopes(p),
    revoke: async (p,c) => { if (p === 'youtube') await revokeYouTube(socialFetch,c); else if (p === 'facebook' || p === 'instagram') await revokeMeta(socialFetch,c,setupOf(p)); }
  });
  const receivers = new Map<SocialProvider,() => void>();
  const connecting = new Set<SocialProvider>();
  const loginFailures = new Set<SocialProvider>();
  const oauth = new SocialOAuth({ callbackReady:p => p === 'youtube', verify,
    exchange: async (p,code,setup,verifier) => {
      const secret = sealed.get(socialClientSecretRef(p,setup.clientId),{kind:'app'});
      return p === 'youtube' ? exchangeYouTube(socialFetch,code,setup,verifier,secret) : exchangeMeta(socialFetch,code,setup,secret ?? '');
    },
    save: async (p,id,c) => { connections.storeCredential(p,id,c); return connections.test(p); }
  });
  function cancelLogin(p: SocialProvider) { oauth.cancel(p); receivers.get(p)?.(); receivers.delete(p); connecting.delete(p); }
  function setupView(p: SocialProvider): SocialSetupView {
    const setup = setupOf(p); const hasClientSecret = sealed.has(socialClientSecretRef(p,setup.clientId));
    const setupRequired = socialSetupNeeds(p,setup,p === 'youtube');
    if (p !== 'youtube' && p !== 'tiktok' && !hasClientSecret) setupRequired.push('Meta app secret (stored securely after Save)');
    return { ...setup,hasClientSecret,setupRequired };
  }
  return { connections, secrets, sealed, setupOf, verify,
    list(): SocialConnectionView[] { return connections.list().map(v => {
      if (connecting.has(v.provider)) return { ...v,connectionState:'connecting',canPublishPublicly:false,blockers:['Finish login in your system browser. Login expires after five minutes.'] };
      if (loginFailures.has(v.provider)) return { ...v,connectionState:'needs-reconnection',canPublishPublicly:false,blockers:['Login failed, was denied or expired. Reconnect to try again.'] };
      const needs = setupView(v.provider).setupRequired;
      return v.connectionState === 'not-connected' && needs.length ? { ...v,blockers:needs } : v;
    }); },
    async setup(p: SocialProvider, input?: unknown) {
      if (input !== undefined) {
        const next = parseSocialSetup(input), clientSecret = (input as {clientSecret?:unknown}).clientSecret;
        if (clientSecret !== undefined && (typeof clientSecret !== 'string' || clientSecret.length > 4096)) throw new Error('Invalid client configuration');
        cancelLogin(p);
        // Changing app or destination revokes the old local connection before saving configuration.
        if (JSON.stringify(next) !== JSON.stringify(setupOf(p))) await connections.disconnect(p);
        if (typeof clientSecret === 'string' && clientSecret) {
          if (!sealed.set(socialClientSecretRef(p,next.clientId),{kind:'app'},clientSecret).ok) throw new Error('Secure client configuration unavailable');
        }
        setups[p] = next; writeSocialJson(setupFile,setups); loginFailures.delete(p);
      }
      return setupView(p);
    },
    async connect(p: SocialProvider) {
      cancelLogin(p); loginFailures.delete(p);
      const view = setupView(p); if (view.setupRequired.length) return { setupRequired:view.setupRequired };
      if (p !== 'youtube') return { setupRequired:['Registered HTTPS callback receiver required'] };
      let transactionId = '';
      const receiver = await googleLoopbackReceiver(async url => {
        try { await oauth.complete(transactionId,p,url); } catch { loginFailures.add(p); throw new Error('Login failed'); }
        finally { connecting.delete(p); receivers.delete(p); }
      });
      receivers.set(p,receiver.close);
      try {
        const result = await oauth.start(p,{...setupOf(p),redirectUri:receiver.redirectUri});
        if (!result.authorizationUrl || !result.transactionId || !safeSocialAuthorizationUrl(p,result.authorizationUrl)) throw new Error('Official login unavailable');
        transactionId = result.transactionId; connecting.add(p);
        const timeout = setTimeout(() => { if (receivers.get(p) === receiver.close) { cancelLogin(p); loginFailures.add(p); } },300000); timeout.unref();
        await deps.openExternal(result.authorizationUrl);
        // Authorization URL and code stay main-only.
        return { expiresAt:result.expiresAt };
      } catch { cancelLogin(p); throw new Error('Could not start official login'); }
    },
    test: (p: SocialProvider) => connections.test(p),
    async disconnect(p: SocialProvider) { cancelLogin(p); loginFailures.delete(p); return connections.disconnect(p); }, cancelLogin,
    close() { for (const p of SOCIAL_PROVIDERS) cancelLogin(p); }
  };
}
