// Design tokens — single source of truth. Mirrors tokens.css for non-styled consumers (Pixi).
// Any change here must also update tokens.css.

export const colors = {
  cream: {
    50: 0xfbf9ff,
    100: 0xf4f0fb,
    200: 0xeae3f6,
    300: 0xd9ceec
  },
  paper: {
    100: 0xffffff,
    200: 0xf6f2fc
  },
  ink: {
    900: 0x1e1433,
    700: 0x44336b,
    500: 0x6f5f94,
    300: 0xb3a6d1,
    100: 0xe4dcf2
  },
  // Logica brand purple + the board's teal
  brand: {
    base: 0x6d3fc4,
    light: 0xa88bea,
    soft: 0xede6fa,
    teal: 0x3f9c98
  },
  // v0.3.4 recalibration: same hues, professional saturation (mirrors tokens.css)
  accent: {
    coral: 0xe06c66,
    coralLight: 0xfaddda,
    mint: 0x4db38a,
    mintLight: 0xd6f0e4,
    sky: 0x45a4b6,
    skyLight: 0xd3ecf1,
    lemon: 0xe2b04a,
    lemonLight: 0xf8eacb,
    lilac: 0xa88bea,
    lilacLight: 0xe7dffa,
    peach: 0xe39a72,
    peachLight: 0xf8e0d2
  },
  status: {
    idle: 0xa59db8,
    thinking: 0x45a4b6,
    working: 0xe2b04a,
    blocked: 0xe06c66,
    success: 0x4db38a,
    ghost: 0xddd6ea
  },
  world: {
    grassLight: 0xd4eab0,
    grassDark: 0xb5d589,
    woodLight: 0xe5c896,
    woodDark: 0xc9a66b,
    path: 0xe8d8b0,
    wall: 0x8b6f47
  }
} as const;

export const space = {
  0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 24, 6: 32, 7: 48, 8: 64
} as const;

export const type = {
  display: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Geeza Pro", "Noto Naskh Arabic", "Segoe UI Historic", sans-serif',
  ui: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Geeza Pro", "Noto Naskh Arabic", "Segoe UI Historic", sans-serif',
  mono: '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, "PingFang SC", "Microsoft YaHei", "Noto Sans Mono CJK SC", "Noto Sans CJK SC", "Geeza Pro", "Noto Naskh Arabic", "Segoe UI Historic", monospace'
} as const;

export const tileSize = 32; // px — the world is built from 32×32 tiles

export type AccentColorName =
  | 'coral' | 'mint' | 'sky' | 'lemon' | 'lilac' | 'peach';

export const accentByName: Record<AccentColorName, number> = {
  coral: colors.accent.coral,
  mint:  colors.accent.mint,
  sky:   colors.accent.sky,
  lemon: colors.accent.lemon,
  lilac: colors.accent.lilac,
  peach: colors.accent.peach
};

export const accentLightByName: Record<AccentColorName, number> = {
  coral: colors.accent.coralLight,
  mint:  colors.accent.mintLight,
  sky:   colors.accent.skyLight,
  lemon: colors.accent.lemonLight,
  lilac: colors.accent.lilacLight,
  peach: colors.accent.peachLight
};

// Convert 0xRRGGBB to "#RRGGBB"
export function hex(c: number): string {
  return '#' + c.toString(16).padStart(6, '0').toUpperCase();
}
