#!/usr/bin/env python3
"""Generate the Logica office map from reusable furniture tiles."""
import json, os, copy

HERE = os.path.dirname(__file__)
ASSETS = os.path.abspath(os.path.join(HERE, '..', '..', 'src', 'renderer', 'src', 'assets'))
MAPS = os.path.join(ASSETS, 'maps')
SRC = os.path.join(HERE, 'original-office.tmj')   # pristine copy of the original
OUT = os.path.join(MAPS, 'office.tmj')

FLIP_V = 0x40000000
GID_MASK = 0x1FFFFFFF
CHAIR_GIDS = {289, 305}                      # walkable furniture (the seat)

NEW_W, NEW_H = 62, 30
TS = 16

# ── source map ────────────────────────────────────────────────────────────────
src = json.load(open(SRC))
SW, SHH = src['width'], src['height']
SLAYERS = {l['name']: l['data'] for l in src['layers'] if 'data' in l}
FURN = ['furniture-below', 'furniture-above']

def copy_stamp(x0, y0, w, h, seat=None, layers=None):
    """Pull furniture tiles from src rect → portable stamp."""
    tiles = []
    for layer in (layers or FURN):
        d = SLAYERS[layer]
        for dr in range(h):
            for dc in range(w):
                raw = d[(y0 + dr) * SW + (x0 + dc)]
                if raw:
                    tiles.append((layer, dc, dr, raw))
    return {'w': w, 'h': h, 'seat': seat, 'tiles': tiles}

# Stamp library (rects in the ORIGINAL 28x21 map).
# Every agent desk is the same forward-facing workstation (monitor north, the
# agent seated facing it) — laid out on a uniform grid.
PC      = copy_stamp(19, 4, 3, 4, seat=(1, 2))   # workstation, agent faces UP
EXEC    = copy_stamp(3, 5, 3, 4, seat=(1, 0))    # boss desk, faces DOWN (desk to south)
CONF    = copy_stamp(3, 15, 7, 4)                 # long conference table
KITCHEN = copy_stamp(10, 1, 6, 3)                 # fridge / counter / windows
COPIER  = copy_stamp(16, 15, 3, 4)                # photocopier
BOXES   = copy_stamp(19, 17, 2, 3)                # warehouse box stack
COFFEE  = copy_stamp(10, 1, 2, 2, layers=['furniture-above'])  # water/coffee station
PLANT2  = copy_stamp(3, 1, 1, 2)                  # barrel/plant
WINDOW  = copy_stamp(5, 1, 2, 2)                  # window w/ curtains (furniture-above)
COOLER  = copy_stamp(25, 1, 2, 3)                 # water cooler / clock

# ── blank new layers ──────────────────────────────────────────────────────────
def blank():
    return [0] * (NEW_W * NEW_H)

floor   = blank()
walls   = blank()
fb      = blank()   # furniture-below
fa      = blank()
coll    = blank()

def idx(x, y):
    return y * NEW_W + x

def setw(layer, x, y, gid):
    if 0 <= x < NEW_W and 0 <= y < NEW_H:
        layer[idx(x, y)] = gid

# ── floor (green checker, matches original) ───────────────────────────────────
for y in range(3, NEW_H - 1):
    for x in range(1, NEW_W - 1):
        base = 799 if y % 2 == 0 else 783
        setw(floor, x, y, base + (0 if x % 2 == 1 else 1))

# ── outer shell ───────────────────────────────────────────────────────────────
TOP_CAP, TOP_FACE, TOP_BASE = 522, 554, 570
L, R = 530, 533
for x in range(1, NEW_W - 1):
    setw(walls, x, 0, TOP_CAP); setw(walls, x, 1, TOP_FACE); setw(walls, x, 2, TOP_BASE)
setw(walls, 0, 0, 514); setw(walls, NEW_W - 1, 0, 517)
for y in range(1, NEW_H - 1):
    setw(walls, 0, y, L); setw(walls, NEW_W - 1, y, R)
# bottom
for x in range(1, NEW_W - 1):
    setw(walls, x, NEW_H - 1, 579)
setw(walls, 0, NEW_H - 1, 578); setw(walls, NEW_W - 1, NEW_H - 1, 581)

# ── interior wall helpers ─────────────────────────────────────────────────────
def vwall(col, r0, r1, doors=()):           # thin vertical wall
    for r in range(r0, r1 + 1):
        if r in doors:
            continue
        setw(walls, col, r, 611 if r == r0 else 643)

def hwall(row, c0, c1, doors=()):           # 3-row south-facing wall (room above)
    for c in range(c0, c1 + 1):
        if c in doors:
            continue
        setw(walls, c, row, TOP_CAP)
        setw(walls, c, row + 1, TOP_FACE)
        setw(walls, c, row + 2, TOP_BASE)

# ── place a furniture stamp; returns the seat tile (gx,gy) if any ─────────────
PLACED_SEATS = []
def place(stamp, gx, gy):
    for (layer, dc, dr, raw) in stamp['tiles']:
        tgt = fb if layer == 'furniture-below' else fa
        setw(tgt, gx + dc, gy + dr, raw)
    if stamp['seat'] is not None:
        s = (gx + stamp['seat'][0], gy + stamp['seat'][1])
        PLACED_SEATS.append(s)
        return s
    return None

# ══ ROOMS ════════════════════════════════════════════════════════════════════
# Logica cutaway: rear and perimeter walls, with low interior glass fronts.
# Each wall occupies a single logical tile so its doorway and collisions agree.
for left, right in [(3, 17), (24, 37), (44, 58)]:
    vwall(left, 3, 8)
    vwall(right, 3, 8)
    middle = (left + right) // 2
    for x in range(left + 1, right):
        if abs(x - middle) > 1:
            setw(walls, x, 8, TOP_CAP)
place(CONF, 7, 4)
place(KITCHEN, 48, 4)

# Billiard and PlayStation have rear walls and open fronts.
for left, right in [(3, 18), (43, 58)]:
    for x in range(left, right + 1):
        setw(walls, x, 11, TOP_CAP)
    vwall(left, 12, 16)
    vwall(right, 12, 16, doors=(14, 15, 16))

# Manager has a glass return. The three other departments open onto the aisle.
vwall(9, 19, 24, doors=(22, 23, 24))
michael = place(EXEC, 3, 21)
sales = [place(PC, x, 21) for x in (11, 16, 21)]
marketing = [place(PC, x, y) for y in (19, 24) for x in (28, 36)]
production = [place(PC, x, y) for y in (19, 24) for x in (45, 54)]
place(EXEC, 35, 27)

# Footprints for room furniture drawn by the scene.
for x, y, width, height in [(27, 5, 2, 2), (32, 5, 2, 2), (8, 13, 6, 3), (48, 13, 6, 3)]:
    for gy in range(y, y + height):
        for gx in range(x, x + width):
            setw(coll, gx, gy, 1)
for y in range(NEW_H):
    for x in range(NEW_W):
        solid = False
        if walls[idx(x, y)]:
            solid = True
        for fl in (fb, fa):
            g = fl[idx(x, y)] & GID_MASK
            if g and g not in CHAIR_GIDS:
                solid = True
        if solid:
            setw(coll, x, y, 1)
# bottom entrance door (aligned with the central aisle at col 16)
for x in (29, 30, 31):
    setw(coll, x, NEW_H - 1, 0)
    setw(walls, x, NEW_H - 1, 0)
# force seat tiles walkable
for (sx, sy) in PLACED_SEATS:
    setw(coll, sx, sy, 0)

# ── spawn points (claim order set in OfficeFloor) ─────────────────────────────
def pt(name, tile):
    return {'id': 0, 'name': name, 'type': '', 'x': tile[0] * TS, 'y': tile[1] * TS,
            'width': 0, 'height': 0, 'rotation': 0, 'visible': True, 'point': True}

SEATS = {'desk-ceo': michael}
SEATS.update({f'pc-{i}': tile for i, tile in enumerate(sales + marketing + production, 1)})
spawn_objs = [pt(n, t) for n, t in SEATS.items()]
spawn_objs.append(pt('entrance', (30, 28)))
zones = []

def tilelayer(name, data, lid):
    return {'data': data, 'height': NEW_H, 'id': lid, 'name': name, 'opacity': 1,
            'type': 'tilelayer', 'visible': True, 'width': NEW_W, 'x': 0, 'y': 0}

def objlayer(name, objs, lid):
    return {'draworder': 'topdown', 'id': lid, 'name': name, 'objects': objs,
            'opacity': 1, 'type': 'objectgroup', 'visible': True, 'x': 0, 'y': 0}

out = copy.deepcopy(src)
out['width'] = NEW_W
out['height'] = NEW_H
out['layers'] = [
    tilelayer('floor', floor, 1),
    tilelayer('walls', walls, 2),
    tilelayer('furniture-below', fb, 3),
    tilelayer('furniture-above', fa, 4),
    tilelayer('collision', coll, 5),
    objlayer('spawn-points', spawn_objs, 6),
    objlayer('zones', zones, 7),
]
out['nextlayerid'] = 8
out['nextobjectid'] = 1

json.dump(out, open(OUT, 'w'), indent=1)
print('wrote', OUT, f'{NEW_W}x{NEW_H}, {len(PLACED_SEATS)} seats')
