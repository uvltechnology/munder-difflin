import { useCallback, useEffect, useRef, useState } from 'react';
import { POST_PLATFORMS, emptyBrowserPost, type BrowserPostDraft } from '@shared/browserPosting';
import { SOCIAL_MCP } from '@shared/browserSession';
import type { TaskBag, TaskBagSnapshot } from '@shared/taskBags';
import { useBrowserStatus } from '@/hooks/useBrowserStatus';
import { socialIndicator } from '../socialStatus';
import { SocialPlatformMark } from '../SocialStatusIcons';
import './taskPosting.css';

function MediaPreview({ root, taskId, rel, onReviewed }: { root: string; taskId: string; rel: string; onReviewed: (rel: string, hash: string) => void }) {
  const [url, setUrl] = useState(''), [detail, setDetail] = useState('Loading preview…');
  const image = /\.(png|jpe?g|webp)$/i.test(rel);
  useEffect(() => {
    let alive = true, objectUrl = ''; setUrl(''); setDetail('Loading preview…');
    void window.cth.hivePostingPreview(root, taskId, rel).then(result => {
      if (!alive) return;
      if (!result.ok) { setDetail('Preview unavailable. Open the original file to review.'); return; }
      const mime = image ? result.mime : /\.webm$/i.test(rel) ? 'video/webm' : /\.mov$/i.test(rel) ? 'video/quicktime' : 'video/mp4';
      objectUrl = URL.createObjectURL(new Blob([result.bytes], { type: mime })); setUrl(objectUrl);
      onReviewed(rel, result.sha256);
    }).catch(() => { if (alive) setDetail('Preview unavailable. Review the original file.'); });
    return () => { alive = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [root, taskId, rel, onReviewed]);
  return <div className="posting-preview">{url ? image ? <img src={url} alt={rel} /> : <video src={url} controls preload="metadata" /> : <p>{detail}</p>}</div>;
}
export function TaskPostingPanel({ root, bag, onChange }: { root: string; bag: TaskBag; onChange: (next: TaskBagSnapshot) => void }) {
  const { status, error: statusError, updateStatus } = useBrowserStatus();
  const [draft, setDraft] = useState<BrowserPostDraft>(() => structuredClone(bag.posting?.draft ?? emptyBrowserPost()));
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState(''), [reviewed, setReviewed] = useState(false);
  const [mediaHashes, setMediaHashes] = useState<Record<string, string>>({}), [previewVersion, setPreviewVersion] = useState(0);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const mediaReviewed = useCallback((rel: string, hash: string) => setMediaHashes(old => old[rel] === hash ? old : { ...old, [rel]: hash }), []);
  const [schedule, setSchedule] = useState(() => draft.timing === 'now' ? '' : draft.timing.slice(0, 16));
  const dirty = JSON.stringify(draft) !== JSON.stringify(bag.posting?.draft ?? emptyBrowserPost());
  const locked = bag.archived || ['assigned', 'handoff-uncertain'].includes(bag.posting?.state ?? '');
  const edit = (next: BrowserPostDraft) => { setDraft(next); setReviewed(false); setNotice(''); };
  const run = async (fn: () => Promise<void>) => { if (busy) return; setBusy(true); setNotice(''); try { await fn(); } catch (e) { setNotice(String(e).replace(/^Error:\s*/, '')); } finally { setBusy(false); } };
  const select = (platforms: BrowserPostDraft['platforms']) => edit({ ...draft, platforms, accounts: Object.fromEntries(platforms.map(p => [p, draft.accounts[p] || status?.accounts[p]?.name || ''])), destinations: Object.fromEntries(platforms.flatMap(p => { const d = draft.destinations[p] || status?.accounts[p]?.destination; return d ? [[p, d]] : []; })) });
  const save = (approve: boolean) => run(async () => {
    const next = await window.cth.hivePostingSave(root, bag.id, bag.revision!, draft, approve, mediaHashes); if (!alive.current) return; onChange(next);
    const stored = next.bags.find(b => b.id === bag.id)?.posting?.draft; if (stored) setDraft(stored);
    setReviewed(false); setNotice(approve ? 'Exact package approved. Use Assign to Lichty when ready to publish.' : 'Posting package saved inside this main task.');
  });
  const incompatible = draft.platforms.some(p => p === 'tiktok' || p === 'youtube') && (draft.media.length !== 1 || !/\.(mp4|mov|webm|m4v)$/i.test(draft.media[0] ?? ''));
  return <section className="task-posting" aria-label="Posting package">
    <h3>Posting package</h3><p>Choose the destinations, review the exact package, then approve. Lichty uses Gemini and the connected social MCP.</p>
    <p className="posting-connection"><strong>Chrome:</strong> {status?.state === 'connected' ? 'Connected' : status?.state ?? 'Checking…'} · <strong>Account checks:</strong> separate for each platform</p>
    {statusError && <p role="alert">{statusError}</p>}
    <fieldset disabled={busy || locked}><legend>1. Where to post</legend>
      <label><input type="checkbox" checked={draft.platforms.length === POST_PLATFORMS.length} onChange={e => select(e.target.checked ? [...POST_PLATFORMS] : [])} />All four platforms</label>
      <div className="posting-platforms">{POST_PLATFORMS.map(p => { const info = socialIndicator(status, p); return <label key={p} className="posting-platform" data-tone={info.tone}>
        <span><input type="checkbox" checked={draft.platforms.includes(p)} onChange={e => select(POST_PLATFORMS.filter(v => v === p ? e.target.checked : draft.platforms.includes(v)))} /><SocialPlatformMark provider={p} /><strong>{SOCIAL_MCP[p].label}</strong></span>
        <span>{status?.accounts[p]?.name || 'Account not identified'}</span><small>{info.label}</small>
        {draft.platforms.includes(p) && <><small>Reviewed destination: {draft.accounts[p] || 'Check account first'}</small><small>{draft.destinations[p]?.kind ?? 'Unique identity not verified'}</small><code>{draft.destinations[p]?.url || 'Check the exact Page/channel before approval'}</code></>}
      </label>; })}</div>
      <button type="button" disabled={!draft.platforms.length} onClick={() => { void run(async () => {
        let next = status; for (const p of draft.platforms) { next = await window.cth.browserAccount(p); updateStatus(next); }
        if (next) edit({ ...draft, accounts: Object.fromEntries(draft.platforms.map(p => [p, next!.accounts[p]?.name || ''])), destinations: Object.fromEntries(draft.platforms.flatMap(p => { const d = next!.accounts[p]?.destination; return d ? [[p, d]] : []; })) });
        setNotice('Selected account checks finished. Review the detected destinations before approving.');
      }); }}>Check selected accounts</button>
    </fieldset>
    <fieldset disabled={busy || locked}><legend>2. Media &amp; exact caption</legend>
      <button onClick={() => { void run(async () => { const files = await window.cth.hivePostingPick(root, bag.id); if (files.length) { setMediaHashes({}); setPreviewVersion(v => v + 1); edit({ ...draft, media: files }); } }); }}>Choose media</button><small> Office files only · up to 10 files · 64 MB total</small>
      <button type="button" onClick={() => { setMediaHashes({}); setPreviewVersion(v => v + 1); setReviewed(false); }}>Refresh previews</button>
      <ol className="posting-media">{draft.media.map((rel, index) => <li key={rel}><div><strong>{index + 1}. {rel}</strong><span><button aria-label={`Move ${rel} earlier`} disabled={!index} onClick={() => { const media = [...draft.media]; [media[index - 1], media[index]] = [media[index], media[index - 1]]; edit({ ...draft, media }); }}>↑</button><button aria-label={`Remove ${rel}`} onClick={() => edit({ ...draft, media: draft.media.filter((_, i) => i !== index) })}>Remove</button></span></div><MediaPreview key={previewVersion} root={root} taskId={bag.id} rel={rel} onReviewed={mediaReviewed} /></li>)}</ol>
      <label>Caption — exactly as it will be posted<textarea rows={6} maxLength={20000} value={draft.caption} onChange={e => edit({ ...draft, caption: e.target.value })} /></label>
      {incompatible && <p role="alert">TikTok / YouTube need one separately approved video in this flow. All keeps every selected destination; no platform will be silently skipped.</p>}
    </fieldset>
    <fieldset disabled={busy || locked}><legend>3. Time &amp; approval</legend>
      <label><input type="radio" name={`posting-time-${bag.id}`} checked={draft.timing === 'now'} onChange={() => edit({ ...draft, timing: 'now' })} />Now, after approval and assignment</label>
      <label><input type="radio" name={`posting-time-${bag.id}`} checked={draft.timing !== 'now'} onChange={() => edit({ ...draft, timing: schedule ? `${schedule}:00+08:00` : '' })} />Specific time · Asia/Manila<input type="datetime-local" value={schedule} onChange={e => { setSchedule(e.target.value); edit({ ...draft, timing: e.target.value ? `${e.target.value}:00+08:00` : '' }); }} /></label>
      <p>For a future time, keep Logica and Chrome open and the computer awake. Lichty reports actual publishing or a blocker.</p>
      <label><input type="checkbox" checked={reviewed} onChange={e => setReviewed(e.target.checked)} />I reviewed these exact accounts, ordered media, caption and time.</label>
      <div className="task-bag-actions"><button onClick={() => { void save(false); }}>Save posting draft</button><button disabled={!reviewed || !draft.platforms.length || !draft.media.length || !draft.caption.trim() || !draft.timing || incompatible || bag.state !== 'done' || draft.media.some(rel => !mediaHashes[rel]) || draft.platforms.some(p => !draft.destinations[p])} onClick={() => { void save(true); }}>Approve exact package</button></div>
      {bag.state !== 'done' && <p>Finish pending answers and verifier review before approval.</p>}
    </fieldset>
    {bag.posting && <p role="status">{bag.posting.detail}{bag.posting.approvedAt && <> Approved: {new Date(bag.posting.approvedAt).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })} (Manila).</>}</p>}
    {dirty && <p>Unsaved changes — the previous approval does not cover this revision.</p>}
    {bag.posting?.state === 'approved' && <button className="posting-assign" disabled={busy || dirty || locked || bag.state !== 'done'} onClick={() => { void run(async () => { const next = await window.cth.hivePostingAssign(root, bag.id, bag.revision!); if (!alive.current) return; onChange(next); setNotice('Posting assigned through the CEO to Lichty. Waiting for the visible receipt or blocker.'); }); }}>Assign approved post to Lichty</button>}
    {locked && <p>This package is {bag.archived ? 'archived' : 'already handed off or awaiting a delivery check'}. Open its reports before another posting request.</p>}
    {notice && <p role="status" className="task-bag-callout">{notice}</p>}
  </section>;
}
