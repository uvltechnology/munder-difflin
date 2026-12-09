import { Container, Graphics } from 'pixi.js';
import { Pen, PAL, tone, lighten, darken, setLeanCenter, type Shade } from './logicaDraw';
import { PROPS, WALL_ART, type Ctx, type Obj } from './logicaProps';
import type { TiledMapRenderer, TiledObject } from './TiledMapRenderer';

// The Logica office, drawn in code from the map's `props` layer (written by
// tools/mapgen/build_map.py). Floors and rugs go on one base layer under the
// characters; walls and furniture are separate pieces that sort by the y of their
// south edge, so an avatar walks in front of a desk or behind a partition.

export interface LogicaScene {
  /** Floors, rugs and grid — sits under the characters. */
  floor: Container;
  /** Walls, furniture and wall art — add to the character layer; each has its own zIndex. */
  pieces: Graphics[];
}

const TILE = 16;
const glassShade: Shade = [0xe2faf6, 0x7cc6c6, 0xb9eee6];

function toObj(o: TiledObject): Obj {
  const p: Obj['p'] = {};
  for (const q of o.properties ?? []) p[q.name] = q.value;
  return { name: o.name, x: o.x, y: o.y, w: o.width ?? 0, d: o.height ?? 0, p };
}

// ── floors ──────────────────────────────────────────────────────────────────
function paintFloor(g: Graphics, o: Obj, kind: string) {
  const color = Number(o.p.color);
  g.rect(o.x, o.y, o.w, o.d).fill(color);
  if (kind === 'wood') {
    for (let y = o.y + 8; y < o.y + o.d; y += 8) g.moveTo(o.x, y).lineTo(o.x + o.w, y);
    g.stroke({ width: 0.7, color: darken(color, 0.7), alpha: 0.22 });
    for (let y = o.y, r = 0; y < o.y + o.d; y += 8, r++) {
      for (let x = o.x + ((r * 37) % 48); x < o.x + o.w; x += 48) g.moveTo(x, y).lineTo(x, y + 8);
    }
    g.stroke({ width: 0.7, color: darken(color, 0.7), alpha: 0.16 });
  } else if (kind === 'tile') {
    for (let y = o.y, r = 0; y < o.y + o.d; y += TILE, r++) {
      for (let x = o.x + (r % 2) * TILE; x < o.x + o.w; x += TILE * 2) g.rect(x, y, TILE, TILE).fill({ color: lighten(color, 1.05), alpha: 0.9 });
    }
  }
}

function paintRug(g: Graphics, o: Obj) {
  const color = Number(o.p.color), edge = Number(o.p.edge ?? lighten(color, 1.3));
  g.roundRect(o.x + 3, o.y + 3, o.w - 6, o.d - 6, 3).fill(edge);
  g.roundRect(o.x + 7, o.y + 7, o.w - 14, o.d - 14, 2).fill(color);
  g.roundRect(o.x + 11, o.y + 11, o.w - 22, o.d - 22, 1).stroke({ width: 1, color: edge, alpha: 0.55 });
}

// ── walls ───────────────────────────────────────────────────────────────────
function solidWall(pen: Pen, x: number, y: number, w: number, d: number, h: number, outer: boolean, color: number = PAL.wall) {
  pen.box(x, y, w, d, 0, h, tone(color));
  pen.panel(x, y + d, w, 0, 4, darken(color, 0.78));                          // skirting
  if (w > d) for (let px = x + 32; px < x + w - 2; px += 32) pen.panel(px, y + d, 1, 4, h - 4, 0x000000, 0.07);
  pen.box(x - 1, y - 1, w + 2, d + 2, h, 2, tone(outer ? PAL.outerTop : PAL.wallTop));
}

function glassWall(pen: Pen, x: number, y: number, w: number, d: number, h: number) {
  pen.box(x, y, w, d, 0, 3, tone(PAL.wall));
  pen.box(x, y, w, d, 3, h - 3, glassShade, 0.4);
  if (w > d) {
    for (let px = x; px <= x + w - 1; px += 32) pen.box(px, y, 2, d, 3, h - 3, tone(PAL.wallTop));
    for (let px = x + 6; px < x + w - 8; px += 32) pen.panel(px, y + d, 5, 5, h - 9, 0xffffff, 0.28);
  } else {
    pen.box(x, y, w, d, 3, 0.1, tone(PAL.wallTop));
  }
  pen.box(x, y + d / 2 - 1.5, w, 3, h, 1.5, tone(PAL.wallTop));
}

function windowWall(pen: Pen, x: number, y: number, w: number, d: number, h: number) {
  pen.box(x, y, w, d, 0, h, tone(PAL.wall));
  pen.box(x - 1, y - 1, w + 2, d + 2, h, 2, tone(PAL.wallTop));
  const south = y + d;
  for (let px = x; px < x + w; px += TILE) {
    pen.panel(px + 1, south, TILE - 2, 4, h - 8, 0xfbe7a6);                   // lit room
    pen.panel(px + 1, south, TILE - 2, 4 + (h - 8) * 0.5, (h - 8) * 0.5, 0x9fd6ea);   // sky
    const i = Math.floor(px / TILE);
    if (i % 3 !== 1) pen.disc(px + 8, south, 9, 4, PAL.leafDark);
    if (i % 3 === 0) pen.panel(px + 3, south, 10, 4, 4, PAL.teal);
    pen.panel(px, south, 1.5, 3, h - 6, PAL.wallTop);
  }
}

function logoWall(pen: Pen, x: number, y: number, w: number, d: number, h: number) {
  solidWall(pen, x, y, w, d, h, false);
  pen.panel(x + 4, y + d, w - 8, 5, h - 10, 0x5b3d85);
  pen.panel(x + 6, y + d, w - 12, 7, h - 14, 0x6c4a9b);
}

// ── scene assembly ──────────────────────────────────────────────────────────
export function createIsometricFurniture(map: TiledMapRenderer): LogicaScene {
  const t = map.tileSize;
  const mapW = map.width * t, mapH = map.height * t;
  setLeanCenter(mapW / 2);

  const objects = map.getObjects('props');
  const floor = new Container();
  const base = new Graphics();
  floor.addChild(base);
  base.rect(0, 0, mapW, mapH).fill(0xd9ced8);
  const rugs: Obj[] = [];
  for (const raw of objects) {
    if (raw.type !== 'floor') continue;
    const o = toObj(raw);
    if (o.name === 'rug') rugs.push(o);
    else if (o.name !== 'base') paintFloor(base, o, o.name);
  }
  for (let y = t; y < mapH; y += t) base.moveTo(0, y).lineTo(mapW, y);
  for (let x = t; x < mapW; x += t) base.moveTo(x, 0).lineTo(x, mapH);
  base.stroke({ width: 0.6, color: 0x8f7f94, alpha: 0.2 });
  for (const rug of rugs) paintRug(base, rug);

  const pieces: Graphics[] = [];
  const makePen = (z: number, k = 0.3): Pen => {
    const g = new Graphics();
    g.eventMode = 'none';
    g.zIndex = z;
    pieces.push(g);
    return new Pen(g, k);
  };

  for (const raw of objects) {
    const o = toObj(raw);
    if (raw.type === 'wall') {
      const h = Number(o.p.height), outer = o.p.outer === 1;
      const tint = o.p.color === undefined ? PAL.wall : Number(o.p.color);
      const draw = (x: number, y: number, w: number, d: number, z: number) => {
        const pen = makePen(z, 1);
        if (o.name === 'glass') glassWall(pen, x, y, w, d, h);
        else if (o.name === 'window') windowWall(pen, x, y, w, d, h);
        else if (o.name === 'logo') logoWall(pen, x, y, w, d, h);
        else solidWall(pen, x, y, w, d, h, outer, tint);
      };
      if (o.w >= o.d) {
        draw(o.x, o.y, o.w, o.d, o.y + o.d);
      } else {
        for (let y = o.y; y < o.y + o.d - 0.5; y += t) {
          const d = Math.min(t, o.y + o.d - y);
          draw(o.x, y, o.w, d, y + d);
        }
      }
    } else if (raw.type === 'wallart') {
      WALL_ART[String(o.p.art)]?.({ pen: (z) => makePen(z ?? o.y + 0.5) } satisfies Ctx, o);
    } else if (raw.type && PROPS[raw.type]) {
      PROPS[raw.type]({ pen: (z) => makePen(z ?? o.y + o.d) } satisfies Ctx, o);
    }
  }
  return { floor, pieces };
}
