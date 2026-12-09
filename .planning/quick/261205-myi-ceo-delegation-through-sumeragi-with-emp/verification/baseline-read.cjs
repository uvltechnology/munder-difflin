// Verification only: read pre-task source copies without changing the checkout.
const fs = require('node:fs');
const path = require('node:path');
const read = fs.readFileSync;
const root = process.cwd();
const base = path.resolve(root, '../../outputs/ceo-workflow-baseline-20261205');
const mapped = new Map([
  'src/main/hive.ts', 'src/main/index.ts', 'src/preload/index.ts', 'src/core/agentIdentity.ts',
  'src/renderer/src/components/CommandCenterPanel.tsx', 'src/renderer/src/components/AddAgentModal.tsx',
  'src/renderer/src/hooks/useHive.ts'
].map((name) => [path.join(root, name), path.join(base, name)]));
const absent = new Set(['test/office-workflow.test.cjs', 'test/office-workflow-routing.test.cjs'].map((name) => path.join(root, name)));
fs.readFileSync = function (file, options) {
  const absolute = typeof file === 'string' ? path.resolve(file) : '';
  if (absent.has(absolute)) return typeof options === 'string' || options?.encoding ? '' : Buffer.alloc(0);
  return read.call(this, mapped.get(absolute) ?? file, options);
};
