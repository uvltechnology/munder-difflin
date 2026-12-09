// The office floor's layout contract: the constants the scene reads (errand
// spots, coffee economy tiles, prop anchors, seat names, tileset URLs, palette,
// monitor gids), kept as data beside the map so OfficeFloor.tsx stays generic.
// There is one office: the default one.
//
// The engine (TiledMapRenderer / BFS pathfinding / Camera / sprite animation)
// is fully generic and needs no change.

import type { Texture } from 'pixi.js';
import { LOGICA_ROOM_SPOTS, type RoomSpot } from './officeActivities';
import { colors } from '@/design/tokens';
import {
  CAST_BY_NAME,
  getCastFrames,
  DEFAULT_CHARACTER,
  type CastMember,
  type OfficeCharacterName,
} from './cast';

import officeTilesetUrl from '@/assets/tilesets/office-tileset.png?url';
import a5FloorsWallsUrl from '@/assets/tilesets/a5-office-floors-walls.png?url';
import interiorsUrl from '@/assets/tilesets/interiors.png?url';
// .tmj is Tiled JSON; imported as raw text and parsed by the loader.
import officeMapRaw from '@/assets/maps/office.tmj?raw';
import { OFFICE_FLOOR } from './framing';

export interface Tile { x: number; y: number; }
export type Facing = 'up' | 'down' | 'left' | 'right';

/** Kinds of small idle errands around the office (incl. plant watering).
 *  'smoke' is the boss special: cigar at the open window, god only. */
export type ErrandKind =
  | 'water' | 'window' | 'dispenser' | 'fridge' | 'shelf' | 'bin' | 'smoke';

/** One idle-errand anchor: a stand tile + facing, an `fx` tile for the ambient
 *  animation, a duration, and an optional god-only restriction. */
export interface ErrandSpot {
  kind: ErrandKind;
  stand: Tile;
  facing: Facing;
  fx: Tile;
  duration: number;
  godOnly?: boolean;
}

/** One tileset atlas + its placement in the global gid space. `embedded` marks
 *  the atlas whose metadata already lives inline in the map's own `tilesets[0]`
 *  (the loader keeps the map's copy and only patches the appended atlases). */
export interface TilesetEntry {
  url: string;
  embedded?: boolean;
  firstgid?: number;
  image?: string;
  imagewidth?: number;
  imageheight?: number;
  tilewidth?: number;
  tileheight?: number;
  columns?: number;
  tilecount?: number;
}

/** Desk-monitor overlay gids. The map paints an OFF monitor block; DeskScreen
 *  overlays the matching ON tiles while the desk's agent is seated. */
export interface MonitorConfig {
  /** gid of the OFF monitor block's top-left tile, as painted in the map. */
  offTopLeftGid: number;
  /** Matching ON tiles as [gid, dx, dy] relative to the block's top-left. */
  onGids: ReadonlyArray<readonly [number, number, number]>;
}

/** The coffee economy's fixed tiles: sideboard (mug rack) → counter machine →
 *  sink → back to the sideboard. `maxCups` caps the clean-mug stock. */
export interface CoffeeConfig {
  trayTile: Tile;
  trayStand: Tile;
  machineStand: Tile;
  sinkTile: Tile;
  sinkStand: Tile;
  maxCups: number;
  /** Height of the counter top in px: the tray, sink and machine are drawn on it. */
  lift: number;
}

/** Clickable prop anchors (tile coords). calendar → TRIGGERS, boards → TASKS,
 *  clock → CLOSING TIME. */
export interface AnchorConfig {
  calendar: Tile;
  boards: Tile;
  clock: Tile;
  /** The ASK ME board (tasks waiting on the human). */
  ask: Tile;
}

/** Theme palette. `background` is the canvas clear color; `noteColors` are the
 *  kanban note colors keyed by task status. */
export interface PaletteConfig {
  background: number;
  noteColors: Record<string, number>;
}

/** Per-theme cast loader — the indirection point so a future show can swap its
 *  own roster + sprite frames. The office theme points at cast.ts's exports. */
export interface ThemeCast {
  byName: Record<string, CastMember>;
  getFrames: (name: string) => Promise<Texture[][]>;
  defaultCharacter: string;
}

/** Everything the scene reads about the office. */
export interface ThemeConfig {
  /** Raw Tiled JSON text; parsed + tileset-patched by themeLoader. */
  mapRaw: string;
  /** Ordered atlases — order matches both the texture load order and the map's
   *  tileset array (texture[i] ↔ tilesets[i]). */
  tilesets: TilesetEntry[];
  /** Desk-claim order, by spawn-point name (seat 0 = god / desk-ceo). */
  primarySeatNames: string[];
  /** A seat reserved for one character (the Office Manager's own room): nobody
   *  else claims `seatName`, and that character takes it ahead of the pool. */
  reservedSeat?: { seatName: string; character: string };
  /** Paired café table seats, in order. */
  cafeSeatNames: string[];
  /** Café standing spots: [spawn-point name, kind]. */
  cafeStands: ReadonlyArray<readonly [string, 'coffee' | 'vending']>;
  coffee: CoffeeConfig;
  anchors: AnchorConfig;
  errandSpots: ErrandSpot[];
  roomSpots?: readonly RoomSpot[];
  monitor: MonitorConfig;
  palette: PaletteConfig;
  cast: ThemeCast;
  /** The part of the map shown inside the shared edge (FloorEdge.tsx), in map px: the camera fits it and the canvas is its shape. */
  art: Readonly<{ x: number; y: number; w: number; h: number }>;
}

/** The office. */
export const OFFICE_THEME: ThemeConfig = {
  mapRaw: officeMapRaw,
  art: OFFICE_FLOOR,
  tilesets: [
    // office-tileset.png — embedded in the map (firstgid 1); keep the map's copy.
    { url: officeTilesetUrl, embedded: true },
    { url: a5FloorsWallsUrl, firstgid: 513, image: 'a5', imagewidth: 256, imageheight: 512, tilewidth: 16, tileheight: 16, columns: 16, tilecount: 512 },
    { url: interiorsUrl, firstgid: 1025, image: 'interiors', imagewidth: 256, imageheight: 1424, tilewidth: 16, tileheight: 16, columns: 16, tilecount: 1424 },
  ],
  primarySeatNames: ['desk-ceo', 'desk-manager', ...Array.from({ length: 11 }, (_, i) => `pc-${i + 1}`)],
  reservedSeat: { seatName: 'desk-manager', character: 'custom:logica-office-manager' },
  cafeSeatNames: [],
  cafeStands: [],
  coffee: {
    // The pantry counter runs along the north wall (rows 1-2); everyone stands on row 3, facing it.
    trayTile: { x: 48, y: 1 }, trayStand: { x: 48, y: 3 },
    machineStand: { x: 50, y: 3 }, sinkTile: { x: 52, y: 1 },
    sinkStand: { x: 52, y: 3 }, maxCups: 4, lift: 12,
  },
  anchors: {
    // Hung on the CEO office's north wall (row 19), left to right: sign, boards, then the
    // clock stacked over the calendar. ASK ME hangs on the billiards wall.
    calendar: { x: 11, y: 18 }, boards: { x: 5, y: 18 }, clock: { x: 11, y: 17 }, ask: { x: 2, y: 9 },
  },
  errandSpots: [],
  roomSpots: LOGICA_ROOM_SPOTS,
  monitor: {
    offTopLeftGid: -1,
    onGids: [
      [367, 0, 0], [368, 1, 0],
      [383, 0, 1], [384, 1, 1],
    ],
  },
  palette: {
    background: colors.ink[900],
    noteColors: { todo: 0xf2df8a, doing: 0x9ecbf0, blocked: 0xf0a3a3, done: 0xa8e0b0 },
  },
  cast: {
    byName: CAST_BY_NAME as Record<string, CastMember>,
    getFrames: (name: string) => getCastFrames(name as OfficeCharacterName),
    defaultCharacter: DEFAULT_CHARACTER,
  },
};
