import { PAL, tone, lighten, darken, lift, type Pen } from './logicaDraw';

// Furniture, plants and wall art for the Logica office. Each drawer paints one
// map object (its footprint x, y, w, d in px) through a Pen. A drawer may ask the
// context for extra pen layers at other depths — a desk chair has to sit BEHIND
// the person in it while the desk stands in front.

export interface Obj {
  name: string;
  x: number; y: number; w: number; d: number;
  p: Record<string, string | number | boolean>;
}
export interface Ctx {
  /** A pen on a layer that sorts like something whose south edge is at `z` (default: the object's own). */
  pen(z?: number): Pen;
}
export type Drawer = (ctx: Ctx, o: Obj) => void;

const woodTone = tone(PAL.wood);
const darkWood = tone(PAL.woodDark);

// ── plants ──────────────────────────────────────────────────────────────────
function bush(pen: Pen, cx: number, by: number, s = 1) {
  pen.disc(cx - 5 * s, by, 12 * s, 6.5 * s, PAL.leafDark);
  pen.disc(cx + 5 * s, by, 12 * s, 6.5 * s, PAL.leafDark);
  pen.disc(cx, by, 17 * s, 7.5 * s, PAL.leaf);
  pen.disc(cx - 3 * s, by, 21 * s, 5 * s, PAL.leafLight);
  pen.disc(cx + 4 * s, by, 19 * s, 3.5 * s, PAL.leafLight);
}

function palm(pen: Pen, cx: number, by: number, z = 9, s = 1) {
  const [bx, bY] = lift(cx, by, z);
  const g = pen.g;
  const fans = [-168, -140, -115, -90, -65, -40, -12];
  fans.forEach((deg, i) => {
    const a = (deg * Math.PI) / 180;
    const len = (15 - Math.abs(Math.abs(deg + 90) - 40) * 0.05 + (i % 2 ? 0 : 3)) * s;
    const dx = Math.cos(a), dy = Math.sin(a);
    const tx = bx + dx * len, ty = bY + dy * len * 1.05;
    const mx = bx + dx * len * 0.5, my = bY + dy * len * 0.5;
    const px = -dy * 3.4, py = dx * 3.4;
    g.poly([bx, bY, mx + px, my + py, tx, ty, mx - px, my - py]).fill(i % 2 ? PAL.leaf : PAL.leafLight);
    g.moveTo(bx, bY).lineTo(tx, ty).stroke({ color: PAL.leafDark, width: 0.8, alpha: 0.8 });
  });
  pen.disc(cx, by, z + 1, 3 * s, PAL.leafDark);
}

const plant: Drawer = (ctx, o) => {
  const pen = ctx.pen();
  const cx = o.x + o.w / 2, by = o.y + o.d - 3;
  if (o.name === 'tall') {                         // tall palm in a white square pot (CEO office)
    pen.box(cx - 7, by - 11, 14, 11, 0, 13, PAL.pot);
    pen.box(cx - 8, by - 12, 16, 13, 12, 2, lighten(PAL.pot, 1.04));
    for (const [dx, top] of [[-3, 34], [0, 42], [3, 36]] as const) pen.line(cx, by - 6, 14, cx + dx, by - 6, top, 0x8fae4a, 2);
    palm(pen, cx, by - 6, 30, 0.95);
    palm(pen, cx, by - 6, 41, 1.1);
    return;
  }
  const potColor = ((o.x + o.y) / 16) % 3 === 0 ? PAL.potPurple : PAL.pot;
  pen.box(cx - 5, by - 8, 10, 8, 0, 8, potColor);
  pen.box(cx - 6, by - 9, 12, 9, 7, 2, lighten(potColor, 1.06));
  if (o.name === 'palm') palm(pen, cx, by - 4);
  else bush(pen, cx, by - 4, 1.05);
};

const planter: Drawer = (ctx, o) => {
  const pen = ctx.pen();
  pen.box(o.x + 1, o.y + 4, o.w - 2, 11, 0, 9, PAL.potPurple);
  pen.box(o.x, o.y + 3, o.w, 12, 8, 2, lighten(PAL.potPurple, 1.12));
  const n = Math.max(1, Math.round(o.w / 22));
  for (let i = 0; i < n; i++) bush(pen, o.x + (o.w * (i + 0.5)) / n, o.y + 9, 1.1);
};

// ── workstations ────────────────────────────────────────────────────────────
// o is the seat tile. 'up:<tone>' = the worker faces the monitor to the north;
// 'down:<tone>' = the boss, desk to the south.
const desk: Drawer = (ctx, o) => {
  const [face, toneName] = o.name.split(':');
  const cx = o.x + 8, y0 = o.y;
  const accent = toneName === 'purple' ? PAL.purple : toneName === 'navy' ? PAL.navy : PAL.teal;
  if (face === 'up') {
    const chair = ctx.pen(y0 + 15);
    chair.box(cx - 2, y0 + 7, 4, 4, 0, 5, 0x34304a);
    chair.box(cx - 7, y0 + 3, 14, 10, 5, 3, accent);
    chair.box(cx - 9, y0 + 11, 18, 3, 7, 16, accent);
    const pen = ctx.pen(y0 - 4);
    pen.box(cx - 17, y0 - 25, 34, 21, 12, 3, woodTone);                   // desk top
    pen.box(cx - 16, y0 - 7, 3, 3, 0, 12, 0x5a4a78);                      // front legs
    pen.box(cx + 13, y0 - 7, 3, 3, 0, 12, 0x5a4a78);
    pen.box(cx - 15, y0 - 24, 30, 2, 3, 9, 0xcfc4dd);                     // modesty panel
    pen.box(cx - 3, y0 - 17, 6, 4, 15, 3, 0x2c2640);                      // monitor foot
    pen.box(cx - 11, y0 - 19, 22, 3, 17, 14, PAL.ink);                    // monitor
    pen.panel(cx - 10, y0 - 16, 20, 18, 12, PAL.screen);
    pen.panel(cx - 10, y0 - 16, 9, 18, 3, lighten(PAL.screen, 1.35), 0.75);
    pen.panel(cx - 4, y0 - 16, 8, 22, 1.2, 0xffffff, 0.55);
    pen.box(cx - 8, y0 - 10, 14, 4, 15, 1, 0xeee8f4);                     // keyboard
    pen.box(cx + 9, y0 - 12, 4, 4, 15, 3, 0xfff6e6);                      // mug
  } else if (o.p.compact === 1) {
    // The office manager's room: a smaller wooden desk (3 tiles wide) with a teal chair behind it.
    const back = ctx.pen(y0 + 4);
    back.box(cx - 3, y0 + 1, 6, 5, 0, 6, 0x34304a);
    back.box(cx - 9, y0 - 3, 18, 5, 5, 18, accent);                        // chair back
    back.box(cx - 7, y0 - 2, 14, 3, 21, 3, lighten(accent, 1.2));
    back.box(cx - 12, y0 + 1, 3, 11, 10, 3, 0x34304a);                     // armrests
    back.box(cx + 9, y0 + 1, 3, 11, 10, 3, 0x34304a);
    const pen = ctx.pen(y0 + 48);
    pen.box(cx - 24, y0 + 26, 48, 20, 0, 13, tone(0x9f6a3a));              // front panel
    for (let px = cx - 20; px < cx + 24; px += 8) pen.panel(px, y0 + 46, 1, 1, 12, 0x000000, 0.16);
    pen.box(cx - 26, y0 + 24, 52, 24, 13, 3, tone(0xd9a066));              // desk top
    pen.box(cx - 16, y0 + 27, 16, 6, 16, 1.5, 0x4a4658);                   // keyboard
    pen.box(cx - 24, y0 + 30, 11, 9, 16, 2.5, 0x4e9e9b);                   // folder + papers
    pen.box(cx - 23, y0 + 31, 9, 7, 18.5, 1.5, 0xf1ece0);
    pen.box(cx + 3, y0 + 31, 5, 5, 16, 6, 0x4e9e9b);                       // pencil cup
    // The monitor stands to the right of the chair, not in front of it, so the person at the desk stays in view.
    pen.box(cx + 15, y0 + 35, 6, 4, 16, 2, 0x2c2640);                      // monitor foot
    pen.box(cx + 10, y0 + 33, 16, 3, 18, 12, 0x35566a);                    // monitor, seen from behind
  } else {
    // The CEO's room: a big wooden desk with the chair behind it (north of it).
    const back = ctx.pen(y0 + 4);
    back.box(cx - 3, y0 + 1, 6, 5, 0, 6, 0x34304a);
    back.box(cx - 11, y0 - 3, 22, 5, 5, 21, 0x25222f);                    // black leather high back
    back.box(cx - 9, y0 - 2, 18, 3, 24, 3, 0x3c3949);
    back.box(cx - 15, y0 + 1, 4, 13, 10, 3, 0x25222f);                    // armrests
    back.box(cx + 11, y0 + 1, 4, 13, 10, 3, 0x25222f);
    const pen = ctx.pen(y0 + 48);
    pen.box(cx - 40, y0 + 26, 80, 20, 0, 13, tone(0xa9652f));             // front panel
    for (let px = cx - 36; px < cx + 40; px += 8) pen.panel(px, y0 + 46, 1, 1, 12, 0x000000, 0.16);
    pen.box(cx - 42, y0 + 24, 84, 24, 13, 3, tone(0xd98f45));             // desk top
    pen.box(cx - 20, y0 + 27, 20, 7, 16, 1.5, 0x4a4658);                  // keyboard
    pen.box(cx - 37, y0 + 30, 17, 11, 16, 3, 0x7d4fc0);                   // books
    pen.box(cx - 36, y0 + 31, 15, 9, 19, 3, 0xe6dcf5);
    pen.box(cx + 8, y0 + 32, 5, 5, 16, 5, 0x7d4fc0);                      // pencil cup (low: nothing pokes up past the CEO's chin)
    // The monitor stands to the right of the chair, not in front of it, so the CEO stays in view.
    pen.box(cx + 24, y0 + 35, 8, 5, 16, 2, 0x2c2640);                     // monitor foot + neck
    pen.box(cx + 26.5, y0 + 36, 3, 3, 18, 3, 0x2c2640);
    pen.box(cx + 15, y0 + 33, 26, 3, 20, 15, 0x7a4fc4);                   // monitor, seen from behind
    pen.panel(cx + 21, y0 + 36, 14, 23, 8, 0x5d3a9e);
  }
};

const chair: Drawer = (ctx, o) => {
  const c = o.name === 'teal' ? PAL.teal : PAL.purple;
  const pen = ctx.pen();
  const face = String(o.p.face ?? 'down');
  pen.box(o.x + 7, o.y + 7, 2, 2, 0, 4, 0x34304a);
  if (face === 'down') pen.box(o.x + 3, o.y + 1, 10, 3, 5, 11, c);
  pen.box(o.x + 3, o.y + 4, 10, 9, 4, 3, c);
  if (face === 'up') pen.box(o.x + 3, o.y + 11, 10, 3, 5, 11, c);
  if (face === 'right') pen.box(o.x + 2, o.y + 3, 3, 10, 5, 11, c);
  if (face === 'left') pen.box(o.x + 11, o.y + 3, 3, 10, 5, 11, c);
};

// ── meeting / sleeping / pantry ─────────────────────────────────────────────
const table: Drawer = (ctx, o) => {
  const pen = ctx.pen();
  pen.box(o.x + 10, o.y + 8, 6, o.d - 16, 0, 12, darkWood);
  pen.box(o.x + o.w - 16, o.y + 8, 6, o.d - 16, 0, 12, darkWood);
  pen.box(o.x + 2, o.y + 4, o.w - 4, o.d - 8, 12, 4, woodTone);
  for (let i = 0; i < 4; i++) {
    pen.box(o.x + 24 + i * 38, o.y + 12, 9, 6, 16, 1, 0xf3ead8);
    pen.box(o.x + 24 + i * 38, o.y + o.d - 18, 9, 6, 16, 1, 0xf3ead8);
  }
  pen.disc(o.x + o.w / 2, o.y + o.d / 2 - 2, 20, 5, PAL.leaf);
  pen.box(o.x + o.w / 2 - 4, o.y + o.d / 2 - 2, 8, 6, 16, 3, PAL.pot);
};

const bed: Drawer = (ctx, o) => {
  const pen = ctx.pen();
  pen.box(o.x + 1, o.y + 3, o.w - 2, o.d - 5, 0, 6, darkWood);
  pen.box(o.x + 1, o.y + 1, o.w - 2, 4, 0, 18, darkWood);
  pen.box(o.x + 3, o.y + 6, o.w - 6, o.d - 11, 6, 4, PAL.ivory);
  pen.box(o.x + 6, o.y + 9, 16, 10, 10, 3, 0xffffff);
  pen.box(o.x + o.w - 22, o.y + 9, 16, 10, 10, 3, 0xffffff);
  // The resting body draws one layer above the mattress. The cover sits above
  // that body, leaving the head visible on the pillow instead of standing up.
  const blanket = ctx.pen(o.y + o.d + 2);
  blanket.box(o.x + 3, o.y + 24, o.w - 6, o.d - 29, 10, 3, PAL.teal);
  blanket.box(o.x + 3, o.y + 24, o.w - 6, 5, 13, 1, PAL.tealLight);
};

const nightstand: Drawer = (ctx, o) => {
  const pen = ctx.pen();
  pen.box(o.x + 3, o.y + 4, 10, 10, 0, 10, woodTone);
  pen.box(o.x + 4, o.y + 14, 8, 1, 3, 3, darkWood);
  pen.box(o.x + 6, o.y + 7, 4, 4, 10, 2, 0x34304a);
  pen.disc(o.x + 8, o.y + 9, 22, 6, 0xffe08a, 0.22);
  pen.poly(0xfff0b0, [[o.x + 4, o.y + 9, 20], [o.x + 12, o.y + 9, 20], [o.x + 10, o.y + 9, 14], [o.x + 6, o.y + 9, 14]]);
};

const counter: Drawer = (ctx, o) => {
  const pen = ctx.pen();
  const x = o.x, y = o.y + 2, w = o.w, d = 24;
  pen.box(x, y, w, d, 0, 12, tone(0xb98957));
  for (let i = 1; i < w / 32; i++) pen.panel(x + i * 32, y + d, 1, 1, 10, darken(0xb98957, 0.7), 0.8);
  pen.box(x - 1, y - 1, w + 2, d + 2, 12, 2, tone(0xe6dccb));
  pen.box(x + 50, y + 8, 14, 12, 14, 9, 0x3a3558);                    // coffee machine
  pen.box(x + 52, y + 19, 10, 1, 14, 4, 0xd85a5a);
  pen.box(x + 104, y + 8, 16, 11, 14, 9, 0xe9e5ef);                  // microwave
  pen.panel(x + 106, y + 19, 9, 17, 6, 0x4b4a63);
  pen.box(x + 134, y + 10, 10, 8, 14, 3, 0xd1a23e);                  // fruit bowl
  pen.disc(x + 139, y + 14, 19, 3, 0xe5533f);
};

const fridge: Drawer = (ctx, o) => {
  const pen = ctx.pen();
  pen.box(o.x + 2, o.y + 3, o.w - 4, o.d - 8, 0, 42, tone(0xd4dbe6));
  pen.panel(o.x + 3, o.y + o.d - 5, o.w - 6, 27, 1, 0x8d97aa);
  pen.panel(o.x + o.w - 8, o.y + o.d - 5, 2, 30, 8, 0x6c768c);
  pen.panel(o.x + o.w - 8, o.y + o.d - 5, 2, 8, 8, 0x6c768c);
  pen.panel(o.x + 6, o.y + o.d - 5, 6, 30, 6, 0xf0a65a);
  pen.panel(o.x + 14, o.y + o.d - 5, 5, 34, 5, 0x7fc9c3);
};

const roundtable: Drawer = (ctx, o) => {
  const pen = ctx.pen();
  const cx = o.x + o.w / 2, cy = o.y + o.d / 2 - 1;
  pen.box(cx - 3, cy - 3, 6, 6, 0, 12, 0x34304a);
  pen.oval(cx, cy, 11, 27, 12, darken(PAL.wood, 0.7));
  pen.oval(cx, cy, 14, 27, 12, PAL.wood);
  pen.oval(cx - 6, cy - 2, 14.5, 10, 4, lighten(PAL.wood, 1.12), 0.8);
  pen.box(cx - 4, cy - 3, 8, 6, 14, 3, PAL.pot);
  pen.disc(cx, cy, 22, 5, PAL.leaf);
  pen.disc(cx - 2, cy, 25, 3, PAL.leafLight);
};

// ── billiards / playstation ─────────────────────────────────────────────────
const pool: Drawer = (ctx, o) => {
  const pen = ctx.pen();
  const x = o.x + 4, y = o.y + 4, w = o.w - 8, d = o.d - 12;
  for (const [lx, ly] of [[x + 3, y + 3], [x + w - 8, y + 3], [x + 3, y + d - 5], [x + w - 8, y + d - 5]]) {
    pen.box(lx, ly, 5, 5, 0, 12, darkWood);
  }
  pen.box(x, y, w, d, 12, 5, tone(0x8b5a34));
  pen.box(x + 4, y + 4, w - 8, d - 8, 17, 0.5, PAL.felt);
  for (const [px, py] of [[x + 6, y + 6], [x + w / 2, y + 5], [x + w - 6, y + 6], [x + 6, y + d - 6], [x + w / 2, y + d - 5], [x + w - 6, y + d - 6]]) {
    pen.disc(px, py, 17.5, 2.6, 0x14101f);
  }
  const balls = [0xe5533f, 0xf0c34e, 0x4e7fd8, 0xffffff, 0x9a5fc8, 0x3fa56a, 0xe58a3f];
  balls.forEach((c, i) => pen.disc(x + w * 0.58 + (i % 3) * 5, y + d * 0.35 + Math.floor(i / 3) * 5, 18.5, 1.9, c));
  pen.disc(x + w * 0.25, y + d * 0.55, 18.5, 1.9, 0xffffff);
  pen.line(x + 10, y + d - 12, 17.5, x + w * 0.2, y + d * 0.58, 18.5, 0xd9b56a, 1.2);
};

const sofa: Drawer = (ctx, o) => {
  const pen = ctx.pen();
  if (o.p.face === 'right') {                      // against the west wall, facing east
    const x = o.x + 1, y = o.y + 3, w = o.w - 2, d = o.d - 5;
    pen.box(x, y, 9, d, 0, 22, tone(PAL.sofa));                          // back
    pen.box(x + 9, y, w - 9, d, 0, 8, tone(PAL.sofa));                   // base
    pen.box(x + 9, y + 3, w - 11, d - 6, 8, 3, tone(lighten(PAL.sofa, 1.25)));
    pen.box(x + 9, y + d / 2 - 8, 7, 16, 11, 9, tone(0x9b72d6));         // purple pillow
    pen.box(x, y, w, 6, 0, 14, tone(darken(PAL.sofa, 0.9)));             // arms
    pen.box(x, y + d - 6, w, 6, 0, 14, tone(darken(PAL.sofa, 0.9)));
    return;
  }
  const x = o.x + 1, y = o.y + 4, w = o.w - 2, d = o.d - 6;
  pen.box(x, y, w, d, 0, 8, tone(PAL.sofa));
  pen.box(x + 5, y + 2, w - 10, d - 7, 8, 3, tone(lighten(PAL.sofa, 1.25)));
  pen.box(x, y + d - 7, w, 7, 0, 20, tone(PAL.sofa));
  pen.box(x, y, 6, d, 0, 14, tone(darken(PAL.sofa, 0.9)));
  pen.box(x + w - 6, y, 6, d, 0, 14, tone(darken(PAL.sofa, 0.9)));
  pen.panel(x + 8, y + d, w - 16, 14, 1.2, lighten(PAL.sofa, 1.45), 0.6);
};

const tvunit: Drawer = (ctx, o) => {
  const pen = ctx.pen();
  pen.box(o.x + 4, o.y + 3, o.w - 8, 9, 0, 9, tone(0x4a3f6b));
  pen.box(o.x + o.w / 2 - 8, o.y + 5, 16, 5, 9, 2, 0x2c2640);
  pen.disc(o.x + o.w / 2 + 4, o.y + 8, 11.5, 1, 0x7fe0a8);
  pen.box(o.x - 3, o.y + 3, 6, 6, 0, 18, 0x2c2640);
  pen.box(o.x + o.w - 3, o.y + 3, 6, 6, 0, 18, 0x2c2640);
};

const shelf: Drawer = (ctx, o) => {
  const pen = ctx.pen();
  const x = o.x + 1, y = o.y + 3, w = o.w - 2, d = 11;
  pen.box(x, y, w, d, 0, 36, woodTone);
  const colors = [0xd85a5a, 0x4e9e9b, 0xf0c34e, 0x8d63b8, 0x4e7fd8, 0xe9e0f2, 0x3fa56a];
  for (let row = 0; row < 3; row++) {
    pen.panel(x + 2, y + d, w - 4, 3 + row * 11, 9, 0x6b4a2c);
    let bx = x + 3;
    for (let i = 0; bx < x + w - 5; i++) {
      const bw = 2 + ((i * 7 + row * 3) % 3);
      pen.panel(bx, y + d, bw, 4 + row * 11, 7 + ((i + row) % 3), colors[(i * 3 + row) % colors.length]);
      bx += bw + 0.6;
    }
  }
};

const bench: Drawer = (ctx, o) => {
  const pen = ctx.pen();
  pen.box(o.x + 3, o.y + 6, 3, 6, 0, 6, darkWood);
  pen.box(o.x + o.w - 6, o.y + 6, 3, 6, 0, 6, darkWood);
  pen.box(o.x + 1, o.y + 4, o.w - 2, 9, 6, 3, woodTone);
  pen.box(o.x + 3, o.y + 5, o.w - 6, 7, 9, 2, PAL.teal);
};

const armchair: Drawer = (ctx, o) => {
  const pen = ctx.pen();
  const x = o.x + 2, y = o.y + 4, w = o.w - 4, d = o.d - 6;
  pen.box(x, y, w, d, 0, 8, tone(PAL.purple));
  pen.box(x + 4, y + 2, w - 8, d - 8, 8, 3, tone(lighten(PAL.purple, 1.2)));
  pen.box(x, y + d - 7, w, 7, 0, 22, tone(PAL.purple));
  pen.box(x, y, 5, d, 0, 14, tone(darken(PAL.purple, 0.9)));
  pen.box(x + w - 5, y, 5, d, 0, 14, tone(darken(PAL.purple, 0.9)));
};

const lamp: Drawer = (ctx, o) => {
  const pen = ctx.pen();
  const cx = o.x + 8, cy = o.y + 10;
  pen.box(cx - 4, cy - 3, 8, 6, 0, 2, 0x34304a);
  pen.box(cx - 0.8, cy - 0.8, 1.6, 1.6, 2, 24, 0x34304a);
  pen.disc(cx, cy, 30, 14, 0xfff4c4, 0.18);
  pen.poly(0xfff0b0, [[cx - 6, cy, 32], [cx + 6, cy, 32], [cx + 4, cy, 24], [cx - 4, cy, 24]]);
};

const reception: Drawer = (ctx, o) => {
  const pen = ctx.pen();
  const x = o.x, y = o.y + 2, w = o.w, d = 26;
  pen.box(x, y, w, d, 0, 17, tone(0xe9dff2));
  pen.panel(x + 6, y + d, w - 12, 3, 11, PAL.teal);
  pen.panel(x + 6, y + d, w - 12, 12, 1.5, PAL.tealLight);
  pen.box(x - 2, y - 2, w + 4, d + 4, 17, 3, tone(PAL.wood));
  for (const mx of [x + 22, x + w - 40]) {
    pen.box(mx + 7, y + 8, 4, 3, 20, 2, 0x2c2640);
    pen.box(mx, y + 6, 18, 3, 22, 12, PAL.ink);
    pen.panel(mx + 1, y + 9, 16, 24, 10, PAL.screen);
  }
  pen.box(x + w / 2 - 4, y + 9, 8, 6, 20, 5, PAL.pot);              // flowers
  for (const [dx, c] of [[-3, 0xc77bd6], [0, 0xf08fb8], [3, 0xb28be6]] as const) pen.disc(x + w / 2 + dx, y + 12, 28 + Math.abs(dx) * 0.3, 3, c);
};

// ── art hung on wall faces ──────────────────────────────────────────────────
// o.x / o.w across, o.y = the wall's south edge, p.z = height above the floor line, o.d = height.
const tv: Drawer = (ctx, o) => {
  const pen = ctx.pen(o.y + 0.5);
  const z = Number(o.p.z), h = o.d, x = o.x, w = o.w, y = o.y;
  pen.panel(x, y, w, z, h, 0x1f1a33);
  pen.panel(x + 1.5, y, w - 3, z + 1.5, h - 3, o.name === 'console' ? 0x5a4bb0 : 0x7c62d0);
  pen.panel(x + 1.5, y, (w - 3) * 0.45, z + 1.5, h - 3, 0xffffff, 0.12);
  const cx = x + w / 2, cz = z + h / 2;
  if (o.name === 'console') {
    pen.panel(cx - 7, y, 14, cz - 2.5, 5, 0xe9e0ff, 0.9);
    pen.disc(cx - 4, y, cz, 1.4, 0x5a4bb0);
    pen.disc(cx + 4, y, cz, 1.4, 0x5a4bb0);
  } else {
    for (const [dx, rx] of [[-4, 2.2], [0, 2.8], [4, 2.2]] as const) pen.oval(cx + dx, y, cz, rx, 4.4, 0xf3ecff, 0.95);
  }
};

const windowArt: Drawer = (ctx, o) => {
  const pen = ctx.pen(o.y + 0.5);
  const z = Number(o.p.z), h = o.d, x = o.x, w = o.w, y = o.y;
  pen.panel(x - 2, y, w + 4, z - 2, h + 4, PAL.wallTop);
  pen.panel(x, y, w, z, h, PAL.sky);
  pen.panel(x, y, w, z + h * 0.55, h * 0.45, 0xd5f1f6);
  pen.panel(x + w * 0.15, y, 4, z + 2, h - 4, 0xffffff, 0.35);
  const n = Math.max(1, Math.round(w / 24));
  for (let i = 1; i < n; i++) pen.panel(x + (w * i) / n - 1, y, 2, z, h, PAL.wallTop);
  pen.panel(x, y, w, z + h / 2 - 1, 2, PAL.wallTop);
  pen.panel(x - 3, y, w + 6, z - 3, 2, 0xcbb4de);
};

const picture: Drawer = (ctx, o) => {
  const pen = ctx.pen(o.y + 0.5);
  const z = Number(o.p.z), h = o.d, x = o.x, w = o.w, y = o.y;
  pen.panel(x, y, w, z, h, o.name === 'moon' ? 0x3a2f5a : PAL.woodDark);
  const inner = o.name === 'moon' ? 0x23305c : 0xf4ecdd;
  pen.panel(x + 1.5, y, w - 3, z + 1.5, h - 3, inner);
  if (o.name === 'moon') {
    const cx = x + w / 2, cz = z + h / 2;
    pen.disc(cx, y, cz, Math.min(w, h) * 0.26, 0xf6d86a);
    pen.disc(cx + 3, y, cz + 1.5, Math.min(w, h) * 0.24, inner);
    pen.disc(cx - w * 0.28, y, cz + h * 0.22, 0.9, 0xffffff);
  } else {
    pen.panel(x + 3, y, (w - 6) * 0.5, z + 3, h - 6, PAL.purple);
    pen.panel(x + 3 + (w - 6) * 0.5, y, (w - 6) * 0.5, z + 3, (h - 6) * 0.55, PAL.teal);
    pen.disc(x + w * 0.72, y, z + h * 0.7, Math.min(w, h) * 0.14, 0xf0c34e);
  }
};

const clock: Drawer = (ctx, o) => {
  const pen = ctx.pen(o.y + 0.5);
  const cx = o.x + o.w / 2, z = Number(o.p.z) + o.d / 2;
  pen.disc(cx, o.y, z, 7.5, 0xe9dff2);
  pen.disc(cx, o.y, z, 6, 0xfffaf0);
  pen.line(cx, o.y, z, cx, o.y, z + 4.5, 0x2a2140, 1);
  pen.line(cx, o.y, z, cx + 3.5, o.y, z - 1, 0x2a2140, 1);
};

const dartboard: Drawer = (ctx, o) => {
  const pen = ctx.pen(o.y + 0.5);
  const cx = o.x + o.w / 2, z = Number(o.p.z) + o.d / 2;
  pen.panel(cx - 11, o.y, 22, z - 11, 22, 0x6b4a2c);
  for (const [r, c] of [[9, 0x1d1830], [7.5, 0xe9e0f2], [5.5, 0xd85a5a], [3.8, 0x3fa56a], [1.8, 0xd85a5a]] as const) pen.disc(cx, o.y, z, r, c);
};

const cues: Drawer = (ctx, o) => {
  const pen = ctx.pen(o.y + 0.5);
  const z = Number(o.p.z), x = o.x;
  pen.panel(x, o.y, o.w, z, o.d, 0x5a3b22);
  for (let i = 0; i < 4; i++) pen.panel(x + 3 + i * 6, o.y, 2, z + 1, o.d - 2, [0xd9b56a, 0xc7955a, 0xe5c98a, 0xb98957][i]);
};

const neon: Drawer = (ctx, o) => {
  const pen = ctx.pen(o.y + 0.5);
  const cx = o.x + o.w / 2, z = Number(o.p.z) + o.d / 2;
  const col = 0xd68cff;
  pen.disc(cx, o.y, z, 13, 0xd68cff, 0.16);
  pen.line(cx - 10, o.y, z - 3, cx - 6, o.y, z + 4, col, 1.6);
  pen.line(cx - 6, o.y, z + 4, cx + 6, o.y, z + 4, col, 1.6);
  pen.line(cx + 6, o.y, z + 4, cx + 10, o.y, z - 3, col, 1.6);
  pen.line(cx + 10, o.y, z - 3, cx + 5, o.y, z - 5, col, 1.6);
  pen.line(cx - 10, o.y, z - 3, cx - 5, o.y, z - 5, col, 1.6);
  pen.line(cx - 5, o.y, z - 5, cx + 5, o.y, z - 5, col, 1.6);
  pen.disc(cx - 5, o.y, z, 0.9, col);
  pen.disc(cx + 5, o.y, z, 0.9, col);
};

export const PROPS: Record<string, Drawer> = {
  plant, planter, desk, chair, table, bed, nightstand, counter, fridge, roundtable,
  pool, sofa, tvunit, shelf, bench, armchair, lamp, reception,
};

export const WALL_ART: Record<string, Drawer> = {
  tv, window: windowArt, picture, clock, dartboard, cues, neon,
};
