const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const load = require('./load-ts.cjs');
const file = 'src/shared/geminiStartEnv.ts';
const { geminiStartEnv } = fs.existsSync(path.join(__dirname, '..', file)) ? load(file) : {};

test('Gemini launches receive only the saved Google key', () => {
  assert.equal(typeof geminiStartEnv, 'function');
  const reads = [];
  const env = geminiStartEnv('gemini', () => { reads.push('google'); return 'test-only-key'; });
  assert.deepEqual(reads, ['google']);
  assert.deepEqual(env, { GEMINI_API_KEY: 'test-only-key', GEMINI_CLI_AUTH_OVERRIDE: 'gemini-api-key' });
});

test('other engines do not read or receive the Gemini key', () => {
  assert.equal(typeof geminiStartEnv, 'function');
  for (const provider of ['claude', 'codex', 'custom']) {
    assert.deepEqual(geminiStartEnv(provider, () => { throw new Error('Must not read Google key'); }), {});
  }
});

test('an absent stored key leaves existing CLI authentication available', () => {
  assert.equal(typeof geminiStartEnv, 'function');
  assert.deepEqual(geminiStartEnv('gemini', () => undefined), {});
});
