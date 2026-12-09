import { SOCIAL_PROVIDERS, type SocialConnectionView, type SocialProvider, socialText } from '../shared/socialConnections';
import type { SocialCredential, SocialSecretStore } from './socialSecrets';
import { readSocialJson, writeSocialJson } from './socialFiles';

export interface VerifiedIdentity {
  platformId: string; name: string; handle?: string; accountType: string;
  scopes: string[]; publicPostingEligible: boolean;
}
interface ConnectionDeps {
  file: string; secrets: SocialSecretStore; now?: () => number;
  targets?: Partial<Record<SocialProvider, string>>;
  verify: (p: SocialProvider, credential: SocialCredential, accountId: string) => Promise<VerifiedIdentity>;
  requiredScopes?: (p: SocialProvider) => string[];
  revoke?: (p: SocialProvider, c: SocialCredential) => Promise<void>;
  refresh?: (p: SocialProvider, c: SocialCredential) => Promise<SocialCredential>;
}
export class SocialConnectionsService {
  private records: Partial<Record<SocialProvider, SocialConnectionView>> = {};
  private generation: Partial<Record<SocialProvider, number>> = {};
  private now: () => number;
  constructor(private deps: ConnectionDeps) {
    this.now = deps.now ?? Date.now;
    const data = readSocialJson(deps.file);
    if (data !== undefined && (!data || typeof data !== 'object' || Array.isArray(data))) throw new Error('Invalid social connection state');
    for (const p of SOCIAL_PROVIDERS) {
      const r = (data as Partial<Record<SocialProvider, SocialConnectionView>> | undefined)?.[p];
      if (r?.platformId && socialText(r.platformId, 128)) {
        this.records[p] = { provider: p, platformId: r.platformId, name: socialText(r.name), handle: socialText(r.handle), accountType: socialText(r.accountType),
          connectionState: 'unverified', canPublishPublicly: false, blockers: ['Test connection to verify this session'], verifiedAt: r.verifiedAt, expiresAt: r.expiresAt };
      }
    }
  }
  list(): SocialConnectionView[] {
    return SOCIAL_PROVIDERS.map(p => {
      const v = this.records[p] ?? { provider: p, connectionState: 'not-connected' as const, canPublishPublicly: false, blockers: [] };
      const expired = v.expiresAt !== undefined && v.expiresAt <= this.now();
      return { ...v, ...(expired ? { connectionState: 'needs-reconnection' as const, canPublishPublicly: false, blockers: ['Authorization expired; reconnect'] } : {}),
        targetUrl: this.deps.targets?.[p], blockers: expired ? ['Authorization expired; reconnect'] : [...v.blockers] };
    });
  }
  private save() { writeSocialJson(this.deps.file, this.records); }
  storeCredential(p: SocialProvider, id: string, c: SocialCredential): void {
    if (!socialText(id, 128) || !/^[A-Za-z0-9_-]+$/.test(id) || !socialText(c.accessToken, 16000)) throw new Error('Invalid social credential');
    const old = this.records[p]?.platformId;
    this.deps.secrets.set(p, id, c);
    if (old && old !== id) this.deps.secrets.remove(p, old);
    this.generation[p] = (this.generation[p] ?? 0) + 1;
    this.records[p] = { provider: p, platformId: id, expiresAt: c.expiresAt, connectionState: 'unverified', canPublishPublicly: false, blockers: ['Test connection required'] };
    this.save();
  }
  async test(p: SocialProvider): Promise<SocialConnectionView> {
    const r = this.records[p];
    if (!r?.platformId) return this.list().find(v => v.provider === p)!;
    const generation = (this.generation[p] ?? 0)+1;
    this.generation[p]=generation;
    // A pending or failed test cannot retain a previous readiness assertion.
    r.canPublishPublicly = false; r.connectionState = 'unverified'; r.blockers = ['Testing connection'];
    let c = this.deps.secrets.get(p, r.platformId);
    try {
      if(c?.refreshToken && c.expiresAt!==undefined && c.expiresAt<=this.now() && this.deps.refresh){
        c=await this.deps.refresh(p,c);
        if(generation!==(this.generation[p]??0))return this.list().find(v=>v.provider===p)!;
        this.deps.secrets.set(p,r.platformId,c);r.expiresAt=c.expiresAt;
      }
      if (!c || (c.expiresAt !== undefined && c.expiresAt <= this.now())) throw new Error();
      const identity = await this.deps.verify(p, c, r.platformId);
      if (generation !== (this.generation[p] ?? 0)) return this.list().find(v => v.provider === p)!;
      const blockers: string[] = [];
      if (identity.platformId !== r.platformId) blockers.push('Account ID does not match the configured destination');
      if (p === 'facebook' && identity.accountType !== 'page') blockers.push('A managed Facebook Page is required; personal profiles are unsupported');
      if (p === 'instagram' && !['business', 'creator'].includes(identity.accountType)) blockers.push('An Instagram Professional account linked to the Page is required');
      if ((this.deps.requiredScopes?.(p) ?? []).some(s => !identity.scopes.includes(s))) blockers.push('Publishing permissions are missing; reconnect with the required access');
      if (!identity.publicPostingEligible) blockers.push('Client public publishing eligibility is not verified');
      if (p === 'tiktok') blockers.push('TikTok public posting is blocked: an eligible audited client is required; private team utilities are not eligible');
      this.records[p] = { ...r, ...(identity.platformId === r.platformId ? { name: socialText(identity.name), handle: socialText(identity.handle), accountType: socialText(identity.accountType) } : {}),
        connectionState: blockers.length ? 'limited' : 'connected', canPublishPublicly: blockers.length === 0, verifiedAt: this.now(), blockers };
    } catch {
      if (generation !== (this.generation[p] ?? 0)) return this.list().find(v => v.provider === p)!;
      this.records[p] = { ...r, connectionState: 'needs-reconnection', canPublishPublicly: false, blockers: ['Identity verification failed; reconnect and test again'] };
    }
    this.save(); return this.list().find(v => v.provider === p)!;
  }
  async disconnect(p: SocialProvider): Promise<SocialConnectionView> {
    this.generation[p] = (this.generation[p] ?? 0) + 1;
    const id = this.records[p]?.platformId;
    let revokeFailed = false;
    if (id) {
      const c = this.deps.secrets.get(p, id);
      // Disable locally before waiting for the network.
      delete this.records[p]; this.deps.secrets.remove(p, id); this.save();
      if (c && this.deps.revoke) { try { await this.deps.revoke(p, c); } catch { revokeFailed = true; } }
    }
    const view = this.list().find(v => v.provider === p)!;
    return revokeFailed ? { ...view, blockers: ['Local access removed. Remove the app from your provider settings to finish revocation.'] } : view;
  }
}
