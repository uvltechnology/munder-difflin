import { Container, Graphics, Text } from 'pixi.js';
import type { TiledMapRenderer } from './TiledMapRenderer';
import { FLOOR_FONT, labelResolution, loadFloorFont } from './floorText';

const FONT = FLOOR_FONT;

/** The plates, plus `setZoom`: their text is world-space (it scales with the map), so its
 *  texture density follows the camera zoom to stay one texel per device pixel. */
export type FloorDecor = Container & { setZoom(zoom: number): void };

/** Room name plates, read from the map's `label` objects. Drawn above the floor.
 *  styles: `pill` (room names), `logo` (lettering on the facade), `sign` (the CEO's
 *  wall plaque), `plate` (a desk nameplate). */
export function createLogicaFloorDecor(map: TiledMapRenderer): FloorDecor {
  loadFloorFont();
  const decor = new Container() as FloorDecor;
  decor.eventMode = 'none';
  const texts: Text[] = [];
  let density = labelResolution(1);
  decor.setZoom = (zoom) => {
    const next = labelResolution(zoom);
    if (next === density) return;
    density = next;
    for (const t of texts) t.resolution = next;
  };
  for (const o of map.getObjects('props')) {
    if (o.type !== 'label') continue;
    const style = String(o.properties?.find((p) => p.name === 'style')?.value ?? 'pill');
    const text = new Text({
      text: o.name,
      resolution: density,
      style: style === 'logo'
        ? { fontFamily: FONT, fontSize: 8, fontWeight: 'bold', fill: 0xffffff, letterSpacing: 0.8, align: 'center', lineHeight: 10 }
        : style === 'sign'
          ? { fontFamily: FONT, fontSize: 10, fontWeight: 'bold', fill: 0xffffff, letterSpacing: 0.6, align: 'center', lineHeight: 11 }
          : style === 'plate'
            ? { fontFamily: FONT, fontSize: 6, fontWeight: 'bold', fill: 0x3d2466, letterSpacing: 0.5 }
            : { fontFamily: FONT, fontSize: 9, fontWeight: '700', fill: 0xffffff, letterSpacing: 0.5 },
    });
    text.anchor.set(0.5);
    text.position.set(o.x, o.y);
    texts.push(text);
    const g = new Graphics();
    if (style === 'pill') {
      const w = text.width + 14, h = 14;
      g.roundRect(o.x - w / 2, o.y - h / 2, w, h, 4).fill({ color: 0x2b2147, alpha: 0.94 })
        .stroke({ color: 0x9b82c4, width: 1, alpha: 0.9 });
    } else if (style === 'sign') {
      const w = text.width + 18, h = text.height + 10;
      g.roundRect(o.x - w / 2, o.y - h / 2, w, h, 3).fill(0x4a2a7a).stroke({ color: 0xa88be6, width: 1.5 });
      g.roundRect(o.x - w / 2 + 3, o.y - h / 2 + 3, w - 6, h - 6, 2).stroke({ color: 0x6c48a8, width: 1 });
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) g.circle(o.x + sx * (w / 2 - 3.5), o.y + sy * (h / 2 - 3.5), 1).fill(0xd9c9f5);
    } else if (style === 'plate') {
      const w = text.width + 8, h = 9;
      g.roundRect(o.x - w / 2, o.y - h / 2, w, h, 1.5).fill(0xf1e9fa).stroke({ color: 0x6c4a9b, width: 0.8 });
    }
    decor.addChild(g, text);
  }
  return decor;
}
