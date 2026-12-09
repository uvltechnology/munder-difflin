import type { BrowserDestination, BrowserProvider } from './browserSession';
export const POST_PLATFORMS: BrowserProvider[] = ['facebook', 'instagram', 'tiktok', 'youtube'];
export interface BrowserPostDraft { platforms: BrowserProvider[]; accounts: Partial<Record<BrowserProvider, string>>; destinations: Partial<Record<BrowserProvider, BrowserDestination>>; media: string[]; caption: string; timing: string }
export interface BrowserPostMedia { rel: string; sha256: string; bytes: number; modified: number; kind: 'image' | 'video' }
export interface BrowserPostPackage extends Omit<BrowserPostDraft, 'media'> { media: BrowserPostMedia[] }
export interface BrowserPostApproval { package: BrowserPostPackage; approvedAt: string; nonce: string; signature: string; handoff?: { state: 'sending' | 'sent' | 'uncertain'; messageId?: string } }
export interface BrowserPostView { draft: BrowserPostDraft; state: 'draft' | 'approved' | 'assigned' | 'needs-review' | 'handoff-uncertain'; approvedAt?: string; messageId?: string; detail: string }
export const emptyBrowserPost = (): BrowserPostDraft => ({ platforms: [], accounts: {}, destinations: {}, media: [], caption: '', timing: 'now' });
