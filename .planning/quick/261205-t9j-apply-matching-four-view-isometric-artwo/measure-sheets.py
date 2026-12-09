"""Inspect generated PNG alpha and write crop metadata; never edit image pixels."""
from pathlib import Path
from PIL import Image
import hashlib
import json
import sys

task = Path(__file__).resolve().parent
repo = task.parents[2]
asset_dir = repo / 'src/renderer/src/assets/logica-roster'
jobs = json.loads((task / 'image-prompts.json').read_text(encoding='utf-8'))['jobs']
layouts, checks = {}, []
partial = '--partial' in sys.argv
for job in jobs:
    filename = job['slug'] + '-isometric-v1.png'
    png = asset_dir / filename
    if partial and not png.exists():
        continue
    image = Image.open(png)
    assert image.mode == 'RGBA', f'{filename}: missing alpha'
    width, height = image.size
    alpha = image.getchannel('A')
    assert alpha.getextrema() == (0, 255), f'{filename}: background must be transparent'
    opaque = alpha.point(lambda value: 255 if value > 16 else 0)
    assert sum(opaque.histogram()[1:]) < width * height * 0.5, f'{filename}: unexpected opaque background'
    halves = [
        ('southeast', (0, 0, width // 2, height // 2)),
        ('southwest', (width // 2, 0, width, height // 2)),
        ('northeast', (0, height // 2, width // 2, height)),
        ('northwest', (width // 2, height // 2, width, height)),
    ]
    views = {}
    for direction, cell in halves:
        bounds = opaque.crop(cell).getbbox()
        assert bounds, f'{filename}: empty {direction}'
        x0, y0 = cell[0] + bounds[0], cell[1] + bounds[1]
        x1, y1 = cell[0] + bounds[2], cell[1] + bounds[3]
        assert 0.2 < (x1-x0) / (y1-y0) < 0.9, f'{filename}: unexpected body silhouette'
        assert y1-y0 > (cell[3]-cell[1]) * 0.7, f'{filename}: body too small in cell'
        x0, y0 = max(cell[0], x0-2), max(cell[1], y0-2)
        x1, y1 = min(cell[2], x1+2), min(cell[3], y1+2)
        views[direction] = {'x': x0, 'y': y0, 'width': x1-x0, 'height': y1-y0}
    sizes = [rect['height'] for rect in views.values()]
    assert min(sizes) / max(sizes) > 0.94, f'{filename}: inconsistent view scales'
    layouts[job['character']] = {'name': job['name'], 'asset': filename, 'width': width, 'height': height, 'views': views}
    checks.append({'name': job['name'], 'asset': filename, 'sha256': hashlib.sha256(png.read_bytes()).hexdigest(), 'size': [width, height], 'views': views})
    print(job['name'], image.size, [r['width'] for r in views.values()], sizes)

if not partial:
    assert len(layouts) == 12
    target = repo / 'src/renderer/src/scene/office/employeeIsometricLayouts.json'
    target.write_text(json.dumps(layouts, indent=2) + '\n', encoding='utf-8')
    (task / 'image-validation.json').write_text(json.dumps(checks, indent=2) + '\n', encoding='utf-8')
