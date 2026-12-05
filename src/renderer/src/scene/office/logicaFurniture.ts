import { logicaRise } from './logicaProjection';
import { Container, Graphics } from 'pixi.js';
import type { TiledMapRenderer } from './TiledMapRenderer';

type Colors = readonly [top: number, right: number, front: number];

const wood: Colors = [0xe9b77e, 0x986641, 0xb27e50];
const glass: Colors = [0xc1f0e6, 0x528c96, 0x79bac0];
const wallTrim: Colors = [0xe0cbea, 0x846593, 0xb299bd];
const wallPurple: Colors = [0xa67bcc, 0x594078, 0x7f5b9c];
const navy: Colors = [0x625581, 0x2a213f, 0x403354];
const teal: Colors = [0x64b0aa, 0x2f686c, 0x3b8487];
const ivory: Colors = [0xfff3df, 0xb3a18e, 0xd5c3ac];
const purple: Colors = [0x9e79bf, 0x513664, 0x734e91];
const screen: Colors = [0x846ac9, 0x211936, 0x554179];

export function createIsometricFurniture(map: TiledMapRenderer): Container {
  const layer = new Container();
  const objects: { depth: number; draw: (graphics: Graphics) => void }[] = [];
  function box(x: number, y: number, w: number, d: number, z: number, h: number, colors: Colors) {
    const right = x + w;
    const front = y + d;
    const low = logicaRise(z);
    const high = logicaRise(z + h);
    objects.push({ depth: right * 0.12 + front * 0.72, draw: (g) => {
      g.poly([right+low.x,y+low.y,right+low.x,front+low.y,right+high.x,front+high.y,right+high.x,y+high.y]).fill(colors[1]);
      g.poly([x+low.x,front+low.y,right+low.x,front+low.y,right+high.x,front+high.y,x+high.x,front+high.y]).fill(colors[2]);
      g.poly([x+high.x,y+high.y,right+high.x,y+high.y,right+high.x,front+high.y,x+high.x,front+high.y]).fill(colors[0]);
    } });
  }
  const t = map.tileSize;
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const tile = map.gidAt('walls', x, y);
      // These two rows are the face/base of a flat Tiled wall, not separate walls.
      if (!tile || tile === 554 || tile === 570) continue;
      const alongX = !!(map.gidAt('walls', x-1, y) || map.gidAt('walls', x+1, y));
      const isFront = y === map.height - 1;
      const isRailing = y === 8 || (x === 9 && y >= 19 && y <= 24);
      const isWindow = isFront && ((x >= 3 && x <= 14) || (x >= 47 && x <= 58));
      const width = alongX ? t : 5;
      const length = alongX ? 5 : t;
      const px = x*t;
      const py = y*t;
      if (isRailing || isWindow) {
        const height = isWindow ? 23 : 12;
        box(px, py, width, length, 0, 3, wallPurple);
        box(px, py, width, length, 3, height-3, glass);
        box(px, py, width, length, height, 2, wallTrim);
        if (alongX) box(px, py, 2, length, 3, height-3, navy);
        else box(px, py, width, 2, 3, height-3, navy);
      } else {
        const height = isFront ? 19 : 30;
        box(px, py, width, length, 0, height, wallPurple);
        box(px, py, width, length, height, 2, wallTrim);
      }
    }
  }
  // Entrance frame flanks the clear three-tile doorway.
  for (const x of [28, 32]) box(x*t, 29*t, 10, 7, 0, 26, wallPurple);
  box(28*t, 29*t, 74, 7, 26, 3, wallTrim);

  function desk(x: number, y: number, color: Colors, facingSouth = false) {
    const deskY = y + (facingSouth ? 12 : -18);
    box(x-15, deskY, 4, 12, 0, 13, color);
    box(x+12, deskY, 4, 12, 0, 13, color);
    box(x-16, deskY-1, 33, 15, 13, 4, wood);
    box(x-5, deskY+4, 11, 3, 17, 9, screen);
    box(x-4, y+4, 10, 8, 0, 5, color);
  }
  for (const [name, seat] of map.getAllSpawnPoints()) {
    if (name !== 'desk-ceo' && !name.startsWith('pc-')) continue;
    const n = Number(name.slice(3));
    desk(seat.x * t + t/2, seat.y * t + t/2, name === 'desk-ceo' ? navy : n <= 7 ? teal : purple, name === 'desk-ceo');
  }
  // Meeting room, sleeping room and pantry.
  box(132, 76, 78, 32, 0, 14, wood);
  for (const x of [139, 163, 188]) {
    box(x, 66, 12, 10, 0, 9, purple);
    box(x, 111, 12, 10, 0, 9, purple);
  }
  for (const x of [432, 512]) {
    box(x, 80, 30, 30, 0, 7, wood);
    box(x+2, 82, 26, 26, 7, 3, ivory);
    box(x+3, 90, 24, 17, 10, 2, teal);
    box(x+5, 83, 20, 6, 10, 2, ivory);
  }
  box(770, 66, 18, 22, 0, 27, ivory);
  box(791, 67, 66, 19, 0, 15, wood);
  box(801, 72, 13, 9, 15, 1, teal);
  box(832, 71, 16, 10, 15, 7, navy);

  // Billiard table and console lounge.
  box(130, 210, 90, 41, 0, 12, wood);
  box(134, 214, 82, 33, 12, 2, [0x3f8663, 0x245133, 0x316747]);
  box(160, 229, 3, 3, 14, 2, ivory);
  box(195, 226, 5, 5, 14, 2, purple);
  box(774, 209, 79, 15, 0, 10, wood);
  box(801, 213, 34, 4, 10, 17, screen);
  box(769, 240, 86, 12, 0, 7, navy);
  box(769, 249, 86, 5, 7, 6, navy);

  // Reception counter alongside the doorway.
  box(562, 444, 57, 15, 0, 17, wood);
  box(578, 449, 12, 3, 17, 9, screen);

  const graphics = new Graphics();
  graphics.rect(0, 0, map.width*t, map.height*t).fill(0xdfd1cb);
  for (const [x,y,w,h,color] of [
    [4,3,13,5,0xdbc9bb], [25,3,12,5,0xcbb7d6], [45,3,13,5,0xe5d4bd],
    [4,12,14,4,0xb3a0c5], [44,12,14,4,0xbeb2d1],
    [2,19,7,7,0xb6b1ce], [10,19,15,7,0xa1c1bd],
    [26,19,16,8,0xc3add3], [43,19,17,8,0xb1c5c9],
  ]) graphics.rect(x*t,y*t,w*t,h*t).fill(color);
  for (let y=1; y<map.height; y++) graphics.moveTo(0,y*t).lineTo(map.width*t,y*t);
  for (let x=1; x<map.width; x++) graphics.moveTo(x*t,0).lineTo(x*t,map.height*t);
  graphics.stroke({ width: 0.6, color: 0x887a8a, alpha: 0.35 });
  for (const object of objects.sort((a, b) => a.depth - b.depth)) object.draw(graphics);
  layer.addChild(graphics);
  return layer;
}
