import type { Texture, TextureSource } from 'pixi.js';
import { CEO_ISOMETRIC_SHEET } from './ceoIsometricLayout';
import { createIsometricFrames } from './isometricFrames';
export { CEO_ISOMETRIC_CHARACTER, CEO_ISOMETRIC_SHEET } from './ceoIsometricLayout';

/** Keep the existing floor/bed/desk geometry while sampling the detailed art.
 *  `frame` is in source pixels; `orig` and `trim` are in logical scene pixels.
 *  The aspect-preserving trim ends at y=32 so all four feet share one anchor. */
export function createCeoIsometricFrames(source: TextureSource): Texture[][] {
  return createIsometricFrames(source, CEO_ISOMETRIC_SHEET);
}
