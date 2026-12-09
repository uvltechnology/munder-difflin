import { useEffect, useState } from 'react';
import { EngineMark } from '../EngineMark';
import { PixelButton } from '../PixelButton';

export type GeminiKeyPresence = 'checking' | 'saved' | 'missing' | 'unreadable';

/** The broker returns presence only. A saved key is not an API validation. */
export function useGeminiKeyPresence(refresh: number): GeminiKeyPresence {
  const [presence, setPresence] = useState<GeminiKeyPresence>('checking');
  useEffect(() => {
    let alive = true;
    setPresence('checking');
    void window.cth.providerKeyHas('google').then(
      has => { if (alive) setPresence(has ? 'saved' : 'missing'); },
      () => { if (alive) setPresence('unreadable'); }
    );
    return () => { alive = false; };
  }, [refresh]);
  return presence;
}

export function GeminiConnectionRow({ presence, workers, onKey, onEngine }: {
  presence: GeminiKeyPresence; workers: number; onKey?: () => void; onEngine?: () => void;
}) {
  const label = presence === 'saved' ? 'API key saved' : presence === 'missing' ? 'No API key saved'
    : presence === 'checking' ? 'Checking saved key…' : 'Could not read key status';
  return (
    <section data-gemini-connection style={{ padding: '12px 0', borderTop: '1px solid var(--cth-ink-100)', fontSize: 12, lineHeight: '17px' }}>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        <EngineMark provider="gemini" size={18} /><strong>Google Gemini</strong>
        <span style={{ marginInlineStart: 'auto', color: 'var(--cth-ink-500)' }}>{label}</span>
      </div>
      <div style={{ marginTop: 5 }}>{workers} {workers === 1 ? 'worker' : 'workers'} set to Gemini.</div>
      <div style={{ color: 'var(--cth-ink-500)', marginTop: 4 }}>
        {workers === 0 ? 'Choose Gemini CLI in CEO AI settings or a worker’s Edit panel to use it. ' : ''}
        Gemini API usage percentage is not available in this panel. A saved key has not been tested here.
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
        {onKey && <PixelButton variant="secondary" size="sm" onClick={onKey}>API key settings</PixelButton>}
        {onEngine && <PixelButton variant="secondary" size="sm" onClick={onEngine}>CEO AI settings</PixelButton>}
      </div>
    </section>
  );
}
