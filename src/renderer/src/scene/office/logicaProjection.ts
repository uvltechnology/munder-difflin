import { Matrix } from 'pixi.js';

// A shallow cutaway view keeps the wide office readable inside the panel.
const axisX = { x: 0.98, y: 0.12 };
const axisY = { x: -0.45, y: 0.72 };
const margin = 34;

const floorAxes = () => new Matrix(axisX.x, axisX.y, axisY.x, axisY.y, 0, 0);

export function logicaProjection(height: number): Matrix {
  const matrix = floorAxes();
  matrix.tx = -height * axisY.x + margin;
  matrix.ty = margin;
  return matrix;
}

export function logicaViewSize(width: number, height: number) {
  return {
    w: width * axisX.x - height * axisY.x + 2 * margin,
    h: width * axisX.y + height * axisY.y + 2 * margin,
  };
}

export function logicaRise(height: number) {
  return floorAxes().invert().apply({ x: 0, y: -height });
}

export function uprightLogicaSprite(scale = 1): Matrix {
  const counter = floorAxes().invert();
  counter.a *= scale;
  counter.b *= scale;
  counter.c *= scale;
  counter.d *= scale;
  return counter;
}
