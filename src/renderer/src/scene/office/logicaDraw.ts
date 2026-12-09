import type { Graphics } from 'pixi.js';

// Drawing helpers for the Logica office. Everything is painted in floor space
// (1 map px = 1 screen px): a point at height z simply sits z px higher on the
// screen. Tall things also lean a touch away from the middle of the building, the
// way a camera hanging above the office sees them: their tops spread away from the
// middle of the building, so the inner faces of the walls show.

export type Shade = readonly [top: number, side: number, front: number];
export type V3 = readonly [x: number, y: number, z: number];

const LEAN = 0.0007;
let centerX = 512;

export function setLeanCenter(x: number): void { centerX = x; }

/** Screen position of floor point (x, y) lifted `z` px; `k` scales the outward lean (walls 1, small props less). */
export function lift(x: number, y: number, z: number, k = 1): [number, number] {
  return [x - (centerX - x) * LEAN * k * z, y - z];
}

const mul = (c: number, k: number) => {
  const ch = (s: number) => Math.min(255, Math.max(0, Math.round(((c >> s) & 255) * k)));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

/** Three faces of a box from one base colour: lit top, shaded side, mid front. */
export const tone = (c: number): Shade => [mul(c, 1.14), mul(c, 0.66), c];
export const lighten = (c: number, k = 1.2) => mul(c, k);
export const darken = (c: number, k = 0.75) => mul(c, k);

export const PAL = {
  wall: 0x7d58a3, wallTop: 0xc4aadf, outerTop: 0xd6c2ea,
  glass: 0xbdeee8, glassEdge: 0x62b3b3,
  wood: 0xd9a566, woodDark: 0x9a6a3e,
  purple: 0x8d63b8, navy: 0x4a3f6b, teal: 0x4e9e9b, tealLight: 0x7fc9c3,
  ivory: 0xf6ecdc, leaf: 0x3f9a58, leafDark: 0x2c7345, leafLight: 0x62b86a,
  pot: 0xf1e8dc, potPurple: 0x7e57a6, ink: 0x2a2140, screen: 0x8a72d8, sky: 0x9fd9ee,
  sofa: 0x3b5fa8, felt: 0x2f8a5a, black: 0x1d1830,
} as const;

export class Pen {
  /** How strongly this layer's heights lean toward the building's centre. */
  constructor(readonly g: Graphics, readonly k = 1) {}

  /** A filled polygon through floor points lifted to their own heights. */
  poly(color: number, pts: readonly V3[], alpha = 1): this {
    const flat: number[] = [];
    for (const [x, y, z] of pts) { const p = lift(x, y, z, this.k); flat.push(p[0], p[1]); }
    this.g.poly(flat).fill({ color, alpha });
    return this;
  }

  /** An axis-aligned box standing on the floor (or on something at height `z0`). */
  box(x: number, y: number, w: number, d: number, z0: number, h: number, c: Shade | number, alpha = 1): this {
    const s = typeof c === 'number' ? tone(c) : c;
    const z1 = z0 + h;
    const sideX = x + w / 2 < centerX ? x + w : x;
    this.poly(s[1], [[sideX, y, z0], [sideX, y + d, z0], [sideX, y + d, z1], [sideX, y, z1]], alpha);
    this.poly(s[2], [[x, y + d, z0], [x + w, y + d, z0], [x + w, y + d, z1], [x, y + d, z1]], alpha);
    this.poly(s[0], [[x, y, z1], [x + w, y, z1], [x + w, y + d, z1], [x, y + d, z1]], alpha);
    return this;
  }

  /** Flat rectangle on the floor. */
  floor(x: number, y: number, w: number, d: number, color: number, alpha = 1): this {
    this.g.rect(x, y, w, d).fill({ color, alpha });
    return this;
  }

  /** Flat panel on a wall plane facing south: x..x+w, from height z to z+h above floor line y. */
  panel(x: number, y: number, w: number, z: number, h: number, color: number, alpha = 1): this {
    return this.poly(color, [[x, y, z], [x + w, y, z], [x + w, y, z + h], [x, y, z + h]], alpha);
  }

  /** Round blob standing at floor point (x, y), centre lifted `z`. */
  disc(x: number, y: number, z: number, r: number, color: number, alpha = 1): this {
    const [sx, sy] = lift(x, y, z, this.k);
    this.g.circle(sx, sy, r).fill({ color, alpha });
    return this;
  }

  oval(x: number, y: number, z: number, rx: number, ry: number, color: number, alpha = 1): this {
    const [sx, sy] = lift(x, y, z, this.k);
    this.g.ellipse(sx, sy, rx, ry).fill({ color, alpha });
    return this;
  }

  line(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number, width = 1, alpha = 1): this {
    const a = lift(x0, y0, z0, this.k), b = lift(x1, y1, z1, this.k);
    this.g.moveTo(a[0], a[1]).lineTo(b[0], b[1]).stroke({ color, width, alpha });
    return this;
  }
}
