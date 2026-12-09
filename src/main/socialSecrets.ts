import type { createSealedStore } from './sealedStore';
import type { SocialProvider } from '../shared/socialConnections';
import { createHash } from 'node:crypto';
export const socialClientSecretRef=(p:SocialProvider,clientId:string)=>`social-client:${p}:${createHash('sha256').update(clientId).digest('hex')}`;

export interface SocialCredential { accessToken: string; refreshToken?: string; expiresAt?: number; scopes?: string[] }
export interface SocialSecretStore {
  get(provider: SocialProvider, accountId: string): SocialCredential | undefined;
  set(provider: SocialProvider, accountId: string, value: SocialCredential): void;
  remove(provider: SocialProvider, accountId: string): void;
}
/** Separate refs and app-only use: generic integration/env broker grants cannot read these. */
export function socialSecretStore(sealed: ReturnType<typeof createSealedStore>): SocialSecretStore {
  const ref = (p: SocialProvider, id: string) => `social:${p}:${id}`;
  return {
    get(p, id) {
      const raw = sealed.get(ref(p, id), { kind: 'app' });
      if (!raw) return undefined;
      try { const c = JSON.parse(raw); return typeof c.accessToken === 'string' ? c : undefined; } catch { return undefined; }
    },
    set(p, id, value) {
      const r = sealed.set(ref(p, id), { kind: 'app' }, JSON.stringify(value));
      if (!r.ok) throw new Error('Secure credential storage unavailable');
    },
    remove(p, id) { sealed.remove(ref(p, id)); }
  };
}
