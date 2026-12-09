import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PixelPanel } from './PixelPanel';
import { PixelBadge, labelKeyByStatus, StatusKind } from './PixelBadge';
import { useHasTerminalDraft } from './terminalPool';
import { SpritePortrait } from './SpritePortrait';
import { RealtimeMichaelToggle } from './RealtimeMichaelToggle';
import { CostHud } from '@/realtime/CostHud';
import { AccentColorName } from '@/design/tokens';
import { OfficeCharacterName } from '@/scene/office/castRoster';
import { AgentNameEditor } from './AgentNameEditor';
import { EngineMark } from './EngineMark';
import { actionWords } from '@shared/floorActionWord';
import { ENGINE_NAME } from '@shared/engine';
import { modelWord } from '@/store/config';
import type { AgentProvider } from '@shared/agentProvider';
import type { AgentExit } from '@shared/agentExit';
import { Ago } from './agentRow/Ago';
import { ContextGauge, contextPercent, percentColor, segmentsOf } from './agentRow/ContextGauge';
import type { OfficeActivityView } from './agentRow/officeActivityView';
import { AIConnectionDot } from './agentRow/AIConnectionDot';
import { employeeCardView } from './agentRow/employeeCardView';
import { EmployeeDepartment } from './agentRow/EmployeeDepartment';
import { SalesUnreadBadge } from './sales/SalesUnreadBadge';

export interface AgentCardProps {
  agentId?: string;
  name: string;
  role?: string;
  character: OfficeCharacterName;
  accent: AccentColorName;
  status: StatusKind;
  officeActivity?: OfficeActivityView;
  /** Accountable ledger work, independent of the actual CLI run state. */
  assignedWork?: boolean;
  /** This agent's pty, if it has one. Only used to notice that the USER has
   *  unsent text on its prompt — which holds the agent's queue, and otherwise
   *  looks identical to an idle agent with nothing to do. */
  ptyId?: string;
  project: string;
  action?: string;
  /** Context gauge: 0..8 segments filled (session context ÷ context limit). */
  progress?: number;
  /** Live context size (tokens) — shown in the gauge tooltip. */
  contextTokens?: number;
  /** Context-window limit (tokens) assumed for the agent's model. */
  contextLimit?: number;
  selected?: boolean;
  /** Your clone — gets a persistent accent frame + BOSS tag so it stands out.
   *  (`isGod` / the `god` agent id stay as-is internally; this is display only.) */
  isGod?: boolean;
  onClick?: () => void;
  /** Persists an inline display-name edit; identity and hive paths stay unchanged. */
  onRename?: (name: string) => Promise<{ ok: boolean; error?: string }>;
  /** Number of ledger tasks this agent is actively DOING. Since 0.5.3 the card
   *  names the ticket on its live line instead of a sticky; the count is the
   *  ticket line's tooltip. Clicking the ticket id opens the first one. */
  doingCount?: number;
  onTaskNoteClick?: () => void;
  draggable?: boolean; // must sit on the <button> itself — Chromium won't start a drag on an ancestor from inside a form control
  /** Private note, kept on the record; the roster row and editor show it. */
  note?: string;
  /** Opens the note editor (the strip owns the editing overlay). */
  onEditNote?: () => void;
  /* ---- 0.5.3, F25: what the new card says that the old one did not ------ */
  provider?: AgentProvider;
  model?: string;
  /** The ticket the agent is on (store/taskLedger ticketOf): id on the live line. */
  ticketId?: string;
  ticketTitle?: string;
  /** When the agent last did anything (the activity digest), for the age. */
  lastTs?: number;
  /** Set when the process ended on its own (feature 18): the live line says so. */
  exit?: AgentExit;
  onHold?: boolean;
  /** Right click: the surface's agent menu. */
  onContextMenu?: (e: React.MouseEvent) => void;
  /** A counter; each new value opens the name editor (the menu's Rename). */
  editRequest?: number;
}

export const CARD_W = 236;
export const CARD_H = 112;

/**
 * Consistent employee identity above the engine and actual work evidence.
 * The orchestrator retains its accent surface and separate voice controls.
 */
export function AgentCard({
  agentId, name, role, character, accent, status, officeActivity, assignedWork, ptyId, project, action, progress = 0,
  contextTokens, contextLimit, selected, isGod, onClick, onRename,
  doingCount = 0, onTaskNoteClick, draggable,
  provider, model, ticketId, ticketTitle, lastTs, exit, onHold, onContextMenu, editRequest
}: AgentCardProps) {
  const { t } = useTranslation();
  const [hover, setHover] = useState(false);
  const typing = useHasTerminalDraft(ptyId);
  const showTyping = typing && !exit && officeActivity?.label !== 'Waking';
  const identity = employeeCardView({ name, role, character, isGod }, showTyping
    ? { status: 'typing', aiPaused: false }
    : officeActivity ?? { status, aiPaused: false });
  const work = identity.work;

  // IDENTITY and SELECTION are two different things: god is marked by its
  // SURFACE, everyone shares the same 1px panel border, and selection is one
  // accent-independent ring, identical on every card, god included.
  const selectionRing = selected ? '0 0 0 2px var(--cth-brand)' : '';
  const lift = (isGod ? -2 : 0) - (hover ? 1 : 0) - (selected ? 1 : 0);
  const godSurface: React.CSSProperties = isGod
    ? { background: `var(--cth-${accent}-light)`, boxShadow: `inset 0 0 0 1px var(--cth-${accent})` }
    : {};
  const dropShadow = isGod
    ? `0 6px 16px rgba(48,24,96,${hover ? 0.18 : 0.12})`
    : (hover ? '0 3px 10px rgba(48,24,96,0.12)' : 'none');
  const outerShadow = [selectionRing, dropShadow === 'none' ? '' : dropShadow].filter(Boolean).join(', ') || 'none';

  // The gauge is the classic 0..8 `progress`; the percent is the session's own
  // arithmetic. Null means no session.
  const pct = contextPercent(contextTokens, contextLimit);
  const segments = pct !== null ? segmentsOf(pct) : Math.min(8, Math.max(0, progress));
  const gaugeTitle = pct !== null ? t('agentRow.contextTitle', { pct }) : t('agentCard.contextGaugeTitle');
  const engine = ENGINE_NAME[provider ?? 'claude'];
  const word = modelWord(provider, model) ?? t('fullscreenTerminal.cliDefault');
  const crashed = exit?.verdict === 'crashed';
  // The live line: the ticket id, then what the agent is doing now, or the
  // ticket's title while it says nothing, or its status word (a waiting agent
  // with nothing to say is waiting, not idle). A dead agent says so.
  const liveText = exit
    ? `${crashed ? t('agentRow.crashed') : exit.verdict === 'finished' ? t('agentRow.finished') : t('agentRow.stopped')} · ${exit.exitCode !== undefined ? `exit ${exit.exitCode}` : exit.signal !== undefined ? `signal ${exit.signal}` : ''}`.replace(/ · $/, '')
    : work ? work.detail ?? (action ? actionWords(action, t) : ticketTitle || t(labelKeyByStatus[work.status])) : ticketTitle || '';
  const ticketTip = doingCount > 1 ? t('agentCard.doingTasksPlural', { count: doingCount }) : doingCount === 1 ? t('agentCard.doingTasks', { count: doingCount }) : ticketTitle;

  return (
    <div
      role="button"
      tabIndex={0}
      data-agent-strip-card={name}
      data-assigned-work={assignedWork ? '' : undefined}
      onClick={onClick}
      onContextMenu={onContextMenu}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onClick?.();
        }
      }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      draggable={draggable}
      aria-current={selected ? 'true' : undefined}
      className="cth-titlebar-nodrag"
      style={{
        width: CARD_W, minWidth: CARD_W, height: CARD_H,
        padding: 0, border: 'none', background: 'transparent', cursor: 'pointer', textAlign: 'left',
        position: 'relative',
        transform: lift ? `translateY(${lift}px)` : 'none',
        boxShadow: outerShadow,
        borderRadius: 12,
        transition: 'transform 160ms var(--cth-ease), box-shadow 160ms var(--cth-ease)'
      }}
    >
      <PixelPanel
        variant="default"
        style={{ height: '100%', padding: '6px 8px 8px', ...godSurface,
          ...(assignedWork ? { boxShadow: 'inset 0 0 0 2px var(--cth-mint)' } : {}) }}
        noPadding
      >
        <div style={{ display: 'flex', gap: 8, height: '100%' }}>
          {/* Portrait tile — vertically centred so the card reads calm and even. */}
          <div style={{
            width: 36, height: 56, alignSelf: 'center',
            background: isGod ? 'var(--cth-paper-100)' : `var(--cth-${accent}-light)`,
            boxShadow: `inset 0 0 0 1px var(--cth-ink-${isGod ? '300' : '100'})`,
            display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
            flexShrink: 0
          }}>
            <SpritePortrait character={character} size={36} />
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            {/* Identity is stable while office-floor activities change. */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0, height: 16 }}>
              {onRename ? (
                <AgentNameEditor name={name} onCommit={onRename} uppercase fontSize={11} editRequest={editRequest} pencil={false} />
              ) : (
                <span style={{
                  fontFamily: 'var(--cth-font-display)', fontSize: 11, lineHeight: '16px',
                  color: 'var(--cth-ink-900)', flex: 1, minWidth: 0,
                  whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                }}>{name.toUpperCase()}</span>
              )}
              {isGod && (
                <span data-boss style={{
                  fontFamily: 'var(--cth-font-display)', fontSize: 10, lineHeight: '13px',
                  background: `var(--cth-${accent})`, color: 'var(--cth-ink-900)',
                  padding: '1px 4px 0', flexShrink: 0
                }}>{t('agentCard.boss')}</span>
              )}
              {onHold && (
                <span data-hold title={t('agentRow.oneOnOne')} style={{
                  fontSize: 11, lineHeight: '14px', padding: '0 4px', flexShrink: 0,
                  background: 'var(--cth-cream-100)', boxShadow: 'inset 0 0 0 1px var(--cth-ink-100)', color: 'var(--cth-ink-500)'
                }}>1:1</span>
              )}
              {!isGod && <EmployeeDepartment department={identity.department} />}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0, minHeight: 14 }}>
              <span data-employee-position title={identity.position} style={{ flex: 1, minWidth: 0, fontSize: 11, lineHeight: '14px', color: 'var(--cth-ink-700)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{identity.position}</span>
              {isGod && <EmployeeDepartment department={identity.department} />}
            </div>
            {/* Engine tile, model, context percent. */}
            <div data-engine-line style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0, height: 16, fontSize: 12, color: 'var(--cth-ink-500)' }}>
              <AIConnectionDot agentId={agentId} crashed={crashed} paused={officeActivity?.aiPaused}/>
              <EngineMark provider={provider} size={13} title={`${engine} · ${word}`} />
              <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{word}</span>
              {pct !== null && (
                <span data-context-pct title={gaugeTitle} style={{ flexShrink: 0, fontVariantNumeric: 'tabular-nums', fontWeight: 500, color: percentColor(pct) }}>{pct}%</span>
              )}
            </div>
            {/* The ticket id and actual work, with its age at the end.
                A crash takes the whole line in coral. */}
            {(work || liveText || ticketId) && <div
              data-live-line
              title={`${project}: ${liveText}`}
              style={{
                display: 'flex', alignItems: 'center', gap: 5, minWidth: 0, height: 16,
                fontSize: 12, lineHeight: '16px',
                color: exit ? 'var(--cth-coral)' : 'var(--cth-ink-500)'
              }}
            >
              {work && !work.detail && <PixelBadge status={work.status} label={work.label} style={{ padding: '0 4px', gap: 4, fontSize: 10, lineHeight: '14px' }} />}
              {!exit && ticketId && (
                <span
                  data-ticket={ticketId} title={ticketTip}
                  onClick={(e) => { if (onTaskNoteClick) { e.stopPropagation(); onTaskNoteClick(); } }}
                  style={{ flexShrink: 0, fontFamily: 'var(--cth-font-mono, ui-monospace, Menlo, monospace)', fontSize: 11, color: 'var(--cth-ink-500)', cursor: onTaskNoteClick ? 'pointer' : undefined }}
                >{ticketId}</span>
              )}
              <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{liveText}</span>
              {!exit && <Ago ts={officeActivity?.changedAt ?? lastTs} style={{ fontSize: 11 }} />}
            </div>}
            {/* God: voice on its own compact row, above the gauge as before. */}
            {isGod && (
              <div
                style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, overflow: 'hidden', height: 16 }}
                onClick={(e) => e.stopPropagation()}
              >
                <RealtimeMichaelToggle />
                <CostHud compact />
              </div>
            )}
            {/* The bottom edge: a Sales employee's inbox badge on its own line, above the gauge. It used to share the
                role line and squeezed "Quotes & Follow-ups" down to "Quotes &…"; the rows above stay aligned
                with every other card and the badge takes the spare height. (Renders nothing for non-Sales roles.) */}
            <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 3, minWidth: 0, maxWidth: '100%' }}>
              <SalesUnreadBadge member={{ name, role, character, isGod }} agentId={agentId} />
              <div style={{ display: 'flex', alignSelf: 'stretch' }} title={gaugeTitle}>
                <ContextGauge segments={segments} accent={accent} height={4} />
              </div>
            </div>
          </div>
        </div>
      </PixelPanel>
    </div>
  );
}
