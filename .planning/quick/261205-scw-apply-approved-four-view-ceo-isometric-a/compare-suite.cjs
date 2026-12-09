const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const read = filename => {
  const bytes = fs.readFileSync(filename);
  return bytes.toString(bytes[0] === 255 && bytes[1] === 254 ? 'utf16le' : 'utf8').replace(/^\uFEFF/, '').replace(/\r/g, '');
};
const before = read(path.join(__dirname, '../261205-rooms-status-driven-office-activities/full-suite.log'));
const after = read(path.join(__dirname, 'full-suite.log'));
const normalize = title => title.replace(/\\+/g, '/');
const old = [...before.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map(m => normalize(m[1])).sort();
const current = [...after.split('\u2139 tests ')[0].matchAll(/^\s*\u2716 (.+) \([\d.]+ms\)$/gm)].map(m => normalize(m[1])).sort();
const result = {
  baselineTitles: old.length,
  currentTitles: current.length,
  summary: after.split('\n').filter(line => /^\u2139 (tests|pass|fail|skipped) /.test(line)),
  newFailures: current.filter(title => !old.includes(title)),
  resolvedFailures: old.filter(title => !current.includes(title)),
  sameFailureTitles: JSON.stringify(old) === JSON.stringify(current)
};
assert.equal(old.length, 100);
assert.equal(current.length, 100);
assert.ok(result.summary.includes('\u2139 fail 100'));
fs.writeFileSync(path.join(__dirname, 'suite-comparison.json'), JSON.stringify(result, null, 2) + '\n');
fs.writeFileSync(path.join(__dirname, 'known-failures.md'), '# Existing suite failures\n\n' + current.map(title => '- ' + title).join('\n') + '\n');
assert.equal(result.sameFailureTitles, true);
console.log(JSON.stringify(result, null, 2));
