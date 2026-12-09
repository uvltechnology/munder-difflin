import { CSSProperties, ReactNode } from 'react';
import { AccentColorName } from '@/design/tokens';

type Variant = 'default' | 'inset' | 'active' | 'terminal' | 'dialog';

export interface PixelPanelProps {
  variant?: Variant;
  title?: string;
  accent?: AccentColorName;
  children?: ReactNode;
  style?: CSSProperties;
  className?: string;
  noPadding?: boolean;
}

const borderByVariant: Record<Variant, string> = {
  default:  'var(--cth-panel-border)',
  inset:    'var(--cth-panel-border-inset)',
  active:   'var(--cth-panel-border)',  // accent overlay added separately
  terminal: 'var(--cth-panel-border-terminal)',
  dialog:   'var(--cth-panel-border-dialog)'
};

const radiusByVariant: Record<Variant, number> = {
  default: 12, inset: 10, active: 12, terminal: 10, dialog: 18
};

// Soft depth for the variants that float (the dialog) or card up (default).
const liftByVariant: Record<Variant, string> = {
  default:  ', var(--cth-shadow-sm)',
  inset:    '',
  active:   ', var(--cth-shadow-sm)',
  terminal: '',
  dialog:   ', var(--cth-shadow-lg)'
};

const fillByVariant: Record<Variant, string> = {
  default:  'var(--cth-cream-100)',
  inset:    'var(--cth-cream-200)',
  active:   'var(--cth-cream-100)',
  terminal: 'var(--cth-paper-100)',
  dialog:   'var(--cth-cream-50)'
};

export function PixelPanel({
  variant = 'default',
  title,
  accent,
  children,
  style,
  className,
  noPadding = false
}: PixelPanelProps) {
  const radius = radiusByVariant[variant];
  const baseStyle: CSSProperties = {
    background: fillByVariant[variant],
    boxShadow: `${borderByVariant[variant]}${liftByVariant[variant]}`,
    borderRadius: radius,
    padding: noPadding ? 0 : 'var(--cth-space-3)',
    position: 'relative',
    ...style
  };

  // Active variant: a soft accent ring (was a 3-layer pixel frame)
  if (variant === 'active' && accent) {
    baseStyle.boxShadow = `
      inset 0 0 0 1px var(--cth-ink-100),
      inset 0 0 0 2px var(--cth-${accent}),
      var(--cth-shadow-md)`;
  }

  return (
    <div className={className} style={baseStyle}>
      {title && (
        <div
          style={{
            margin: noPadding ? 0 : '-12px -12px 12px',
            padding: '10px 16px',
            // Logica: the title bar is the brand-violet band from the design board
            // (an accent-coloured panel keeps its accent).
            background: accent ? `var(--cth-${accent})` : 'var(--cth-brand-gradient)',
            color: accent ? 'var(--cth-on-accent)' : 'var(--cth-brand-ink)',
            fontFamily: 'var(--cth-font-display)',
            fontSize: 'var(--cth-text-display-md)',
            lineHeight: 'var(--cth-lh-display-md)',
            borderRadius: `${radius - 1}px ${radius - 1}px 0 0`,
            textTransform: 'uppercase'
          }}
        >
          {title}
        </div>
      )}
      {children}
    </div>
  );
}
