import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { secretCipher } from '../core/secrets';
import { isBrowserProvider, validBrowserDestination, type BrowserAccount, type BrowserProvider } from '../shared/browserSession';
import { POST_PLATFORMS, emptyBrowserPost, type BrowserPostApproval, type BrowserPostDraft, type BrowserPostMedia, type BrowserPostPackage, type BrowserPostView } from '../shared/browserPosting';
export function browserPostingKey(file: string): Buffer {
  const cipher = secretCipher(); if (!cipher.available()) throw new Error('Windows secure storage is unavailable. Approval was not saved.');
  if (!existsSync(file)) writeFileSync(file, cipher.encrypt(randomBytes(32).toString('hex')), { flag: 'wx', mode: 0o600 });
  if (lstatSync(file).isSymbolicLink()) throw new Error('Approval key needs review');
  const value = cipher.decrypt(readFileSync(file)); if (!/^[a-f0-9]{64}$/.test(value)) throw new Error('Approval key needs review'); return Buffer.from(value, 'hex');
}
export function postingMediaPath(root: string, rel: string): string {
  if (typeof rel !== 'string' || !rel || rel.length > 2048 || isAbsolute(rel) || rel.split(/[\\/]/).includes('..')) throw new Error('Choose media inside this office folder.');
  const home = realpathSync(root), file = realpathSync(resolve(home, rel)), distance = relative(home, file);
  if (!distance || distance.startsWith('..' + sep) || distance === '..' || isAbsolute(distance) || !statSync(file).isFile()) throw new Error('Media must stay inside this office folder.');
  return file;
}
function media(root: string, rel: string): BrowserPostMedia {
  const file = postingMediaPath(root, rel), info = statSync(file), ext = extname(file).toLowerCase();
  const kind = ['.png', '.jpg', '.jpeg', '.webp'].includes(ext) ? 'image' : ['.mp4', '.mov', '.webm', '.m4v'].includes(ext) ? 'video' : null;
  if (!kind || !info.size || info.size > 64 * 1024 * 1024) throw new Error('Use an image or video up to 64 MB per file.');
  const bytes = readFileSync(file); if (bytes.length !== info.size || statSync(file).mtimeMs !== info.mtimeMs) throw new Error('Media changed while reading. Review again.');
  return { rel: relative(realpathSync(root), file).replace(/\\/g, '/'), sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length, modified: info.mtimeMs, kind };
}
export function prepareBrowserPost(root: string, input: BrowserPostDraft, draftMode = false): BrowserPostPackage {
  if (!input || !Array.isArray(input.platforms) || !draftMode && !input.platforms.length || input.platforms.length > 4 || new Set(input.platforms).size !== input.platforms.length || input.platforms.some(p => !POST_PLATFORMS.includes(p))) throw new Error('Select Facebook, Instagram, TikTok, YouTube or All.');
  if (typeof input.caption !== 'string' || !draftMode && !input.caption.trim() || input.caption.length > 20000) throw new Error('Review the exact caption first.');
  if (!Array.isArray(input.media) || !draftMode && !input.media.length || input.media.length > 10 || new Set(input.media).size !== input.media.length) throw new Error('Choose 1–10 media files in posting order.');
  if (!(draftMode && input.timing === '') && input.timing !== 'now' && (typeof input.timing !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:00\+08:00$/.test(input.timing) || !Number.isFinite(Date.parse(input.timing)) || new Date(Date.parse(input.timing) + 8 * 3600000).toISOString().slice(0, 19) !== input.timing.slice(0, 19))) throw new Error('Choose now or a valid Asia/Manila date and time.');
  const accounts: BrowserPostDraft['accounts'] = {}, destinations: BrowserPostDraft['destinations'] = {};
  for (const p of input.platforms) {
    const name = input.accounts?.[p] ?? '', destination = input.destinations?.[p];
    if (typeof name !== 'string' || !draftMode && !name.trim() || name.length > 200 || (!draftMode || destination !== undefined) && !validBrowserDestination(p, destination)) throw new Error('Check the selected account and its unique Page/channel identity before approval.');
    accounts[p] = name; if (validBrowserDestination(p, destination)) destinations[p] = { kind: destination.kind, identity: destination.identity, url: destination.url };
  }
  const files = input.media.map(rel => media(root, rel));
  if (new Set(files.map(f => f.rel.toLowerCase())).size !== files.length) throw new Error('Choose each media file once.');
  if (files.reduce((total, f) => total + f.bytes, 0) > 64 * 1024 * 1024) throw new Error('Keep the whole posting package under 64 MB.');
  if (!draftMode && input.platforms.some(p => p === 'tiktok' || p === 'youtube') && (files.length !== 1 || files[0].kind !== 'video')) throw new Error('TikTok and YouTube need one approved video in this flow. All keeps these targets; approve a separate video package rather than silently skipping them.');
  if (!draftMode && files.some(f => f.kind === 'video') && files.length !== 1) throw new Error('Use one video, or an ordered image carousel.');
  return { platforms: POST_PLATFORMS.filter(p => input.platforms.includes(p)), accounts, destinations, media: files, caption: input.caption, timing: input.timing };
}
const signature = (root: string, id: string, value: Omit<BrowserPostApproval, 'signature' | 'handoff'>, key: Buffer) => createHmac('sha256', key).update(JSON.stringify([realpathSync(root), id, value])).digest('hex');
export function browserPostAccountMatches(provider: BrowserProvider, observed: BrowserAccount, pack: BrowserPostPackage): boolean {
  const expected = pack.destinations[provider], actual = observed.destination;
  return validBrowserDestination(provider, expected) && validBrowserDestination(provider, actual) && observed.name === pack.accounts[provider] && actual.identity === expected.identity && actual.url === expected.url && actual.kind === expected.kind;
}
export function approveBrowserPost(root: string, id: string, pack: BrowserPostPackage, key: Buffer, approvedAt: string): BrowserPostApproval {
  const value = { package: pack, approvedAt, nonce: randomBytes(16).toString('hex') }; return { ...value, signature: signature(root, id, value, key) };
}
export function browserPostApprovalValid(root: string, id: string, value: BrowserPostApproval, key: Buffer, hashFiles = true): boolean {
  try {
    const { package: pack, approvedAt, nonce } = value;
    const expected = signature(root, id, { package: pack, approvedAt, nonce }, key);
    if (typeof value.signature !== 'string' || !/^[a-f0-9]{64}$/.test(value.signature) || !timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(value.signature, 'hex'))) return false;
    if (!pack.platforms.every(p => validBrowserDestination(p, pack.destinations?.[p]))) return false;
    return pack.media.every(f => { const info = statSync(postingMediaPath(root, f.rel)); return info.size === f.bytes && info.mtimeMs === f.modified && (!hashFiles || media(root, f.rel).sha256 === f.sha256); });
  } catch { return false; }
}
export function browserPostView(root: string, id: string, raw: any, key: () => Buffer, consumed?: { state: 'sending' | 'sent'; messageId: string }): BrowserPostView | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const damaged = (): BrowserPostView | undefined => consumed || raw.approval?.handoff ? { draft: emptyBrowserPost(), state: consumed?.state === 'sent' ? 'assigned' : 'handoff-uncertain', messageId: consumed?.messageId, detail: 'A previous posting handoff exists, but this task copy is damaged. Check the original assignment and receipt; do not resend.' } : undefined;
  const draft = raw.draft ? { ...raw.draft, destinations: raw.draft.destinations ?? {} } as BrowserPostDraft : null;
  if (!draft || !Array.isArray(draft.platforms) || draft.platforms.length > 4 || draft.platforms.some(p => !POST_PLATFORMS.includes(p)) || !draft.accounts || typeof draft.accounts !== 'object' || Object.values(draft.accounts).some(name => typeof name !== 'string' || name.length > 200) || !Array.isArray(draft.media) || draft.media.length > 10 || draft.media.some(rel => typeof rel !== 'string' || rel.length > 2048) || typeof draft.caption !== 'string' || draft.caption.length > 20000 || typeof draft.timing !== 'string') return damaged();
  if (Array.isArray(draft.destinations) || typeof draft.destinations !== 'object' || Object.keys(draft.destinations).length > 4 || Object.entries(draft.destinations).some(([p, d]) => !isBrowserProvider(p) || !validBrowserDestination(p, d))) return damaged();
  let valid = false; try { valid = !!raw.approval && browserPostApprovalValid(root, id, raw.approval, key(), false) && JSON.stringify(prepareDraft(raw.approval.package)) === JSON.stringify(draft); } catch { /* a malformed record is never approval */ }
  const handoff = consumed ?? (raw.approval?.handoff ? { state: 'sending' as const } : undefined);
  return { draft, state: handoff?.state === 'sent' ? 'assigned' : handoff ? 'handoff-uncertain' : !raw.approval ? 'draft' : !valid ? 'needs-review' : 'approved', approvedAt: valid ? raw.approval.approvedAt : undefined, messageId: consumed?.messageId,
    detail: handoff?.state === 'sent' ? valid ? 'Assigned to Lichty through the CEO. Waiting for a published receipt or blocker.' : 'A previous approval was handed off; the current package differs. Check the original assignment and receipt before another post.' : handoff ? 'Delivery needs checking. Do not send twice; inspect Lichty’s task before retrying.' : !valid && raw.approval ? 'Package or exact destination changed. Review and approve again.' : valid ? 'Exact package approved; no post has been made by this panel.' : 'Draft only. Review the exact package before approval.' };
}
export const prepareDraft = (pack: BrowserPostPackage): BrowserPostDraft => ({ platforms: pack.platforms, accounts: pack.accounts, destinations: pack.destinations ?? {}, media: pack.media.map(f => f.rel), caption: pack.caption, timing: pack.timing });
export function browserPostHandoff(id: string, value: BrowserPostApproval): string {
  return `OWNER-APPROVED POSTING PACKAGE for main task ${id}. Approval ${value.nonce}, owner approved at ${value.approvedAt}. Assign ONE posting job to Lichty using Gemini and the connected per-platform social MCP. Keep the assignment inside this main task.\n${JSON.stringify(value.package, null, 2)}\nOnly the listed platforms/accounts are approved. Before uploading and again before final submission, read the current main task in hive/tasks.json: stop if it is missing, archived, has a different approval nonce/package, or the owner has withdrawn approval. Recheck only those accounts immediately before posting; match the canonical destination identity/URL and kind (a same-name Page/channel is not a match), verify media SHA256, exact caption, order and timing (Asia/Manila). Stop and report a blocker if any differs, a platform is unsupported, or approval has changed. Do not silently skip a target or retry a possibly published post. Report a visible published link/receipt for EACH destination, otherwise report not posted. The panel approval is not proof of publication. For a future time, keep Logica/Chrome open and the computer awake; never claim durable scheduling without evidence.`;
}
