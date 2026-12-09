/**
 * Resource saving is automatic. Leave the saved terminal visible while idle;
 * show a small notice only while queued work starts the AI process.
 */
import { useTranslation } from 'react-i18next';
import { useStore } from '@/store/store';

export function SleepOverlay({ ptyId }: { ptyId: string }) {
  const { t } = useTranslation();
  const agent = useStore((s) => s.agents.find((a) => a.ptyId === ptyId));
  if (!agent || agent.isGod || !agent.waking) return null;
  return (
    <div
      role="status"
      data-agent-sleep="waking"
      style={{
        position: 'absolute', top: 12, insetInlineEnd: 12, zIndex: 3, maxWidth: 300,
        display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px',
        background: 'var(--cth-paper-100)', color: 'var(--cth-ink-700)',
        boxShadow: 'inset 0 0 0 1px var(--cth-ink-500), var(--cth-shadow-hard)'
      }}
    >
      <span style={{ fontFamily: 'var(--cth-font-display)', fontSize: 8, lineHeight: '12px', textTransform: 'uppercase', color: 'var(--cth-ink-900)' }}>
        {t('pro.agentSleep.starting', 'Starting AI…')}
      </span>
      <span style={{ fontSize: 12, lineHeight: '16px' }}>
        {t('pro.agentSleep.wakingDetail', 'Resuming this agent’s session. Your message stays queued until it is ready.')}
      </span>
    </div>
  );
}
