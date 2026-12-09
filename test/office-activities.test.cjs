const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const load = require('./load-ts.cjs');
const file = 'src/renderer/src/scene/office/officeActivities.ts';
const api = fs.existsSync(path.join(__dirname, '..', file)) ? load(file) : {};
const agent = (id, extra = {}) => ({ id, name: id, status: 'idle', ptyId: 'pty-' + id, ...extra });
function actor() {
  return {
    calls: [], rooms: [], arrival: null, tile: { x: 31, y: 34 },
    getTilePosition() { return this.tile; },
    walkToAndThen(tile, cb) { this.calls.push(['walk', tile]); this.arrival = () => { this.tile = tile; cb(); }; },
    setIdle() { this.calls.push(['idle']); },
    sitAtDesk(work) { this.calls.push(['desk', work]); },
    performRoomActivity(spot) { this.calls.push(['pose', spot.kind]); this.rooms.push(spot); },
    showThought(text) { this.calls.push(['thought', text]); },
    setStatusGlyph() {}
  };
}
function director(spots = api.LOGICA_ROOM_SPOTS, reachable = () => true, random = () => 0) {
  assert.equal(typeof api.OfficeActivities, 'function', 'Room activity director must exist');
  return new api.OfficeActivities(spots, reachable, random);
}

test('a break-time caption announces the change, then fades instead of sitting over the avatar for good', () => {
  const d = director(), a = actor(); a.hideThought = function () { this.calls.push(['hide']); };
  d.sync(agent('a'), a);
  assert.equal(a.calls.filter(c => c[0] === 'thought').length, 1, 'the "heading to" caption is shown once');
  d.tick(3); assert.equal(a.calls.some(c => c[0] === 'hide'), false, 'still up after 3s');
  d.tick(4); assert.equal(a.calls.filter(c => c[0] === 'hide').length, 1, 'gone after about six seconds');
  d.tick(1); assert.equal(a.calls.filter(c => c[0] === 'hide').length, 1, 'hidden once, not every frame');
  a.arrival(); assert.equal(a.calls.filter(c => c[0] === 'thought').length, 2, 'arriving brings the caption back for a moment');
  d.tick(7); assert.equal(a.calls.filter(c => c[0] === 'hide').length, 2);
  // An actor that cannot hide (a plain test double) must still work.
  const plain = actor(), d2 = director(); d2.sync(agent('b'), plain); d2.tick(10);
});

test('an assignment or idle desk hour cancels a room visit without touching engine state', () => {
  const events = [];
  const d = new api.OfficeActivities(api.LOGICA_ROOM_SPOTS, () => true, () => 0, (id, visit) => events.push([id, visit]));
  const a = actor(), real = agent('a', { status: 'sleeping', sleeping: true });
  d.sync(real, a); const lateArrival = a.arrival;
  assert.equal(d.has('a'), true);
  assert.equal(d.sync(real, a, { keepAtDesk: true, assigned: true }), false);
  assert.equal(d.has('a'), false); assert.deepEqual(events.at(-1), ['a', undefined]);
  lateArrival(); assert.equal(events.at(-1)[1], undefined);
  assert.equal(d.sync(real, a, { keepAtDesk: true, assigned: false }), false);
  assert.equal(d.sync(real, a, { keepAtDesk: false, assigned: false }), true);
  assert.equal(real.status, 'sleeping'); assert.equal(real.sleeping, true);
});

test('a real process exit cannot roam on a stale sleeping flag', () => {
  assert.equal(api.floorMode(agent('a', { sleeping: true, exit: { verdict: 'crashed' } })), 'stopped');
});

test('room transitions publish walking then actual arrival and clear on work without changing engine state', () => {
  const events = [];
  const d = new api.OfficeActivities(api.LOGICA_ROOM_SPOTS.filter(s => s.kind === 'sleeping'), () => true, () => 0, (id, visit) => events.push([id, visit]));
  const a = actor(); const real = agent('a', { status: 'sleeping', sleeping: true });
  d.sync(real, a);
  assert.equal(events.at(-1)?.[1]?.phase, 'walking');
  const lateArrival = a.arrival;
  a.arrival();
  assert.equal(events.at(-1)[1].phase, 'arrived');
  assert.equal(events.at(-1)[1].kind, 'sleeping');
  const count = events.length;
  d.sync(real, a); d.tick(1); assert.equal(events.length, count, 'publish transitions, not frames');
  d.sync({ ...real, sleeping: false, waking: true }, a);
  assert.deepEqual(events.at(-1), ['a', undefined]);
  lateArrival(); assert.equal(events.length, count + 1, 'obsolete arrival cannot republish');
  assert.equal(real.status, 'sleeping');
});

test('board-game activity names both partners only after both players arrive', () => {
  const current = new Map();
  const d = new api.OfficeActivities(api.LOGICA_ROOM_SPOTS.filter(s => s.kind === 'boardgames'), () => true, () => 0, (id, visit) => current.set(id, visit));
  const a = actor(), b = actor();
  d.sync(agent('a'), a); d.sync(agent('b'), b); a.arrival();
  assert.equal(current.get('a')?.game, undefined);
  b.arrival();
  assert.equal(current.get('a')?.game, 'chess'); assert.equal(current.get('a')?.partner, 'b');
  assert.equal(current.get('b')?.partner, 'a');
  d.remove('a'); assert.equal(current.get('a'), undefined);
  assert.equal(current.get('b').game, undefined, 'partner cannot retain a finished game');
});

// Exercise the actual scene boundary and geometry methods without starting Pixi.
function sourceNode(file, predicate) {
  const ts = require('typescript');
  const source = ts.createSourceFile(file, fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let found;
  function visit(node) { if (predicate(node, ts, source)) found = node; ts.forEachChild(node, visit); }
  visit(source); assert.ok(found, `Missing source member in ${file}`);
  return { node: found, source, ts };
}
function actualMethod(file, name, constants = {}) {
  const { node, source, ts } = sourceNode(file, (n, t, s) => t.isMethodDeclaration(n) && n.name.getText(s) === name);
  const code = `return function(${node.parameters.map(p => p.getText(source)).join(',')}) ${node.body.getText(source)}`;
  const js = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  return new Function(...Object.keys(constants), js)(...Object.values(constants));
}

test('actual scene allocator uses a custom worker durable job for the department desk', () => {
  const { node, source, ts } = sourceNode('src/renderer/src/scene/office/OfficeFloor.tsx', (n, t, s) => t.isVariableDeclaration(n) && n.name.getText(s) === 'claimSeat');
  const map = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/renderer/src/assets/maps/office.tmj'), 'utf8'));
  const spawns = new Map(map.layers.find(l => l.name === 'spawn-points').objects.map(s => [s.name, { x: s.x / 16, y: s.y / 16 }]));
  const names = ['desk-ceo', 'desk-manager', ...Array.from({ length: 11 }, (_, i) => `pc-${i + 1}`)];
  const seatTiles = names.map(n => spawns.get(n));
  const { roleForHiveSpawn } = load('src/shared/agentRole.ts');
  const code = ts.transpileModule(`return ${node.initializer.getText(source)}`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const claim = new Function('seatClaims', 'seatTiles', 'mapRenderer', 'officeSeatName', 'roleForHiveSpawn', 'theme', 'GOD_SEAT', 'RESERVED_SEAT', code)(
    new Set([0, 1]), seatTiles, { getSpawnPoint: n => spawns.get(n) }, api.officeSeatName, roleForHiveSpawn,
    { reservedSeat: { character: 'custom:logica-office-manager' } }, 0, 1
  );
  const seat = claim(agent('custom-worker', { name: 'Alex', character: 'jim', description: 'Developer. Implement invitation pages.', status: 'working' }));
  assert.equal(names[seat], 'pc-10');
  assert.deepEqual(seatTiles[seat], { x: 50, y: 27 });
});

test('room bubble collision bounds match the drawn visual anchor while navigation stays logical', () => {
  const characterFile = 'src/renderer/src/scene/office/Character.ts';
  const bubbleFile = 'src/renderer/src/scene/office/ThoughtBubble.ts';
  const geometry = { RENDER_SCALE: 0.5, OFFSET_Y: -38, HEAD_TOP: 42 };
  const getLayout = actualMethod(bubbleFile, 'getLayout', geometry);
  const setPosition = actualMethod(bubbleFile, 'setPosition', geometry);
  for (const spot of [api.LOGICA_ROOM_SPOTS.find(s => s.id === 'bed-1'), api.LOGICA_ROOM_SPOTS.find(s => s.id === 'playstation-0'), api.LOGICA_ROOM_SPOTS.find(s => s.kind === 'pantry')]) {
    for (const zoom of [1, 0.7]) {
      const bubble = { state: 'visible', bgW: 120, bgH: 28, extraLift: 0, boundsX: 0, boundsY: 0, boundsW: 1024, boundsH: 576, container: {}, compensation: () => 1 / zoom, getLayout, aim() {} /* the tail aim is cosmetic: not under test here */ };
      const character = { px: spot.tile.x * 16 + 8, py: (spot.tile.y + 1) * 16, roomSpot: spot, thoughtBubble: bubble,
        mapRenderer: { pixelToTile: (x, y) => ({ x: Math.floor(x / 16), y: Math.floor(y / 16) }) },
        getPixelPosition: actualMethod(characterFile, 'getPixelPosition') };
      const visual = character.getPixelPosition();
      setPosition.call(bubble, visual.x, visual.y);
      const layout = actualMethod(characterFile, 'getThoughtLayout').call(character);
      assert.equal(Math.round(layout.x), bubble.container.x, `${spot.id} x at zoom ${zoom}`);
      assert.equal(Math.round(layout.y), bubble.container.y, `${spot.id} y at zoom ${zoom}`);
      assert.deepEqual(actualMethod(characterFile, 'getTilePosition').call(character), spot.tile);
    }
  }
});

test('sleeping flag overrides idle; waking leaves sleep even while sleeping flag remains', () => {
  assert.equal(api.floorMode?.(agent('a', { sleeping: true })), 'sleeping');
  assert.equal(api.floorMode?.(agent('a', { sleeping: true, waking: true })), 'waking');
  assert.equal(api.floorMode?.(agent('a', { status: 'sleeping' })), 'sleeping');
});

test('every real engine status is distinct, and ended/unstarted engines cannot play idle activities', () => {
  assert.equal(typeof api.floorMode, 'function');
  for (const status of ['idle', 'working', 'thinking', 'waiting', 'blocked', 'compacting', 'looping', 'success', 'ghost', 'typing']) {
    assert.equal(api.floorMode(agent('a', { status })), status);
  }
  assert.equal(api.floorMode(agent('a', { exit: { verdict: 'exited' } })), 'stopped');
  assert.equal(api.floorMode(agent('a', { neverStarted: true })), 'stopped');
  assert.equal(api.floorMode(agent('a', { ptyId: undefined })), 'stopped');
});

test('desks follow the role rather than worker creation order', () => {
  assert.equal(api.officeSeatName?.(agent('ian', { name: 'Ian' })), 'pc-10');
  assert.equal(api.officeSeatName?.(agent('feldt', { name: 'Feldt' })), 'pc-2');
  assert.equal(api.officeSeatName?.(agent('sumeragi', { name: 'Sumeragi' })), 'desk-manager');
  assert.equal(api.officeSeatName?.(agent('god', { isGod: true })), 'desk-ceo');
  assert.equal(api.officeSeatName?.(agent('unknown')), undefined);
});

test('only two beds can be occupied; a full sleeping room sends others to another activity', () => {
  const beds = api.LOGICA_ROOM_SPOTS.filter(s => s.kind === 'sleeping');
  assert.deepEqual(beds.map(s => s.id), ['bed-1', 'bed-2']);
  const d = director(api.LOGICA_ROOM_SPOTS.filter(s => s.kind !== 'boardgames'), undefined, () => 0.999), actors = Array.from({ length: 3 }, actor);
  actors.forEach((a, i) => { d.sync(agent('s' + i, { sleeping: true }), a); a.arrival(); });
  assert.equal(actors.filter(a => a.calls.some(c => c[0] === 'pose' && c[1] === 'sleeping')).length, 2);
  assert.notDeepEqual(actors[0].tile, actors[1].tile);
  assert.ok(!actors[2].calls.some(c => c[0] === 'pose' && c[1] === 'sleeping'));
  d.remove('s0');
  const extra = actor(); d.sync(agent('extra', { sleeping: true }), extra); extra.arrival();
  assert.deepEqual(extra.calls.filter(c => c[0] === 'pose'), [['pose', 'sleeping']]);
});

test('idle randomly chooses all four activities and changes activity after its own arrival and rest duration', () => {
  const draws = [0, 0, 0, 0.34, 0, 0.2, 0.67, 0, 0.5, 0.99, 0, 0.9];
  const d = director(api.LOGICA_ROOM_SPOTS.filter(s => s.kind !== 'boardgames'), undefined, () => draws.shift() ?? 0), actors = Array.from({ length: 4 }, actor);
  actors.forEach((a, i) => d.sync(agent('i' + i), a));
  d.tick(10); // still walking; this is not time spent enjoying the activity
  actors.forEach(a => a.arrival());
  const kinds = actors.map(a => a.calls.find(c => c[0] === 'pose')[1]);
  assert.deepEqual(new Set(kinds), new Set(['pantry', 'playstation', 'billiards', 'sleeping']));
  const walkCounts = actors.map(a => a.calls.filter(c => c[0] === 'walk').length);
  d.tick(21);
  assert.ok(actors[0].calls.filter(c => c[0] === 'walk').length > walkCounts[0]);
  assert.equal(actors[3].calls.filter(c => c[0] === 'walk').length, walkCounts[3], 'longer rest must not follow the first worker');
  d.tick(75); actors.forEach(a => a.arrival());
  actors.forEach((a, i) => {
    const poses = a.calls.filter(c => c[0] === 'pose').map(c => c[1]);
    assert.notEqual(poses.at(-1), kinds[i]);
  });
});

test('all 13 resource-sleeping engines get independent random activities without changing engine status', () => {
  let seed = 123;
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const d = director(api.LOGICA_ROOM_SPOTS.filter(s => s.kind !== 'boardgames'), undefined, random), actors = Array.from({ length: 13 }, actor);
  const agents = actors.map((_, i) => agent('r' + i, { sleeping: true }));
  agents.forEach((a, i) => { d.sync(a, actors[i]); actors[i].arrival(); });
  const kinds = actors.map(a => a.calls.find(c => c[0] === 'pose')[1]);
  assert.deepEqual(new Set(kinds), new Set(['pantry', 'playstation', 'billiards', 'sleeping']));
  assert.ok(kinds.filter(k => k === 'sleeping').length <= 2);
  assert.equal(new Set(actors.map(a => JSON.stringify(a.tile))).size, 13);
  agents.forEach(a => { assert.equal(a.sleeping, true); assert.equal(a.status, 'idle'); });
});

test('real work cancels a break and ignores its late arrival callback; waking cancels sleep', () => {
  const d = director(), a = actor(); d.sync(agent('a'), a);
  const lateArrival = a.arrival;
  assert.equal(d.sync(agent('a', { status: 'working' }), a), false);
  lateArrival(); assert.equal(a.calls.filter(c => c[0] === 'pose').length, 0);
  d.sync(agent('a', { sleeping: true }), a); const lateSleep = a.arrival;
  assert.equal(d.sync(agent('a', { sleeping: true, waking: true }), a), false);
  lateSleep(); assert.equal(a.calls.filter(c => c[0] === 'pose').length, 0);
  assert.equal(d.has('a'), false);
});

test('unreachable destinations never claim a room or fake arrival, and walking watchdog retries', () => {
  const a = actor(), d = director(undefined, () => false);
  d.sync(agent('a'), a); d.tick(5);
  assert.equal(a.arrival, null); assert.ok(a.calls.some(c => c[0] === 'desk'));
  const b = actor(), normal = director(); normal.sync(agent('b'), b);
  const before = b.calls.filter(c => c[0] === 'walk').length;
  normal.tick(91);
  assert.ok(b.calls.filter(c => c[0] === 'walk').length > before);
});

test('room destinations and all role desks are reachable on the actual approved map', () => {
  assert.ok(api.LOGICA_ROOM_SPOTS?.length);
  const raw = fs.readFileSync(path.join(__dirname, '../src/renderer/src/assets/maps/office.tmj'), 'utf8');
  const m = load('src/renderer/src/scene/office/themeLoader.ts').resolveThemeMap({ mapRaw: raw, roomSpots: api.LOGICA_ROOM_SPOTS, tilesets: JSON.parse(raw).tilesets.map(() => ({ embedded: true })) });
  const collision = m.layers.find(l => l.name === 'collision').data;
  const spawns = m.layers.find(l => l.name === 'spawn-points').objects;
  const seats = new Set(spawns.map(p => `${p.x / 16},${p.y / 16}`));
  const map = { width: m.width, height: m.height, isWalkable: (x, y) => x >= 0 && y >= 0 && x < m.width && y < m.height && (!collision[y * m.width + x] || seats.has(`${x},${y}`)) };
  const { findPath } = load('src/renderer/src/scene/office/pathfinding.ts');
  for (const spot of api.LOGICA_ROOM_SPOTS) assert.ok(findPath(map, { x: 31, y: 34 }, spot.tile), `Unreachable ${spot.id}`);
  for (const spawn of spawns) assert.ok(findPath(map, { x: 31, y: 34 }, { x: spawn.x / 16, y: spawn.y / 16 }), `Unreachable ${spawn.name}`);
});

test('board game needs two arrived players; interrupting one ends the shared game and releases both seats', () => {
  const seats = api.LOGICA_ROOM_SPOTS.filter(s => s.kind === 'boardgames');
  assert.equal(seats.length, 2);
  const d = director(seats), a = actor(), b = actor();
  d.sync(agent('alice', { name: 'Alice' }), a); d.sync(agent('bob', { name: 'Bob' }), b);
  a.arrival(); assert.equal(d.getBoardGame(), undefined);
  assert.ok(a.calls.some(c => c[0] === 'thought' && c[1].includes('waiting')));
  b.arrival();
  assert.deepEqual(d.getBoardGame().players, ['alice', 'bob']);
  assert.equal(d.getBoardGame().game, 'chess');
  assert.equal(a.rooms.at(-1).game, 'chess'); assert.equal(b.rooms.at(-1).game, 'chess');
  assert.ok(a.calls.some(c => c[0] === 'thought' && c[1].includes('Bob')));
  d.tick(4); assert.equal(d.getBoardGame().turn, 1);
  assert.equal(d.sync(agent('alice', { status: 'working' }), a), false);
  assert.equal(d.getBoardGame(), undefined);
  assert.equal(d.has('alice'), false);
  assert.ok(b.calls.some(c => c[0] === 'idle'));
  b.arrival(); assert.equal(d.getBoardGame(), undefined, 'one remaining player cannot keep playing alone');
});

test('a lone board-game arrival invites one available idle partner, not a busy worker', () => {
  const seats = api.LOGICA_ROOM_SPOTS.filter(s => s.kind === 'boardgames');
  const pantry = api.LOGICA_ROOM_SPOTS.find(s => s.kind === 'pantry');
  assert.equal(seats.length, 2);
  const d = director([pantry, ...seats]), a = actor(), b = actor(), busy = actor();
  d.sync(agent('alice'), a); a.arrival(); // pantry
  d.sync(agent('busy', { status: 'working' }), busy);
  const boardOnly = director(seats); // no partner can be fabricated
  const lone = actor(); boardOnly.sync(agent('lone'), lone); lone.arrival();
  assert.equal(boardOnly.getBoardGame(), undefined);
  // Fill pantry, forcing Bob to choose a board seat; Alice can join him.
  d.sync(agent('bob'), b); b.arrival();
  assert.equal(a.calls.at(-1)[0], 'walk');
  a.arrival(); assert.equal(d.getBoardGame().players.length, 2);
  assert.equal(busy.calls.length, 0);
});

test('bed poses follow the mattress with the head at its pillow and feet toward the footboard', () => {
  const characterFile = 'src/renderer/src/scene/office/CharacterSprite.ts';
  const pose = actualMethod(characterFile, 'setSleepingPose');
  const sprite = { rotation: 0, position: { set(x, y) { this.x = x; this.y = y; } }, stop() {}, play() {} };
  pose.call({ sprite, frameH: 32 }, true);
  assert.equal(sprite.rotation, 0, 'head must be above the feet along the bed');
  const raw = fs.readFileSync(path.join(__dirname, '../src/renderer/src/assets/maps/office.tmj'), 'utf8');
  const original = JSON.parse(raw), beds = original.layers.find(l => l.name === 'props').objects.filter(o => o.type === 'bed');
  api.LOGICA_ROOM_SPOTS.filter(s => s.kind === 'sleeping').forEach((spot, i) => {
    const x = spot.tile.x * 16 + 8 + spot.offset.x, y = (spot.tile.y + 1) * 16 + spot.offset.y;
    const bed = beds[i], headY = y - 32 * 1.35;
    assert.equal(spot.facing, 'down', 'show the resting face instead of the back of the head');
    assert.equal(x, bed.x + bed.width / 2);
    assert.ok(headY >= bed.y - 4 && headY <= bed.y + 6, 'head rests on the lifted pillow');
    assert.ok(y > bed.y + 36 && y <= bed.y + bed.height - 10, 'feet stay within the blanket');
    assert.ok(spot.depth > beds[i].y + beds[i].height, 'body must draw above the bed');
  });
});

test('board-game players sit at the chair centers, face each other and do not tuck into the tabletop', () => {
  const file = 'src/renderer/src/scene/office/Character.ts';
  const constants = { SIT_OFFSET: 5, SIT_OFFSET_DOWN: 4, SIT_OFFSET_UP: 5, SIT_OFFSET_SIDE: 4, SEAT_LEG_CROP: 8, SEAT_BACK_CROP: 2 };
  const seats = api.LOGICA_ROOM_SPOTS.filter(s => s.kind === 'boardgames');
  assert.deepEqual(seats.map(s => s.facing), ['right', 'left']);
  for (const spot of seats) {
    const sprite = { container: { x: 0, y: 0 }, setPosition(x, y) { this.container.x = x; this.container.y = y; },
      setSeatedCrop(crop) { this.crop = crop; }, setAnimation() {}, setSleepingPose() {} };
    const person = { px: spot.tile.x * 16 + 8, py: (spot.tile.y + 1) * 16, sprite };
    for (const name of ['clearRoomPose', 'setIdle', 'applySitPose', 'sitInPlace', 'faceDirection', 'getPixelPosition', 'performRoomActivity']) {
      person[name] = actualMethod(file, name, constants);
    }
    person.performRoomActivity(spot);
    assert.equal(person.sitting, true);
    assert.deepEqual(sprite.container, person.getPixelPosition(), 'body, name and status share the chair anchor');
    assert.equal(sprite.crop, 8, 'crop the standing legs at the chair seat');
    const nearTableEdge = spot.id === 'board-west' ? api.BOARD_GAME_TABLE.x * 16 - 2 : (api.BOARD_GAME_TABLE.x + api.BOARD_GAME_TABLE.width) * 16 + 2;
    assert.ok(Math.abs(sprite.container.x - nearTableEdge) >= 6, 'keep the body beside the tabletop');
  }
});

test('game chairs draw behind their seated players while the tabletop draws in front', () => {
  const furniture = load('src/renderer/src/scene/office/BoardGameTable.ts').createBoardGameTable();
  try {
    assert.ok(furniture.chairs, 'chairs need a separate depth layer instead of covering the players');
    for (const spot of api.LOGICA_ROOM_SPOTS.filter(s => s.kind === 'boardgames')) {
      const depth = (spot.tile.y + 1) * 16;
      assert.ok(furniture.chairs.zIndex < depth);
      assert.ok(furniture.table.zIndex > depth);
    }
  } finally {
    furniture.chairs?.destroy(); furniture.floor.destroy(); furniture.table.destroy({ children: true });
  }
});

test('sleepers rest underneath the blanket and above the mattress and pillow', () => {
  const file = 'src/renderer/src/scene/office/logicaProps.ts';
  const { node, source, ts } = sourceNode(file, (n, t, s) => t.isVariableDeclaration(n) && n.name.getText(s) === 'bed');
  const { PAL, tone } = load('src/renderer/src/scene/office/logicaDraw.ts');
  const js = ts.transpileModule(`return ${node.initializer.getText(source)}`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const drawBed = new Function('PAL', 'darkWood', js)(PAL, tone(PAL.woodDark));
  const shapes = [], bed = { x: 448, y: 16, w: 48, d: 64, name: 'teal', p: {} };
  drawBed({ pen(depth = bed.y + bed.d) { return { box(...args) { shapes.push({ depth, args }); } }; } }, bed);
  const cover = shapes.filter(s => s.args[6] === PAL.teal || s.args[6] === PAL.tealLight);
  const pillows = shapes.filter(s => s.args[6] === 0xffffff);
  assert.equal(cover.length, 2);
  assert.equal(pillows.length, 2);
  assert.ok(cover.every(s => s.depth > api.LOGICA_ROOM_SPOTS.find(s => s.id === 'bed-1').depth), 'the blanket must cover the resting torso and legs');
  assert.ok(pillows.every(s => s.depth < api.LOGICA_ROOM_SPOTS.find(s => s.id === 'bed-1').depth), 'the head stays on top of its pillow');
});

test('the board-game table collision keeps routes around it and both chairs reachable', () => {
  const raw = fs.readFileSync(path.join(__dirname, '../src/renderer/src/assets/maps/office.tmj'), 'utf8');
  const original = JSON.parse(raw);
  const m = load('src/renderer/src/scene/office/themeLoader.ts').resolveThemeMap({ mapRaw: raw, roomSpots: api.LOGICA_ROOM_SPOTS, tilesets: original.tilesets.map(() => ({ embedded: true })) });
  const collision = m.layers.find(l => l.name === 'collision').data;
  for (let y = 16; y <= 18; y++) for (let x = 30; x <= 32; x++) assert.ok(collision[y * m.width + x], 'cannot walk through game table');
  for (const s of api.LOGICA_ROOM_SPOTS.filter(s => s.kind === 'boardgames')) assert.equal(collision[s.tile.y * m.width + s.tile.x], 0, 'chair approach remains walkable');
});

test('a busy worker kept at its desk shows what it is doing, not "ready for a task"', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/renderer/src/scene/office/OfficeFloor.tsx'), 'utf8');
  const start = src.indexOf("if (keepAtDesk && mode !== 'ghost') {");
  assert.ok(start > 0, 'the keep-at-desk branch exists');
  const branch = src.slice(start, src.indexOf('return;', start));
  for (const mode of ['working', 'thinking', 'waiting', 'blocked', 'compacting', 'looping'])
    assert.ok(branch.includes(`${mode}: () => activity(agent`), `${mode} shows the live activity`);
  assert.match(branch, /else c\.showThought\('At desk · ready for a task', undefined, 6\)/, 'the standing caption is only for an idle worker, and it fades');
  assert.ok(branch.indexOf('activity(agent') < branch.indexOf("'At desk · ready for a task'"), 'live activity is decided before the standing caption');
});

test('a passing remark fades by itself after its time; an ordinary thought cloud stays', () => {
  const update = actualMethod('src/renderer/src/scene/office/ThoughtBubble.ts', 'update',
    { FADE_IN_DURATION: 0.15, FADE_OUT_DURATION: 0.3, LINGER_DURATION: 1.2, DOTS_CYCLE_SPEED: 0.45 });
  const cloud = autoHide => ({ state: 'visible', autoHide, isThinking: false, fadeElapsed: 0, lingerElapsed: 0,
    container: { alpha: 1, visible: true }, startLinger() { this.state = 'lingering'; this.lingerElapsed = 0; }, hide() {} });
  const remark = cloud(6);
  update.call(remark, 5); assert.equal(remark.state, 'visible', 'still up before its time');
  update.call(remark, 1.1); assert.equal(remark.state, 'lingering', 'starts to fade once its time is up');
  const label = cloud(0);
  update.call(label, 600); assert.equal(label.state, 'visible', 'a cloud with no time limit stays until replaced');
});
