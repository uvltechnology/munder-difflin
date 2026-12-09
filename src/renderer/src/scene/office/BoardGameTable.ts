import { Container, Graphics, Text } from 'pixi.js';
import { Pen, PAL } from './logicaDraw';
import { BOARD_GAME_TABLE, type BoardGameSession } from './officeActivities';
import { FLOOR_FONT, labelResolution, loadFloorFont } from './floorText';

/** A shared cosmetic game, drawn only while the director has two arrived players. */
export function createBoardGameTable() {
  const { x: tx, y: ty, width, height } = BOARD_GAME_TABLE;
  const x = tx * 16, y = ty * 16, w = width * 16, h = height * 16;
  const floor = new Graphics();
  floor.eventMode = 'none';
  floor.roundRect(x - 25, y - 12, w + 50, h + 18, 4).fill(0xa993c3);
  floor.roundRect(x - 21, y - 8, w + 42, h + 10, 3).stroke({ color: 0xd9c7ee, width: 2 });
  const table = new Container();
  table.eventMode = 'none';
  table.zIndex = y + h;
  const chairs = new Graphics();
  chairs.eventMode = 'none';
  chairs.zIndex = y + 31;
  const chairPen = new Pen(chairs, 0.3);
  for (const sx of [x - 15, x + w + 1]) {
    chairPen.box(sx + 4, y + 20, 6, 9, 0, 6, PAL.woodDark);
    chairPen.box(sx, y + 17, 14, 14, 6, 4, PAL.purple);
    // Each backrest sits on the outside, facing its player toward the board.
    chairPen.box(sx < x ? sx - 2 : sx + 13, y + 17, 3, 14, 8, 12, PAL.purple);
  }
  const base = new Graphics(), pen = new Pen(base, 0.3);
  for (const lx of [x + 3, x + w - 7]) for (const ly of [y + 4, y + h - 7]) pen.box(lx, ly, 4, 4, 0, 13, PAL.woodDark);
  pen.box(x - 2, y - 2, w + 4, h + 4, 12, 3, PAL.wood);
  const board = new Graphics();
  loadFloorFont();
  let density = labelResolution(1);
  const label = new Text({ text: 'BOARD GAMES', resolution: density, style: { fontFamily: FLOOR_FONT, fontSize: 7, fontWeight: '700', fill: 0xffffff, letterSpacing: 0.5 } });
  label.anchor.set(0.5);
  label.position.set(x + w / 2, y - 27);
  const plaque = new Graphics();
  plaque.roundRect(x + w / 2 - 43, y - 34, 86, 14, 3).fill(0x2b2147).stroke({ color: 0xc4aadf, width: 1 });
  table.addChild(base, board, plaque, label);
  let last = '';
  function update(game?: Readonly<BoardGameSession>) {
    const step = game ? Math.floor(game.elapsed / 3) : -1;
    const key = game ? `${game.game}:${game.players.join(',')}:${step}` : 'waiting';
    if (key === last) return;
    last = key;
    label.text = game ? `${game.game.toUpperCase()} · 2 PLAYERS` : 'BOARD GAMES';
    board.clear();
    const bx = x + 8, by = y - 6, cell = 4;
    board.rect(bx - 2, by - 2, 36, 36).fill(PAL.ink);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) board.rect(bx + c * cell, by + r * cell, cell, cell).fill((r + c) % 2 ? 0x735582 : PAL.ivory);
    for (const side of [0, 1]) {
      const color = side ? 0x30233d : 0xffeac4;
      for (let c = 0; c < 8; c++) {
        if (game?.game === 'checkers' && c % 2 !== side) continue;
        const advanced = game && c === 4 && step >= side;
        const r = side ? (advanced ? 4 : 6) : (advanced ? 3 : 1);
        const px = bx + c * cell + 2, py = by + r * cell + 2;
        board.circle(px, py, 1.5).fill(color);
        if (game?.game !== 'checkers') board.rect(px - 0.5, py - 2, 1, 2).fill(color);
      }
    }
    if (game) board.circle(x + w / 2 + (game.turn ? 21 : -21), y + 18, 2).fill(0xf2d269);
  }
  update();
  /** The plaque is world-space text: keep its texture density matched to the camera zoom (floorText.ts). */
  function setZoom(zoom: number) {
    const next = labelResolution(zoom);
    if (next === density) return;
    density = next;
    label.resolution = next;
  }
  return { floor, chairs, table, update, setZoom };
}
