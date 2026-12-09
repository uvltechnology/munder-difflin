// The Office cast — roster metadata + sprite frames.
//
// The Logica roster uses identity-matched four-view isometric images.
// Other in-scene walking sprites are custom-drawn from recipes in portraitArt.ts:
// the scene sprite reuses the portrait's exact head/face/clothing and adds legs,
// so an agent on the office floor looks identical to its card. The LimeZu base
// sheets are no longer used for the cast. See assets/ATTRIBUTION.md.
//
// A `custom:<id>` or `preset:<n>` character goes through the same path: the
// painter resolves the name to a recipe, so the floor never has to know which
// kind of character it is drawing.

import { Texture } from 'pixi.js';
import { getIsometricArt } from './isometricArt';
import { createIsometricFrames } from './isometricFrames';
import { recipeKey } from '@shared/avatars';
import { paintPortrait, resolveRecipe, sceneFrameBufs, costumeOf, SCENE_W, SCENE_H } from './portraitArt';

import {
  OFFICE_CAST,
  CAST_BY_NAME,
  DEFAULT_CHARACTER,
  castMemberFor,
  hexToNumber,
  type OfficeCharacterName,
  type CastMember
} from './castRoster';

// Re-exported so scene code keeps a single import site for roster + frames.
export { OFFICE_CAST, CAST_BY_NAME, DEFAULT_CHARACTER, castMemberFor, hexToNumber };
export type { OfficeCharacterName, CastMember };

// ─── scene frames ────────────────────────────────────────────────────────────
// Keyed by name AND recipe content: editing a custom avatar changes its key,
// so the next getCastFrames for that name builds fresh textures instead of
// serving the ones drawn before the edit.
const frameCache = new Map<string, Texture[][]>();

function bufToTexture(buf: Uint8ClampedArray): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = SCENE_W; canvas.height = SCENE_H;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(SCENE_W, SCENE_H);
  img.data.set(buf);
  ctx.putImageData(img, 0, 0);
  const tex = Texture.from(canvas);
  tex.source.scaleMode = 'nearest';
  return tex;
}

/**
 * Frame grid CharacterSprite expects: 3 rows (down, up, right) × 7 frames
 * [walk1, walk2, walk3, type1, type2, read1, read2]. We provide a front view
 * (down — and reused for the side row, so left/right walkers still show a face)
 * and a back view (up — agents seated facing their desk show their back). The
 * three walk frames are stand / step-left / step-right.
 */
export async function getCastFrames(name: OfficeCharacterName): Promise<Texture[][]> {
  const artwork = getIsometricArt(name);
  if (artwork) {
    const key = `${name}|${artwork.url}`;
    const cached = frameCache.get(key);
    if (cached) return cached;
    try {
      // Match the floor's image-element loader. Pixi's Assets loader probes a
      // blob worker, which this renderer's existing CSP deliberately disallows.
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`Failed to load the isometric sheet for ${name}`));
        img.src = artwork.url;
      });
      const atlas = Texture.from(image);
      // Detailed source art is reduced to the existing logical character size.
      atlas.source.scaleMode = 'linear';
      const frames = createIsometricFrames(atlas.source, artwork.sheet);
      frameCache.set(key, frames);
      return frames;
    } catch (error) {
      console.warn(`Isometric art unavailable for ${name}; using the existing avatar.`, error);
    }
  }
  // The costume is part of the key: turning the season off or on hands out
  // fresh textures instead of the ones drawn for the other look.
  const recipe = resolveRecipe(name);
  const key = `${name}|${recipeKey(recipe)}|${costumeOf(recipe) ?? ''}`;
  const cached = frameCache.get(key);
  if (cached) return cached;
  const { front, back } = sceneFrameBufs(name);
  const toRow = (bufs: Uint8ClampedArray[]): Texture[] => {
    const [stand, stepL, stepR] = bufs.map(bufToTexture);
    return [stand, stepL, stepR, stand, stand, stand, stand];
  };
  const frontRow = toRow(front);
  const frames: Texture[][] = [frontRow, toRow(back), frontRow]; // down, up, right
  frameCache.set(key, frames);
  return frames;
}

/**
 * Paint a character's static portrait for cards / the picker (delegates to the
 * custom procedural composer in portraitArt.ts).
 */
export async function paintCastPortrait(
  ctx: CanvasRenderingContext2D,
  name: OfficeCharacterName,
  scale = 2,
): Promise<void> {
  paintPortrait(ctx, name, scale);
}
