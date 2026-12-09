const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Texture, Rectangle, BufferImageSource } = require('pixi.js');
const load = require('./load-ts.cjs');
const atlasFile = 'src/renderer/src/scene/office/ceoIsometric.ts';
const atlas = fs.existsSync(path.join(__dirname, '..', atlasFile)) ? load(atlasFile) : {};
const { CharacterSprite } = load('src/renderer/src/scene/office/CharacterSprite.ts');
const rosterFile = 'src/renderer/src/scene/office/isometricRoster.ts';
const roster = fs.existsSync(path.join(__dirname, '..', rosterFile)) ? load(rosterFile) : {};
const framesFile = 'src/renderer/src/scene/office/isometricFrames.ts';
const sharedFrames = fs.existsSync(path.join(__dirname, '..', framesFile)) ? load(framesFile) : {};

// Vite turns image imports into URLs. Keep that adaptation at the test boundary
// while executing the actual roster-to-image bindings and lookup function.
function artRegistry() {
  const ts = require('typescript');
  const filename = path.join(__dirname, '../src/renderer/src/scene/office/isometricArt.ts');
  if (!fs.existsSync(filename)) return {};
  const js = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText;
  const mod = { exports: {} };
  const requireAsset = request => {
    if (request.endsWith('.png')) return '/assets/' + path.basename(request.replaceAll('\\', '/'));
    if (request === './isometricRoster') return roster;
    throw new Error('Unexpected atlas dependency: ' + request);
  };
  new Function('module', 'exports', 'require', js)(mod, mod.exports, requireAsset);
  return mod.exports;
}

function source() {
  return new BufferImageSource({ resource: new Uint8Array(1199 * 1312 * 4), width: 1199, height: 1312 });
}
function logicalTexture(pixels, width = 18, height = 32) {
  return new Texture({ source: pixels, frame: new Rectangle(252, 16, 199, 566), orig: new Rectangle(0, 0, width, height) });
}
function grid(pixels, rows = 3) {
  return Array.from({ length: rows }, () => Array(7).fill(logicalTexture(pixels)));
}

// Execute the actual cast entry point with browser image loading adapted for
// Node. The live renderer blocks Pixi's blob-worker loader under its CSP.
function castLoader(failImage = false) {
  const ts = require('typescript');
  const file = 'src/renderer/src/scene/office/cast.ts';
  const text = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const sourceFile = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const fn = sourceFile.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === 'getCastFrames');
  assert.ok(fn);
  const painter = load('src/renderer/src/scene/office/portraitArt.ts');
  painter.setCostumeOverride(false);
  const pixels = source();
  const imageLoads = [], warnings = [];
  class BrowserImage {
    set src(url) {
      imageLoads.push(url);
      queueMicrotask(() => failImage ? this.onerror?.() : this.onload?.());
    }
  }
  const deps = {
    Image: BrowserImage,
    Assets: { load: async () => { throw new DOMException('Blob worker blocked by the renderer CSP', 'SecurityError'); } },
    Texture: { from: () => new Texture({ source: pixels }) },
    ceoIsometricSheet: '/assets/setsuna-isometric-v1.png',
    CEO_ISOMETRIC_CHARACTER: 'custom:logica-setsuna',
    createCeoIsometricFrames: atlas.createCeoIsometricFrames,
    getIsometricArt: artRegistry().getIsometricArt,
    createIsometricFrames: sharedFrames.createIsometricFrames,
    frameCache: new Map(),
    recipeKey: load('src/shared/avatars.ts').recipeKey,
    resolveRecipe: painter.resolveRecipe,
    costumeOf: painter.costumeOf,
    sceneFrameBufs: painter.sceneFrameBufs,
    bufToTexture: rgba => new Texture({ source: new BufferImageSource({ resource: rgba, width: 18, height: 32 }) }),
    console: { warn: (...args) => warnings.push(args[0]) }
  };
  const code = `return ${fn.getText(sourceFile).replace(/^export\s+/, '')}`;
  const js = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const getFrames = new Function(...Object.keys(deps), js)(...Object.values(deps));
  return { getFrames, imageLoads, warnings };
}

test('project asset is the approved four-view transparent concept without redrawing', () => {
  const png = fs.readFileSync(path.join(__dirname, '../src/renderer/src/assets/logica-roster/setsuna-isometric-v1.png'));
  assert.equal(crypto.createHash('sha256').update(png).digest('hex'), 'ab9c8b472f33548a4778c00c5ce32a1c9d5746a43efdd5ce0475ffb4fd79b4b5');
  assert.equal(png.readUInt32BE(16), 1199);
  assert.equal(png.readUInt32BE(20), 1312);
  assert.equal(png[25], 6, 'RGBA PNG retains transparency');
});

test('CEO frames use four distinct approved angles fitted to stable logical feet', () => {
  assert.equal(typeof atlas.createCeoIsometricFrames, 'function', 'CEO atlas adapter must exist');
  const pixels = source();
  const frames = atlas.createCeoIsometricFrames(pixels);
  assert.equal(frames.length, 4);
  assert.ok(frames.every(row => row.length === 7));
  assert.equal(new Set(frames.map(row => row[0])).size, 4);
  // Screen cardinal directions choose the nearest diagonal view around a full turn.
  assert.ok(frames[0][0].frame.y < 656, 'down shows the front');
  assert.ok(frames[1][0].frame.y > 656, 'up shows the back');
  assert.ok(frames[2][0].frame.y > 656, 'right uses the northeast view');
  assert.ok(frames[3][0].frame.y < 656, 'left uses the southwest view');
  for (const row of frames) {
    const t = row[0];
    assert.equal(t.orig.width, 18);
    assert.equal(t.orig.height, 32);
    assert.equal(t.trim.y + t.trim.height, 32, 'feet align to the logical floor anchor');
    assert.ok(Math.abs(t.trim.width / t.trim.height - t.frame.width / t.frame.height) < 1e-9, 'preserve body aspect ratio');
    assert.ok(t.frame.x >= 0 && t.frame.y >= 0 && t.frame.right <= 1199 && t.frame.bottom <= 1312);
  }
  for (const row of frames) row[0].destroy();
  pixels.destroy();
});

test('four-view facing uses the authored left view without mirroring; legacy workers still mirror right', () => {
  const pixels = source();
  const frames = grid(pixels, 4);
  const s = new CharacterSprite(frames);
  s.setAnimation('walk', 'left');
  assert.ok(s.container.children[0].textures[0] === frames[3][0], 'left uses the authored southwest view');
  assert.equal(s.container.children[0].scale.x, 1);
  s.replaceFrames(frames.slice(0, 3));
  assert.ok(s.container.children[0].textures[0] === frames[2][0], 'legacy left reuses the right view');
  assert.equal(s.container.children[0].scale.x, -1);
  s.replaceFrames(frames);
  assert.equal(s.container.children[0].scale.x, 1, 'editing while already facing left restores authored orientation');
  s.destroy();
  for (const row of frames) row[0].destroy();
  pixels.destroy();
});

test('high-resolution atlas pixels cannot enlarge the seated mask or shift a sleeper off its mattress', () => {
  const pixels = source();
  const frames = grid(pixels, 4);
  const s = new CharacterSprite(frames);
  s.setSeatedCrop(8);
  const maskBounds = s.container.children[1].getLocalBounds();
  assert.ok(maskBounds.width <= 22, 'mask uses logical width, not the 199-pixel source crop');
  assert.ok(maskBounds.height <= 28, 'mask uses logical height, not the 566-pixel source crop');
  s.setSeatedCrop(0);
  s.setSleepingPose(true);
  const body = s.container.children[0];
  assert.equal(body.rotation, 0, 'the body follows the north/south mattress, not across it');
  assert.equal(body.x, 0);
  assert.equal(body.y, 0);
  assert.equal(body.playing, false, 'sleeping keeps the resting body still');
  s.replaceFrames(frames);
  assert.equal(body.playing, false, 'an avatar update must preserve the resting pose');
  s.setSleepingPose(false);
  assert.equal(body.rotation, 0);
  assert.equal(body.x, 0);
  assert.equal(body.playing, true, 'waking restores normal animation');
  s.destroy();
  for (const row of frames) row[0].destroy();
  pixels.destroy();
});

test('actual CEO loader displays and caches the approved art under the existing worker-blocking CSP', async () => {
  const fixture = castLoader();
  const frames = await fixture.getFrames('custom:logica-setsuna');
  assert.equal(frames.length, 4, 'approved atlas must load instead of silently using the procedural fallback');
  assert.equal(fixture.imageLoads.length, 1, 'use a normal image element, without a blob worker');
  assert.equal(fixture.warnings.length, 0);
  assert.ok(await fixture.getFrames('custom:logica-setsuna') === frames);
  assert.equal(fixture.imageLoads.length, 1, 'reuse the loaded frame grid');
});

test('actual cast entry point preserves other workers and falls back safely if the CEO image fails', async () => {
  const fixture = castLoader(true);
  const legacy = await fixture.getFrames('jim');
  assert.equal(legacy.length, 3);
  assert.equal(fixture.imageLoads.length, 0, 'other workers do not load the CEO atlas');
  const fallback = await fixture.getFrames('custom:logica-setsuna');
  assert.equal(fallback.length, 3, 'a missing image must not remove the CEO from the floor');
  assert.equal(fixture.warnings.length, 1);
});

test('all thirteen actual roster identities resolve to distinct transparent four-view assets', () => {
  const expected = load('src/renderer/src/scene/office/logicaAvatars.ts').LOGICA_AVATARS.map(a => 'custom:' + a.id).sort();
  assert.ok(roster.ISOMETRIC_SHEETS, 'Full-team isometric roster must exist');
  assert.deepEqual(Object.keys(roster.ISOMETRIC_SHEETS).sort(), expected);
  const art = artRegistry();
  assert.equal(typeof art.getIsometricArt, 'function');
  const urls = new Set(), hashes = new Set();
  for (const character of expected) {
    const entry = art.getIsometricArt(character);
    assert.ok(entry, 'Missing artwork for ' + character);
    assert.ok(entry.sheet === roster.ISOMETRIC_SHEETS[character], 'Portrait and floor must share the same crop descriptor');
    assert.ok(entry.url.endsWith('/' + entry.sheet.asset), 'Image binding must match the employee manifest');
    urls.add(entry.url);
    const png = fs.readFileSync(path.join(__dirname, '../src/renderer/src/assets/logica-roster', entry.sheet.asset));
    hashes.add(crypto.createHash('sha256').update(png).digest('hex'));
    assert.equal(png.readUInt32BE(16), entry.sheet.width);
    assert.equal(png.readUInt32BE(20), entry.sheet.height);
    assert.equal(png[25], 6, 'Retain PNG alpha for ' + character);
    for (const rect of Object.values(entry.sheet.views)) {
      assert.ok(rect.x >= 0 && rect.y >= 0 && rect.width > 0 && rect.height > 0);
      assert.ok(rect.x + rect.width <= entry.sheet.width && rect.y + rect.height <= entry.sheet.height);
    }
  }
  assert.equal(urls.size, 13, 'Do not give multiple employees the same image');
  assert.equal(hashes.size, 13, 'Keep every employee visually distinct');
  assert.equal(art.getIsometricArt('jim'), undefined);
});

test('all employees and broad silhouettes stay inside logical body bounds with aligned feet', () => {
  assert.equal(typeof sharedFrames.createIsometricFrames, 'function', 'Shared frame adapter must exist');
  assert.ok(roster.ISOMETRIC_SHEETS);
  const wide = { width: 500, height: 100, views: Object.fromEntries(['southeast', 'southwest', 'northeast', 'northwest'].map(k => [k, { x: 0, y: 0, width: 500, height: 100 }])) };
  for (const sheet of [...Object.values(roster.ISOMETRIC_SHEETS), wide]) {
    const pixels = new BufferImageSource({ resource: new Uint8Array(sheet.width * sheet.height * 4), width: sheet.width, height: sheet.height });
    const grid = sharedFrames.createIsometricFrames(pixels, sheet);
    assert.equal(grid.length, 4);
    assert.equal(new Set(grid.map(row => row[0])).size, 4);
    for (const row of grid) {
      const t = row[0];
      assert.equal(row.length, 7);
      assert.equal(t.orig.width, 18); assert.equal(t.orig.height, 32);
      assert.ok(t.trim.x >= 0 && t.trim.y >= 0, 'Wide hair/clothing must fit the body canvas');
      assert.ok(t.trim.x + t.trim.width <= 18 + 1e-9);
      assert.ok(Math.abs(t.trim.y + t.trim.height - 32) < 1e-9, 'Keep feet on the floor');
      assert.ok(Math.abs(t.trim.width / t.trim.height - t.frame.width / t.frame.height) < 1e-9);
      t.destroy();
    }
    pixels.destroy();
  }
});

test('actual cast loader loads every employee independently and reuses only that employee cache', async () => {
  const fixture = castLoader();
  const people = load('src/renderer/src/scene/office/logicaAvatars.ts').LOGICA_AVATARS;
  const grids = new Set();
  for (const person of people) {
    const id = 'custom:' + person.id;
    const grid = await fixture.getFrames(id);
    assert.equal(grid.length, 4, person.name + ' must use authored isometric views');
    grids.add(grid);
    assert.ok(await fixture.getFrames(id) === grid);
  }
  assert.equal(grids.size, 13);
  assert.equal(fixture.imageLoads.length, 13);
  assert.equal(new Set(fixture.imageLoads).size, 13);
  assert.equal(fixture.warnings.length, 0);
});
