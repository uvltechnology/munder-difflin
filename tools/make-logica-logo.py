#!/usr/bin/env python3
"""Generate the Logica Virtual Office brand mark (violet tile + white lotus).

Writes the vector source and every raster the app uses:
  src/renderer/src/assets/brand/logica-mark.svg / .png   (splash, favicon, window menu)
  build/icon.svg / icon.png / icon.ico / icon.icns        (installer + taskbar icons)

Run:  python tools/make-logica-logo.py
"""
import math
import os
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
BRAND = os.path.join(ROOT, 'src', 'renderer', 'src', 'assets', 'brand')
BUILD = os.path.join(ROOT, 'build')
os.makedirs(BRAND, exist_ok=True)

# ── geometry in a 100 x 100 box ──────────────────────────────────────────────
BASE = (50.0, 71.0)                       # where every petal starts
# (angle deg, length, half-width, opacity)
PETALS = [(-66, 27, 6.2, 0.55), (66, 27, 6.2, 0.55),
          (-34, 35, 7.2, 0.80), (34, 35, 7.2, 0.80),
          (0, 41, 7.8, 1.00)]
TILE_R = 22
GRAD = ('#8E63F0', '#5A32B4')
GAP = '#6D3FC4'


def petal_path(length, hw):
    """Local path (pointing up from the origin): two cubic curves."""
    return [(0, 0), (hw * 1.15, -length * 0.38), (hw * 0.8, -length * 0.86), (0, -length),
            (-hw * 0.8, -length * 0.86), (-hw * 1.15, -length * 0.38), (0, 0)]


def svg():
    out = ['<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 100 100">',
           '  <title>Logica Virtual Office</title>',
           f'  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{GRAD[0]}"/>'
           f'<stop offset="1" stop-color="{GRAD[1]}"/></linearGradient></defs>',
           f'  <rect x="1" y="1" width="98" height="98" rx="{TILE_R}" fill="url(#g)"/>']
    for ang, ln, hw, op in PETALS:
        p = petal_path(ln, hw)
        d = (f'M0,0 C{p[1][0]:.2f},{p[1][1]:.2f} {p[2][0]:.2f},{p[2][1]:.2f} {p[3][0]:.2f},{p[3][1]:.2f} '
             f'C{p[4][0]:.2f},{p[4][1]:.2f} {p[5][0]:.2f},{p[5][1]:.2f} 0,0 Z')
        out.append(f'  <g transform="translate({BASE[0]},{BASE[1]}) rotate({ang})">'
                   f'<path d="{d}" fill="#fff" fill-opacity="{op}" stroke="{GAP}" stroke-width="1.3" stroke-linejoin="round"/></g>')
    out.append('  <path d="M31,78 Q50,87 69,78" fill="none" stroke="#fff" stroke-opacity="0.9" stroke-width="2.6" stroke-linecap="round"/>')
    out.append('</svg>')
    return '\n'.join(out) + '\n'


def bez(p0, p1, p2, p3, n=40):
    pts = []
    for i in range(n + 1):
        t = i / n
        a, b, c, d = (1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3
        pts.append((a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]))
    return pts


def raster(size=1024, ss=3):
    S = size * ss
    k = S / 100.0
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    # gradient tile
    g0 = tuple(int(GRAD[0][i:i + 2], 16) for i in (1, 3, 5))
    g1 = tuple(int(GRAD[1][i:i + 2], 16) for i in (1, 3, 5))
    grad = Image.new('RGBA', (S, S))
    px = grad.load()
    for y in range(S):
        for x in range(S):
            t = (x + y) / (2.0 * S)
            px[x, y] = (int(g0[0] + (g1[0] - g0[0]) * t), int(g0[1] + (g1[1] - g0[1]) * t),
                        int(g0[2] + (g1[2] - g0[2]) * t), 255)
    mask = Image.new('L', (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([1 * k, 1 * k, 99 * k, 99 * k], radius=TILE_R * k, fill=255)
    img.paste(grad, (0, 0), mask)
    # petals
    for ang, ln, hw, op in PETALS:
        p = petal_path(ln, hw)
        left = bez(p[0], p[1], p[2], p[3])
        right = bez(p[3], p[4], p[5], p[6])
        poly = left + right[1:]
        a = math.radians(ang)
        ca, sa = math.cos(a), math.sin(a)
        pts = [((BASE[0] + x * ca - y * sa) * k, (BASE[1] + x * sa + y * ca) * k) for x, y in poly]
        layer = Image.new('RGBA', (S, S), (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        d.polygon(pts, fill=(255, 255, 255, int(255 * op)))
        d.line(pts + [pts[0]], fill=(0x6D, 0x3F, 0xC4, 255), width=max(2, int(1.3 * k)), joint='curve')
        # keep the outline only where it sits on the tile
        img = Image.alpha_composite(img, layer)
    d = ImageDraw.Draw(img)
    arc = [((1 - t) ** 2 * 31 + 2 * (1 - t) * t * 50 + t ** 2 * 69, (1 - t) ** 2 * 78 + 2 * (1 - t) * t * 87 + t ** 2 * 78)
           for t in [i / 60 for i in range(61)]]
    d.line([(x * k, y * k) for x, y in arc], fill=(255, 255, 255, 230), width=int(2.6 * k), joint='curve')
    return img.resize((size, size), Image.LANCZOS)


def main():
    s = svg()
    for path in (os.path.join(BRAND, 'logica-mark.svg'), os.path.join(BUILD, 'icon.svg')):
        open(path, 'w', encoding='utf-8').write(s)
    big = raster(1024)
    big.save(os.path.join(BUILD, 'icon.png'))
    big.resize((256, 256), Image.LANCZOS).save(os.path.join(BRAND, 'logica-mark.png'))
    big.save(os.path.join(BUILD, 'icon.ico'), sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    big.save(os.path.join(BUILD, 'icon.icns'))
    print('wrote logica-mark.svg/png, build/icon.svg/png/ico/icns')


if __name__ == '__main__':
    main()
