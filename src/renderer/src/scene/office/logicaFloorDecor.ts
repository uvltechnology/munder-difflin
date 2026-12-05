import { uprightLogicaSprite } from './logicaProjection';
import { Container, Text } from 'pixi.js';

export function createLogicaFloorDecor(): Container {
  const decor = new Container();
  const labels = [
    ['MEETING ROOM', 10, 3], ['SLEEPING ROOM', 30, 3], ['PANTRY', 50, 3],
    ['BILLIARD', 11, 12], ['PLAYSTATION', 51, 12],
    ['OFFICE MANAGER', 5, 18], ['SALES', 17, 18],
    ['MARKETING', 33, 18], ['PRODUCTION', 50, 18],
    ['RECEPTION', 39, 27], ['LOGICA VIRTUAL OFFICE', 30, 27]
  ] as const;
  for (const [name, x, y] of labels) {
    const label = new Text({
      text: name,
      style: { fontFamily: 'sans-serif', fontSize: 12, fontWeight: 'bold', fill: 0xffffff,
        stroke: { color: 0x172840, width: 4, join: 'round' } },
    });
    label.anchor.set(0.5);
    label.setFromMatrix(uprightLogicaSprite());
    label.position.set(x * 16 + 8, y * 16 + 6);
    decor.addChild(label);
  }
  return decor;
}
