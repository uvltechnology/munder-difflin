from pathlib import Path
import difflib
import json

base = Path(r'C:/Users/John Ronald/Documents/Codex/2026-12-05/new-chat-2/outputs/readable-reports-baseline')
review = Path('.workspace/logica/virtual-office/ultra-review/20261205-readable-reports')
files = json.loads((review / 'files.json').read_text())
chunks = []
for name in files:
    old = (base / name).read_text(encoding='utf-8').splitlines(True) if (base / name).exists() else []
    now = Path(name).read_text(encoding='utf-8').splitlines(True)
    chunks.extend(difflib.unified_diff(old, now, fromfile='a/' + name, tofile='b/' + name))
(review / 'review.diff').write_text(''.join(chunks), encoding='utf-8')
print('Updated review diff:', len(files), 'files')
