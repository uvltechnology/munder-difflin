const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const read = file => {
  const bytes = fs.readFileSync(file);
  return bytes.toString(bytes[0] === 255 && bytes[1] === 254 ? 'utf16le' : 'utf8').replace(/^\uFEFF/, '').replace(/\r/g, '');
};
const baseline = read(path.join(__dirname, '../261205-scw-apply-approved-four-view-ceo-isometric-a/full-suite.log'));
const current = read(path.join(__dirname, 'full-suite.log'));
const failures = text => [...text.split('\u2139 tests ')[0].matchAll(/^\s*\u2716 (.+) \([\d.]+ms\)$/gm)].map(m => m[1].replace(/\\+/g, '/')).sort();
const old = failures(baseline), next = failures(current);
const result = {
  baseline: '../261205-scw-apply-approved-four-view-ceo-isometric-a/full-suite.log',
  baselineTitles: old.length, currentTitles: next.length,
  summary: current.split('\n').filter(line => /^\u2139 (tests|pass|fail|skipped) /.test(line)),
  newFailures: next.filter(title => !old.includes(title)),
  resolvedFailures: old.filter(title => !next.includes(title)),
  sameFailureTitles: JSON.stringify(old) === JSON.stringify(next)
};
fs.writeFileSync(path.join(__dirname, 'suite-comparison.json'), JSON.stringify(result, null, 2) + '\n');
fs.writeFileSync(path.join(__dirname, 'known-failures.md'), '# Existing suite failures\n\n' + next.map(title => '- ' + title).join('\n') + '\n');
assert.equal(old.length, 100);
assert.equal(next.length, 100);
assert.ok(result.summary.includes('\u2139 fail 100'));
assert.equal(result.sameFailureTitles, true);
console.log(JSON.stringify(result, null, 2));
