import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type SidebarTab } from '@/store/store';
import { type AccentColorName } from '@/design/tokens';
import { Icon, type IconName } from './Icon';

// v0.3.4: the files tab is gone — the per-agent IDE button (header) opens the
// full Monaco editor + file tree, which superseded the read-only browser.
const TABS: { key: SidebarTab; labelKey: string; icon: IconName }[] = [
  { key: 'terminal', labelKey: 'sidebar.terminal', icon: 'terminal' },
  // The engine's own record of the conversation, read only.
  { key: 'history',  labelKey: 'sidebar.history',  icon: 'clock' },
  { key: 'git',      labelKey: 'sidebar.git',      icon: 'code' },
  { key: 'messages', labelKey: 'sidebar.messages', icon: 'bell' },
  { key: 'traces',   labelKey: 'sidebar.traces',   icon: 'web' }
];

export interface SidebarTabsProps {
  sales?: boolean;
  marketing?: boolean;
  current: SidebarTab;
  accent: AccentColorName;
  onChange: (tab: SidebarTab) => void;
}

export function SidebarTabs({ current, accent, onChange, sales,marketing }: SidebarTabsProps) {
  const { t } = useTranslation();
  // Five tabs with icons are wider than the docked sidebar can be dragged to. They used to be squeezed
  // by `flex: 1` and clipped at the edge with nothing to say more existed ("ME…"). Now the bar scrolls,
  // fades at whichever edge has more, and keeps the selected tab in view.
  const bar = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ start: false, end: false });
  const measure = () => {
    const el = bar.current;
    if (!el) return;
    const start = el.scrollLeft > 2, end = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setMore((m) => (m.start === start && m.end === end ? m : { start, end }));
  };
  useLayoutEffect(() => {
    measure();
    const el = bar.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    bar.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
  }, [current]);
  const fade = `linear-gradient(to right, transparent 0, #000 ${more.start ? 22 : 0}px, #000 calc(100% - ${more.end ? 22 : 0}px), transparent 100%)`;
  return (
    <div
      ref={bar}
      className="cth-tabbar"
      role="tablist"
      onScroll={measure}
      style={{
        display: 'flex',
        gap: 0,
        overflowX: 'auto',
        background: 'var(--cth-cream-200)',
        boxShadow: 'inset 0 -2px 0 var(--cth-brand)',
        WebkitMaskImage: more.start || more.end ? fade : undefined,
        maskImage: more.start || more.end ? fade : undefined,
        flexShrink: 0
      }}>
      {(marketing?[{key:'marketing' as SidebarTab,labelKey:'Marketing',icon:'web' as IconName},...TABS]:sales?[{key:'conversations' as SidebarTab,labelKey:'Client conversations',icon:'bell' as IconName},...TABS]:TABS).map(tab => {
        const active = current === tab.key;
        return (
          <button
            key={tab.key}
            onClick={() => onChange(tab.key)}
            role="tab"
            aria-selected={active}
            style={{
              // Grow to share spare width, never shrink below the label: overflow scrolls instead of clipping.
              flex: '1 0 auto',
              whiteSpace: 'nowrap',
              height: 38,
              padding: '0 12px',
              border: 'none',
              cursor: 'pointer',
              background: active ? 'var(--cth-cream-100)' : 'transparent',
              boxShadow: active
                ? `inset 0 -3px 0 var(--cth-${accent}), inset 1px 0 0 var(--cth-ink-900), inset -1px 0 0 var(--cth-ink-900)`
                : 'inset 0 0 0 0',
              fontFamily: 'var(--cth-font-display)',
              fontSize: 11,
              lineHeight: '15px',
              color: active ? 'var(--cth-ink-900)' : 'var(--cth-ink-500)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6
            }}
          >
            <Icon name={tab.icon} /> {(tab.key==='marketing'?'Marketing':tab.key==='conversations'?'Client conversations':t(tab.labelKey)).toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}
