/** Official-host-only transport. No provider payload or credential is used as an error message. */
export type SocialHttp = (url: string, init?: RequestInit) => Promise<Response>;
const HOSTS = new Set(['accounts.google.com', 'oauth2.googleapis.com', 'www.googleapis.com', 'youtube.googleapis.com',
  'graph.facebook.com', 'graph-video.facebook.com', 'rupload.facebook.com', 'open.tiktokapis.com']);
export function officialSocialUrl(value: string): URL {
  const u = new URL(value);
  if (u.protocol !== 'https:' || !HOSTS.has(u.hostname) || u.username || u.password || u.port || u.hash) throw new Error('Unsafe provider address');
  return u;
}
export const socialFetch: SocialHttp = async (url, init = {}) => {
  officialSocialUrl(url);
  return fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(60000) });
};
export async function socialJson(http: SocialHttp, url: string, init?: RequestInit): Promise<Record<string, any>> {
  officialSocialUrl(url);
  try {
    const r = await http(url, { ...init, redirect: 'error' });
    if (!r.ok) throw new Error();
    const reader = r.body?.getReader(); let bytes = 0; const chunks: Uint8Array[] = [];
    if (reader) {
      while (true) { const part = await reader.read(); if (part.done) break; bytes += part.value.length; if (bytes > 2 * 1024 * 1024) { await reader.cancel(); throw new Error(); } chunks.push(part.value); }
    }
    const result = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!result || typeof result !== 'object' || result.error) throw new Error();
    return result;
  } catch { throw new Error('Provider request failed; reconnect or check provider setup'); }
}
export function bearer(token: string): Record<string, string> { return { authorization: `Bearer ${token}` }; }
