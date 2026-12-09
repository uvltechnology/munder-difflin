import { Rectangle, Texture, type TextureSource } from 'pixi.js';
import type { IsometricFrameLayout } from './isometricRoster';

/** Source pixels remain unchanged. Fit each view inside the existing logical
 *  body canvas so wide hairstyles cannot overflow the desk mask or mattress. */
export function createIsometricFrames(source: TextureSource, sheet: IsometricFrameLayout): Texture[][] {
  const views = sheet.views;
  return [views.southeast, views.northwest, views.northeast, views.southwest].map(view => {
    const scale = Math.min(18 / view.width, 32 / view.height);
    const bodyWidth = view.width * scale;
    const bodyHeight = view.height * scale;
    const texture = new Texture({
      source,
      frame: new Rectangle(view.x, view.y, view.width, view.height),
      orig: new Rectangle(0, 0, 18, 32),
      trim: new Rectangle((18 - bodyWidth) / 2, 32 - bodyHeight, bodyWidth, bodyHeight)
    });
    // These sheets contain standing views, not a new limb-animation cycle.
    return Array<Texture>(7).fill(texture);
  });
}
