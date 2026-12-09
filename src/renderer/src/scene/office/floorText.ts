// Text drawn ON the office floor (thought clouds, name tags, room plates).
//
// Two things made it unreadable on the Logica map: it was authored for a map that
// is shown at 2-3x, so a "12px" bubble was really 6px on screen here (the floor is
// fitted to the pane, ~0.7-1.3x), and the glyphs were rasterised for a different
// density than the one they were drawn at, which is what made them ragged.
//
//  - Bubbles and name tags (screen-space text): the scene counter-scales them by
//    1/zoom so their size on screen is the font size below at ANY zoom, and the
//    texture is rasterised at the renderer's own density, so one texel is one device
//    pixel: sharp.
//  - Room plates (world-space text): they keep scaling with the map, but their
//    texture density follows the zoom (`labelResolution`), again one texel to one
//    device pixel.

/** The UI face (bundled Inter). A stack, so a missed load degrades to the system UI font, not a serif. */
export const FLOOR_FONT = '"Inter", "Segoe UI", system-ui, -apple-system, sans-serif';

/** The renderer's density (OfficeFloor's app.init uses the same expression). */
export const floorTextResolution = (): number => Math.max((typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1, 2);

/** Texture density for world-space text at camera zoom `z`, in quarter steps so the
 *  camera's ease re-rasterises a handful of times, not every frame. */
export const labelResolution = (z: number): number =>
  Math.min(8, Math.max(1, Math.ceil(floorTextResolution() * (z > 0 ? z : 1) * 4) / 4));

let requested = false;
/** Canvas text only sees a web font that is already loaded: ask for the weights the floor uses. */
export function loadFloorFont(): void {
  if (requested || typeof document === 'undefined' || !document.fonts?.load) return;
  requested = true;
  void document.fonts.load('600 12px Inter').catch(() => {});
  void document.fonts.load('700 12px Inter').catch(() => {});
}
