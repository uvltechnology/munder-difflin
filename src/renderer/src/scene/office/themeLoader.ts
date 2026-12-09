// Office loader: resolves the office's ThemeConfig into a ready-to-render map.
// It parses the Tiled JSON and patches the appended tileset atlases with their
// inline metadata.

import type { TiledMap } from './TiledMapRenderer';
import type { ThemeConfig } from './themeRegistry';
import { BOARD_GAME_TABLE } from './officeActivities';

/** Parse a theme's raw Tiled JSON and patch its tileset array.
 *  `embedded` atlases keep the map's own inline metadata; the rest are replaced
 *  by the theme's inline metadata (firstgid + image dimensions). The result's
 *  tileset order matches the texture-load order (texture[i] ↔ tilesets[i]). */
export function resolveThemeMap(theme: ThemeConfig): TiledMap {
  const m = JSON.parse(theme.mapRaw) as TiledMap;
  if (theme.roomSpots?.some(s => s.kind === 'boardgames')) {
    const collision = m.layers.find(l => l.name === 'collision')?.data;
    if (collision) {
      const table = BOARD_GAME_TABLE;
      for (let y = table.y; y < table.y + table.height; y++)
        for (let x = table.x; x < table.x + table.width; x++) collision[y * m.width + x] = 1;
    }
  }
  return {
    ...m,
    tilesets: theme.tilesets.map((t, i) => {
      if (t.embedded) return m.tilesets[i];
      // Strip the renderer-only fields (url/embedded); the rest is Tiled metadata.
      const { url: _url, embedded: _embedded, ...meta } = t;
      return meta as TiledMap['tilesets'][number];
    }),
  };
}

/** The ordered tileset image URLs to load as textures, matching the map's
 *  tileset order (so texture[i] lines up with tilesets[i]). */
export function themeTilesetUrls(theme: ThemeConfig): string[] {
  return theme.tilesets.map((t) => t.url);
}
