import type { SocialSetup } from '../../shared/socialConnections';
import type { SocialCredential } from '../socialSecrets';
import type { VerifiedIdentity } from '../socialConnections';
import { bearer, socialJson, type SocialHttp } from './http';
// videos.update (the final visibility change) requires force-ssl; upload-only is insufficient.
export const YOUTUBE_SCOPES = ['https://www.googleapis.com/auth/youtube.force-ssl'];
export async function exchangeYouTube(http: SocialHttp, code: string, setup: SocialSetup, verifier: string, clientSecret?: string): Promise<SocialCredential> {
  const body = new URLSearchParams({ code, client_id: setup.clientId, redirect_uri: setup.redirectUri!, grant_type: 'authorization_code', code_verifier: verifier,
    ...(clientSecret ? { client_secret: clientSecret } : {}) });
  const j = await socialJson(http, 'https://oauth2.googleapis.com/token', { method: 'POST', body });
  if (typeof j.access_token !== 'string' || j.token_type?.toLowerCase() !== 'bearer') throw new Error('Authorization failed');
  return { accessToken: j.access_token, ...(typeof j.refresh_token === 'string' ? { refreshToken: j.refresh_token } : {}),
    ...(Number.isFinite(j.expires_in) ? { expiresAt: Date.now() + j.expires_in * 1000 } : {}), scopes: typeof j.scope === 'string' ? j.scope.split(' ') : [] };
}
export async function youtubeIdentity(http: SocialHttp, c: SocialCredential): Promise<VerifiedIdentity> {
  const [j, token] = await Promise.all([
    socialJson(http, 'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', { headers: bearer(c.accessToken) }),
    socialJson(http, `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(c.accessToken)}`)
  ]);
  if (!Array.isArray(j.items) || j.items.length !== 1 || typeof j.items[0].id !== 'string') throw new Error('Select exactly one YouTube channel');
  const item = j.items[0];
  // Official November 2, 2026 policy removed the private-only restriction for unverified projects.
  return { platformId: item.id, name: item.snippet?.title ?? 'YouTube channel', handle: item.snippet?.customUrl,
    accountType: 'channel', scopes: typeof token.scope === 'string' ? token.scope.split(' ') : [], publicPostingEligible: true };
}
export async function revokeYouTube(http: SocialHttp, c: SocialCredential): Promise<void> {
  const r = await http('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token: c.refreshToken ?? c.accessToken }), redirect: 'error' });
  if (!r.ok) throw new Error('Revocation failed');
}
export async function refreshYouTube(http:SocialHttp,c:SocialCredential,setup:SocialSetup,clientSecret?:string):Promise<SocialCredential>{
  if(!c.refreshToken)throw new Error('Reconnect required');
  const j=await socialJson(http,'https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({client_id:setup.clientId,grant_type:'refresh_token',refresh_token:c.refreshToken,...(clientSecret?{client_secret:clientSecret}:{})})});
  if(typeof j.access_token!=='string'||!Number.isFinite(j.expires_in))throw new Error('Reconnect required');
  return{...c,accessToken:j.access_token,expiresAt:Date.now()+j.expires_in*1000};
}
