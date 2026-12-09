#!/usr/bin/env python3
"""Generate the Logica Virtual Office map.

This script is the single source of truth for the office layout. It writes:
  * collision + spawn points (what the agents can walk on and where they sit),
  * a `props` object layer: floors, rugs, walls, wall art, furniture and labels,
    which the scene (src/renderer/src/scene/office/logicaFurniture.ts) draws in code.

Layout (64 x 36 tiles of 16 px), following the approved Logica board:

    row 0        outer north wall
    rows 1-8     MEETING | SLEEPING | PANTRY            (glass fronts on row 8)
    rows 10-16   BILLIARDS + OFFICE MANAGER | central aisle | PLAYSTATION
    rows 19-28   CEO OFFICE | SALES | MARKETING | PRODUCTION
    rows 29-34   RECEPTION + entrance, lounge corners
    row 35       south wall (windows, logo, entrance)

Run:  python tools/mapgen/build_map.py
"""
import copy
import json
import os
from collections import deque

HERE = os.path.dirname(__file__)
ASSETS = os.path.abspath(os.path.join(HERE, '..', '..', 'src', 'renderer', 'src', 'assets'))
SRC = os.path.join(HERE, 'original-office.tmj')      # pristine copy; only its tileset refs are reused
OUT = os.path.join(ASSETS, 'maps', 'office.tmj')

W, H, TS = 64, 36, 16
ENTRANCE = (31, 34)

collision = [0] * (W * H)
wall_tiles = [0] * (W * H)      # marks wall cells for systems that read the map (season decor)
furniture = [0] * (W * H)       # marks furniture cells likewise
props = []


def idx(x, y):
    return y * W + x


def block(c0, r0, c1, r1, layer=None):
    for y in range(r0, r1 + 1):
        for x in range(c0, c1 + 1):
            if 0 <= x < W and 0 <= y < H:
                collision[idx(x, y)] = 1
                if layer is not None:
                    layer[idx(x, y)] = 1


def _props(d):
    out = []
    for k, v in d.items():
        t = 'int' if isinstance(v, int) and not isinstance(v, bool) else 'float' if isinstance(v, float) else 'string'
        out.append({'name': k, 'type': t, 'value': v})
    return out


def add(kind, name, x, y, w, h, **p):
    """Add a prop; geometry in px."""
    props.append({'id': len(props) + 1, 'name': name, 'type': kind, 'x': x, 'y': y,
                  'width': w, 'height': h, 'rotation': 0, 'visible': True,
                  **({'properties': _props(p)} if p else {})})


def runs(lo, hi, gaps):
    """Contiguous [a, b] runs of lo..hi that avoid the tiles in `gaps`."""
    out, start = [], None
    for i in range(lo, hi + 2):
        open_ = i <= hi and i not in gaps
        if open_ and start is None:
            start = i
        if not open_ and start is not None:
            out.append((start, i - 1))
            start = None
    return out


def hwall(row, c0, c1, style='solid', height=30, gaps=(), **p):
    """East-west wall along tile row `row`, thin slab centred in the row."""
    for a, b in runs(c0, c1, set(gaps)):
        add('wall', style, a * TS, row * TS + 5, (b - a + 1) * TS, 6, height=height, **p)
        block(a, row, b, row, wall_tiles)


def vwall(col, r0, r1, style='solid', height=30, gaps=(), **p):
    """North-south wall along tile column `col`."""
    for a, b in runs(r0, r1, set(gaps)):
        add('wall', style, col * TS + 5, a * TS, 6, (b - a + 1) * TS, height=height, **p)
        block(col, a, col, b, wall_tiles)


def trect(c0, r0, c1, r1):
    return c0 * TS, r0 * TS, (c1 - c0 + 1) * TS, (r1 - r0 + 1) * TS


def floor(kind, c0, r0, c1, r1, color, **p):
    add('floor', kind, *trect(c0, r0, c1, r1), color=color, **p)


def prop(kind, name, c0, r0, c1, r1, solid=True, **p):
    add(kind, name, *trect(c0, r0, c1, r1), **p)
    if solid:
        block(c0, r0, c1, r1, furniture)


def deco(kind, name, x, base, w, z, h, **p):
    """Art hung on a wall face: x/w in px, `base` = the wall's south edge in px, z/h = height above it."""
    add('wallart', name, x, base, w, h, art=kind, z=z, **p)


def label(text, cx, cy, style='pill'):
    add('label', text, cx, cy, 0, 0, style=style)


# ── palette (hex ints, shared with the scene via properties) ─────────────────
WOOD, HALL = 0xD7B38C, 0xD9CED8
PURPLE, TEAL, NAVY = 0x8B64B3, 0x4E9E9B, 0x4A3F6B

# ── floors ───────────────────────────────────────────────────────────────────
floor('base', 0, 0, W - 1, H - 1, HALL)
floor('wood', 1, 1, 19, 8, WOOD)                    # meeting
floor('carpet', 25, 1, 40, 8, 0xC8B5DC)             # sleeping
floor('tile', 45, 1, 62, 8, 0xEBE0CB)               # pantry
floor('wood', 1, 11, 14, 17, 0xC9B6D2)              # billiards
floor('tile', 15, 11, 21, 16, 0xCFE3DF)             # office manager
floor('carpet', 43, 11, 62, 17, 0x6B558F)           # playstation
floor('tile', 1, 20, 12, 28, 0xCDBDE6)              # ceo office
floor('rug', 4, 21, 11, 26, 0x6A4A9C, edge=0xA088D2)        # ceo rug
floor('rug', 15, 21, 27, 28, TEAL, edge=0x8FD0C9)           # sales
floor('rug', 30, 20, 44, 28, PURPLE, edge=0xB89BDA)         # marketing
floor('rug', 47, 20, 61, 28, TEAL, edge=0x8FD0C9)           # production
floor('rug', 2, 12, 11, 16, 0x7A52A3, edge=0xA98AD0)        # billiard rug
floor('rug', 16, 12, 20, 15, 0x5A5C8F, edge=0x9AA0D0)       # office manager rug
floor('rug', 29, 5, 36, 7, 0x8E78B5, edge=0xB7A4D6)         # sleeping rug
floor('rug', 48, 3, 58, 7, 0xDCC8A0, edge=0xB89F6E)         # pantry mat
floor('rug', 27, 31, 36, 34, 0x7A52A3, edge=0xB89BDA)       # entrance runner

# ── outer shell ──────────────────────────────────────────────────────────────
add('wall', 'solid', 0, 0, W * TS, 10, height=42, outer=1)
add('wall', 'solid', 0, 0, 8, H * TS, height=34, outer=1)
add('wall', 'solid', W * TS - 8, 0, 8, H * TS, height=34, outer=1)
block(0, 0, W - 1, 0, wall_tiles)
block(0, 0, 0, H - 1, wall_tiles)
block(W - 1, 0, W - 1, H - 1, wall_tiles)

# south facade: windows, logo block, a six-tile entrance
FRONT_Y = H * TS - 8
for a, b, style, hgt in [(1, 2, 'solid', 28), (3, 21, 'window', 24), (22, 28, 'logo', 30),
                         (35, 36, 'solid', 28), (37, 60, 'window', 24), (61, 62, 'solid', 28)]:
    add('wall', style, a * TS, FRONT_Y, (b - a + 1) * TS, 8, height=hgt)
add('wall', 'solid', 0, FRONT_Y, TS, 8, height=28)
add('wall', 'solid', (W - 1) * TS, FRONT_Y, TS, 8, height=28)
block(0, H - 1, W - 1, H - 1, wall_tiles)
for x in range(29, 35):                              # the doorway
    collision[idx(x, H - 1)] = 0
    wall_tiles[idx(x, H - 1)] = 0
add('wall', 'solid', 28 * TS + 8, FRONT_Y, 8, 8, height=34)      # door posts
add('wall', 'solid', 35 * TS, FRONT_Y, 8, 8, height=34)

# ── top row: meeting | sleeping | pantry ─────────────────────────────────────
for c0, c1 in [(1, 19), (25, 40), (45, 62)]:
    hwall(8, c0, c1, 'glass', 13)                    # glass front
for col in (20, 24, 41, 44):
    vwall(col, 1, 8, 'solid', 30, gaps=(6, 7))       # side walls with a two-tile door
block(1, 9, 20, 9)                                   # row 9 is hidden behind the billiard wall
block(44, 9, 62, 9)

# ── billiards + playstation ──────────────────────────────────────────────────
hwall(10, 1, 22, 'solid', 32)
hwall(10, 42, 62, 'solid', 32)
vwall(22, 11, 16, 'glass', 14)
# office manager: shares the billiard back wall; glass divider on the west, glass front with a door on the east
vwall(14, 11, 16, 'glass', 28)
hwall(17, 14, 19, 'glass', 20)
vwall(42, 11, 16, 'glass', 14)

# ── CEO office: solid back wall, teal glass front and side, doorway onto the floor ──
hwall(19, 1, 13, 'solid', 40, color=0x8E63C2)
vwall(13, 20, 28, 'glass', 28, gaps=(26, 27, 28))
hwall(29, 1, 12, 'glass', 24)

# ═════════════════════════ ROOM CONTENTS ═════════════════════════════════════
# -- meeting room
for c0, c1 in [(2, 4), (15, 17)]:
    deco('window', 'sky', c0 * TS, 10, (c1 - c0 + 1) * TS, 7, 30)
deco('tv', 'meeting', 8 * TS + 8, 10, 4 * TS + 8, 8, 17)
deco('picture', 'abstract', 13 * TS + 8, 10, 24, 16, 14)
deco('picture', 'abstract', 6 * TS + 8, 10, 20, 16, 14)
prop('table', 'conference', 6, 3, 16, 5)
for c in range(7, 16, 2):
    prop('chair', 'purple', c, 2, c, 2, solid=False, face='down')
    prop('chair', 'purple', c, 6, c, 6, solid=False, face='up')
prop('chair', 'purple', 5, 4, 5, 4, solid=False, face='right')
prop('chair', 'purple', 17, 4, 17, 4, solid=False, face='left')
for c, r, v in [(2, 2, 'palm'), (18, 2, 'palm'), (2, 7, 'bush'), (18, 7, 'bush')]:
    prop('plant', v, c, r, c, r)
label('MEETING ROOM', 10 * TS + 8, -22)

# -- sleeping room
deco('picture', 'moon', 28 * TS + 4, 10, 3 * TS - 8, 18, 14)
deco('picture', 'moon', 34 * TS + 4, 10, 3 * TS - 8, 18, 14)
deco('window', 'sky', 39 * TS - 8, 10, 24, 7, 30)
deco('window', 'sky', 26 * TS - 4, 10, 24, 7, 30)
prop('bed', 'teal', 28, 1, 30, 4)
prop('bed', 'teal', 34, 1, 36, 4)
for c in (27, 32, 37):
    prop('nightstand', 'lamp', c, 1, c, 1)
prop('plant', 'palm', 26, 7, 26, 7)
prop('plant', 'bush', 39, 7, 39, 7)
label('SLEEPING ROOM', 32 * TS + 8, -22)

# -- pantry
deco('window', 'sky', 47 * TS, 10, 3 * TS, 14, 22)        # over the counter
deco('picture', 'abstract', 57 * TS - 4, 10, 20, 24, 16)
prop('counter', 'pantry', 47, 1, 56, 2)
prop('fridge', 'tall', 58, 1, 59, 2)
prop('roundtable', 'cafe', 50, 5, 53, 6)
for c, r, f in [(49, 5, 'right'), (54, 5, 'left'), (51, 7, 'up')]:
    prop('chair', 'teal', c, r, c, r, solid=False, face=f)
for c, r, v in [(46, 2, 'palm'), (61, 2, 'bush'), (61, 7, 'palm')]:
    prop('plant', v, c, r, c, r)
label('PANTRY', 53 * TS + 8, -22)

# -- plant nooks between the top rooms
for c, r, v in [(21, 3, 'palm'), (23, 3, 'bush'), (21, 5, 'bush'), (42, 3, 'bush'), (43, 1, 'palm'), (42, 5, 'bush')]:
    prop('plant', v, c, r, c, r)

# -- billiards
deco('dartboard', 'darts', 12 * TS, 10 * TS + 11, 18, 12, 18)
deco('cues', 'rack', 5 * TS, 10 * TS + 11, 28, 6, 22)
prop('pool', 'table', 3, 12, 10, 15)
prop('plant', 'palm', 1, 11, 1, 11)
prop('plant', 'bush', 13, 11, 13, 11)
prop('plant', 'bush', 1, 16, 1, 16)
prop('plant', 'palm', 13, 16, 13, 16)
prop('bench', 'wood', 12, 13, 13, 13)
label('BILLIARDS', 9 * TS, 10 * TS + 4)

# -- office manager (Sumeragi's room): compact desk with the chair behind it, a bookshelf,
#    guest chairs, glass front with a door on the east end
MGR = (18, 12)
deco('picture', 'abstract', 17 * TS, 10 * TS + 11, 20, 16, 14)
deco('picture', 'abstract', 19 * TS + 8, 10 * TS + 11, 24, 16, 14)
prop('desk', 'down:teal', *MGR, *MGR, solid=False, compact=1)
block(MGR[0] - 1, MGR[1] + 1, MGR[0] + 1, MGR[1] + 2, furniture)
prop('shelf', 'books', 15, 11, 16, 11)
prop('plant', 'bush', 21, 11, 21, 11)
prop('plant', 'bush', 15, 16, 15, 16)
prop('lamp', 'table', 21, 14, 21, 14)
prop('chair', 'teal', 17, 15, 17, 15, solid=False, face='up')
prop('chair', 'teal', 19, 15, 19, 15, solid=False, face='up')
label('OFFICE MANAGER', 18 * TS + 8, 10 * TS - 3)
label('SUMERAGI', MGR[0] * TS + 8, MGR[1] * TS + 25, style='plate')

# -- playstation
deco('tv', 'console', 49 * TS, 10 * TS + 11, 6 * TS, 4, 15)
deco('neon', 'pad', 58 * TS, 10 * TS + 11, 28, 12, 16)
prop('tvunit', 'console', 49, 11, 54, 11)
prop('shelf', 'books', 44, 11, 46, 11)
prop('sofa', 'blue', 46, 14, 49, 15, face='up')
prop('sofa', 'blue', 54, 14, 57, 15, face='up')
prop('plant', 'palm', 62, 11, 62, 11)
prop('plant', 'bush', 43, 16, 43, 16)
prop('plant', 'palm', 62, 16, 62, 16)
label('PLAYSTATION', 52 * TS + 8, 10 * TS + 4)

# -- central aisle
prop('bench', 'wood', 24, 12, 25, 12)
prop('bench', 'wood', 39, 12, 40, 12)
for c, r, v in [(24, 11, 'bush'), (40, 11, 'bush'), (27, 17, 'bush'), (37, 17, 'bush')]:
    prop('plant', v, c, r, c, r)

# -- CEO office (Setsuna's room): sign, task boards and clock on the back wall, big desk,
#    blue sofa, tall plant. The boards (5,18), calendar and clock (11,17..18) are drawn by the app.
CEO = (7, 22)
deco('clock', 'wall', 11 * TS + 8, 19 * TS + 11, 16, 22, 16)
prop('desk', 'down:navy', *CEO, *CEO, solid=False)
block(CEO[0] - 2, CEO[1] + 1, CEO[0] + 2, CEO[1] + 2, furniture)
prop('sofa', 'blue', 1, 23, 2, 26, face='right')
prop('plant', 'tall', 1, 21, 1, 21)
prop('plant', 'palm', 12, 21, 12, 21)
prop('plant', 'bush', 12, 28, 12, 28)
label('CEO' + chr(10) + 'OFFICE', 3 * TS + 10, 19 * TS - 23, style='sign')
label('SETSUNA', CEO[0] * TS + 8, CEO[1] * TS + 25, style='plate')

# -- departments: (seat tile, tone). Each desk is the same forward-facing workstation.
SALES = [(17, 25), (21, 25), (25, 25)]
MARKETING = [(33, 23), (40, 23), (33, 27), (40, 27)]
PRODUCTION = [(50, 23), (57, 23), (50, 27), (57, 27)]
for seats, tone in [(SALES, 'teal'), (MARKETING, 'purple'), (PRODUCTION, 'teal')]:
    for sx, sy in seats:
        prop('desk', f'up:{tone}', sx, sy, sx, sy, solid=False)
        block(sx - 1, sy - 2, sx + 1, sy - 1, furniture)
for c, r, v in [(15, 21, 'palm'), (27, 21, 'palm'), (15, 28, 'bush'), (27, 28, 'bush'),
                (30, 21, 'palm'), (44, 21, 'palm'), (30, 28, 'bush'), (44, 28, 'bush'),
                (47, 21, 'palm'), (61, 21, 'palm'), (47, 28, 'bush'), (61, 28, 'bush'),
                (28, 22, 'bush'), (45, 22, 'bush')]:
    prop('plant', v, c, r, c, r)
label('SALES', 21 * TS + 8, 20 * TS + 4)
label('MARKETING', 37 * TS, 19 * TS + 12)
label('PRODUCTION', 54 * TS, 19 * TS + 12)

# -- reception + lounge corners
prop('reception', 'desk', 29, 30, 36, 31)
prop('plant', 'palm', 28, 30, 28, 30)
prop('plant', 'palm', 37, 30, 37, 30)
prop('planter', 'row', 12, 32, 16, 32)
prop('planter', 'row', 47, 32, 51, 32)
prop('planter', 'row', 20, 29, 24, 29)
prop('planter', 'row', 40, 29, 44, 29)
prop('armchair', 'purple', 3, 32, 4, 33)
prop('armchair', 'purple', 59, 32, 60, 33)
prop('lamp', 'table', 6, 32, 6, 32)
prop('lamp', 'table', 57, 32, 57, 32)
prop('plant', 'bush', 2, 30, 2, 30)
prop('plant', 'bush', 61, 30, 61, 30)
label('RECEPTION', 33 * TS, 29 * TS + 2)
label('LOGICA' + chr(10) + 'VIRTUAL OFFICE', 25 * TS + 8, H * TS - 15, style='logo')

# ── wall-mounted props the app anchors to (see themeRegistry anchors) ────────
# boards (5,18) / calendar (11,18) / clock (11,17) hang on the CEO office's north wall.

# ── seats & spawn ────────────────────────────────────────────────────────────
SEATS = {'desk-ceo': CEO, 'desk-manager': MGR}
SEATS.update({f'pc-{i}': t for i, t in enumerate(SALES + MARKETING + PRODUCTION, 1)})


def pt(name, tile):
    return {'id': 0, 'name': name, 'type': '', 'x': tile[0] * TS, 'y': tile[1] * TS,
            'width': 0, 'height': 0, 'rotation': 0, 'visible': True, 'point': True}


spawn_objs = [pt(n, t) for n, t in SEATS.items()] + [pt('entrance', ENTRANCE)]
for t in SEATS.values():
    collision[idx(*t)] = 0

# ── sanity: everyone can walk from the entrance to every seat ────────────────
def reachable(start):
    seen, q = {start}, deque([start])
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < W and 0 <= ny < H and (nx, ny) not in seen and not collision[idx(nx, ny)]:
                seen.add((nx, ny))
                q.append((nx, ny))
    return seen


ok = reachable(ENTRANCE)
unreached = [n for n, t in SEATS.items() if t not in ok]
if unreached:
    raise SystemExit(f'unreachable seats: {unreached}')
walkable = sum(1 for y in range(H) for x in range(W) if not collision[idx(x, y)])
print(f'walkable {walkable} tiles, {len(ok)} reachable from the entrance')

# ── write the map ────────────────────────────────────────────────────────────
src = json.load(open(SRC))


def tilelayer(name, data, lid):
    return {'data': data, 'height': H, 'id': lid, 'name': name, 'opacity': 1,
            'type': 'tilelayer', 'visible': True, 'width': W, 'x': 0, 'y': 0}


def objlayer(name, objs, lid):
    return {'draworder': 'topdown', 'id': lid, 'name': name, 'objects': objs,
            'opacity': 1, 'type': 'objectgroup', 'visible': True, 'x': 0, 'y': 0}


out = copy.deepcopy(src)
out['width'], out['height'] = W, H
out['layers'] = [
    tilelayer('floor', [0] * (W * H), 1),            # floors are drawn from `props`
    tilelayer('walls', [611 if v else 0 for v in wall_tiles], 2),
    tilelayer('furniture-below', [289 if v else 0 for v in furniture], 3),
    tilelayer('furniture-above', [0] * (W * H), 4),
    tilelayer('collision', collision, 5),
    objlayer('spawn-points', spawn_objs, 6),
    objlayer('zones', [], 7),
    objlayer('props', props, 8),
]
out['nextlayerid'] = 9
out['nextobjectid'] = len(props) + 1
json.dump(out, open(OUT, 'w'), indent=1)
print('wrote', OUT, f'{W}x{H}, {len(SEATS)} seats, {len(props)} props')
