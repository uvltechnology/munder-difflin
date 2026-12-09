import type { SocialProvider, SocialSetup } from '../../shared/socialConnections';
import type { SocialCredential } from '../socialSecrets';
import type { VerifiedIdentity } from '../socialConnections';
import { bearer, socialJson, type SocialHttp } from './http';
export const META_SCOPES = {
  facebook: ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'],
  instagram: ['pages_show_list', 'pages_read_engagement', 'instagram_basic', 'instagram_content_publish']
};
export function metaRoot(setup: SocialSetup): string {
  if (!setup.graphVersion || !/^v\d+\.0$/.test(setup.graphVersion)) throw new Error('Configure the app Graph API version');
  return `https://graph.facebook.com/${setup.graphVersion}`;
}
export async function exchangeMeta(http: SocialHttp, code: string, setup: SocialSetup, secret: string): Promise<SocialCredential> {
  const j = await socialJson(http, `${metaRoot(setup)}/oauth/access_token`, { method: 'POST', body: new URLSearchParams({ client_id: setup.clientId, client_secret: secret, redirect_uri: setup.redirectUri!, code }) });
  if (typeof j.access_token !== 'string') throw new Error('Authorization failed');
  return { accessToken: j.access_token, ...(Number.isFinite(j.expires_in) ? { expiresAt: Date.now() + j.expires_in * 1000 } : {}) };
}
export async function metaAccount(http: SocialHttp, p: 'facebook' | 'instagram', c: SocialCredential, expected: string, setup: SocialSetup) {
  const root = metaRoot(setup), headers = bearer(c.accessToken);
  const [accounts, permissions] = await Promise.all([
    socialJson(http, `${root}/me/accounts?fields=id,name,access_token,tasks,instagram_business_account{id,username,name,account_type}&limit=100`, { headers }),
    socialJson(http, `${root}/me/permissions`, { headers })
  ]);
  let batch=accounts,page:any;const seen=new Set<string>();
  for(let n=0;n<20;n++){
    page=batch.data?.find((a:any)=>p==='facebook'?a.id===expected:a.instagram_business_account?.id===expected);
    if(page||!batch.paging?.next)break;
    const after=batch.paging?.cursors?.after;
    if(typeof after!=='string'||after.length>2048||seen.has(after))throw new Error('Account pagination could not be verified');
    seen.add(after);batch=await socialJson(http,`${root}/me/accounts?fields=id,name,access_token,tasks,instagram_business_account{id,username,name,account_type}&limit=100&after=${encodeURIComponent(after)}`,{headers});
  }
  if (!page || !page.tasks?.includes('CREATE_CONTENT') || typeof page.access_token !== 'string') throw new Error('Configured Page account or content permission not found');
  const scopes = Array.isArray(permissions.data) ? permissions.data.filter((r: any) => r.status === 'granted').map((r: any) => r.permission) : [];
  const ig = page.instagram_business_account;
  const identity: VerifiedIdentity = { platformId: p === 'facebook' ? page.id : ig.id, name: p === 'facebook' ? page.name : ig.name ?? ig.username,
    handle: p === 'instagram' ? ig.username : undefined, accountType: p === 'facebook' ? 'page' : ig.account_type==='MEDIA_CREATOR' ? 'creator' : String(ig.account_type).toLowerCase(), scopes, publicPostingEligible: true };
  return { identity, pageToken: page.access_token as string, pageId: page.id as string };
}
export async function metaIdentity(http: SocialHttp, p: 'facebook' | 'instagram', c: SocialCredential, expected: string, setup: SocialSetup) {
  return (await metaAccount(http, p, c, expected, setup)).identity;
}
export async function revokeMeta(http: SocialHttp, c: SocialCredential, setup: SocialSetup) {
  await socialJson(http, `${metaRoot(setup)}/me/permissions`, { method: 'DELETE', headers: bearer(c.accessToken) });
}
export function metaScopes(p: SocialProvider): string[] { return p === 'facebook' || p === 'instagram' ? META_SCOPES[p] : []; }
