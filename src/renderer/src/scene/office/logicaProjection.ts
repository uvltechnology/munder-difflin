import { Matrix } from 'pixi.js';

// The office is drawn straight-on, like the approved Logica board: the floor is
// seen from above (one map pixel = one screen pixel, so avatars, bubbles and name
// tags need no correction) and walls / furniture rise up the screen. The pad above
// the map leaves room for the tall north wall.
const margin = 12;
const topPad = 46;

export function logicaProjection(_mapHeight: number): Matrix {
  return new Matrix(1, 0, 0, 1, margin, topPad);
}

export function logicaViewSize(width: number, height: number) {
  return { w: width + 2 * margin, h: height + topPad + margin };
}

/** Sprites need no counter-transform in a straight-on view; kept so callers can scale. */
export function uprightLogicaSprite(scale = 1): Matrix {
  return new Matrix(scale, 0, 0, scale, 0, 0);
}
