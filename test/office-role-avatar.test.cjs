const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const load = require('./load-ts.cjs');

const { OFFICE_ROLES, officeRoleCharacter } = load('src/shared/officeRoles.ts');

test('a worker named after an Office role gets that role\'s Logica avatar', () => {
  assert.equal(officeRoleCharacter('Sumeragi'), 'custom:logica-office-manager');
  assert.equal(officeRoleCharacter('  sumeragi '), 'custom:logica-office-manager');
  for (const role of OFFICE_ROLES) assert.equal(officeRoleCharacter(role.name), role.character, role.name);
});

test('an avatar id that already belongs to a role is accepted as it is', () => {
  assert.equal(officeRoleCharacter('custom:logica-office-manager'), 'custom:logica-office-manager');
});

test('names and ids that are not Office roles get no avatar of their own', () => {
  assert.equal(officeRoleCharacter('Meredith'), undefined);
  assert.equal(officeRoleCharacter('custom:somebody-else'), undefined);
  assert.equal(officeRoleCharacter(''), undefined);
  assert.equal(officeRoleCharacter(undefined), undefined);
});

test('a spawn that names no stock character lands on its role avatar, not on Jim', () => {
  const src = fs.readFileSync('src/renderer/src/hooks/useHive.ts', 'utf8').replace(/\r\n/g, '\n');
  const start = src.indexOf('const character =\n        castMember(rec.character');
  assert.ok(start > 0, 'the spawn character resolution is still where the test looks for it');
  const block = src.slice(start, src.indexOf('DEFAULT_CHARACTER;', start));
  const order = ['castMember(rec.character', 'officeRoleCharacter(rec.character)', 'castMember((rec.name', 'officeRoleCharacter(rec.name)']
    .map((needle) => block.indexOf(needle));
  assert.ok(order.every((i) => i >= 0), 'every step of the resolution is present');
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'stock cast first, then the role avatar, the default last');
});

test('a saved roster that still holds the stock default for a role-named worker is repaired on load', () => {
  const src = fs.readFileSync('src/renderer/src/store/store.ts', 'utf8').replace(/\r\n/g, '\n');
  assert.match(src, /agent\.character === DEFAULT_CHARACTER \? officeRoleCharacter\(agent\.name\)/);
  assert.match(src, /loadPersistedAgents\(\)\.map\(\(agent\) => agent\.isGod[\s\S]*?: withOfficeAvatar\(agent\)\)/);
});
