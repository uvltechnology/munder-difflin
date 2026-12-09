// Shared by the lightweight portrait and the lazy-loaded Pixi floor renderer.
export const CEO_ISOMETRIC_CHARACTER = 'custom:logica-setsuna';

// Crops from the approved, unchanged transparent concept sheet. Screen-cardinal
// movement chooses diagonal views around the same fixed isometric camera.
export const CEO_ISOMETRIC_SHEET = {
  width: 1199,
  height: 1312,
  views: {
    southeast: { x: 252, y: 16, width: 199, height: 566 },
    southwest: { x: 748, y: 17, width: 198, height: 565 },
    northeast: { x: 252, y: 671, width: 196, height: 562 },
    northwest: { x: 750, y: 671, width: 196, height: 563 }
  }
} as const;
