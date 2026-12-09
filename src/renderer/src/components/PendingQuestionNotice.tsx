export function PendingQuestionNotice({ name, queued, answering, deliveryPaused = null, onAnswer }: {
  name: string; queued: number; answering: boolean; deliveryPaused?: boolean | null; onAnswer: () => void;
}) {
  return (
    <section aria-label="Kailangan ng sagot mo" role="status" style={{
      flexShrink: 0, padding: '12px', display: 'flex', alignItems: 'center', gap: 12,
      flexWrap: 'wrap', borderBottom: '1px solid var(--cth-ink-100)', background: 'var(--cth-lemon-light)',
      color: 'var(--cth-ink-900)', fontFamily: 'var(--cth-font-ui)', fontSize: 13, lineHeight: '19px'
    }}>
      <div style={{ flex: '1 1 220px', minWidth: 0 }}>
        <strong>{answering ? 'Dito sasagot' : 'Kailangan ng sagot mo'} · {name}</strong>
        <div>{answering
          ? 'Sagutin ang tanong sa panel sa ibaba. Pumili ng sagot o isulat ang sarili mong sagot, saka kumpirmahin ayon sa nakasaad sa panel.'
          : 'May tanong o confirmation na hinihintay ang CEO. Buksan ito para makita ang tanong at makasagot.'}</div>
        {queued > 0 && <div style={{ marginTop: 4 }}>
          {queued} instruction{queued === 1 ? '' : 's'} ang naka-queue at hindi pa naipadala.{' '}
          {deliveryPaused === true
            ? 'Naka-pause ang automatic delivery. Pagkatapos sumagot, gamitin ang Auto: paused para i-resume ang queue.'
            : deliveryPaused === false
            ? 'Ipapadala ang mga ito pagkatapos mong sagutin o isara ang tanong at matapos ang kasalukuyang turn.'
            : 'Hihintayin din ang delivery status ng CEO bago maipadala ang queue.'}
        </div>}
      </div>
      {!answering && <button type="button" onClick={onAnswer} className="cth-input" style={{
        cursor: 'pointer', padding: '8px 12px', color: 'var(--cth-ink-900)', background: 'var(--cth-paper-100)', font: 'inherit', fontWeight: 600
      }}>Sagutin ang tanong</button>}
    </section>
  );
}
