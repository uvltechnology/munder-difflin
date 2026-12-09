/** File references are display data, never commands. The existing fs IPC also
 * verifies realpath containment before opening a workspace document. */
export function reportRelativePath(root: string, value: string): string | null {
  const base = root.replace(/\\/g, '/').replace(/\/+$/, '');
  let candidate = value.trim().replace(/^[`'"]|[`'"]$/g, '').replace(/\\/g, '/');
  if (!base || !/^(?:[a-z]:\/|\/)/i.test(base) || !candidate || /[\x00-\x1f]/.test(candidate)) return null;
  const windows = /^[a-z]:\//i.test(base);
  if (/^(?:[a-z]:\/|\/)/i.test(candidate)) {
    const starts = windows ? candidate.toLowerCase().startsWith(base.toLowerCase() + '/') : candidate.startsWith(base + '/');
    if (!starts) return null;
    candidate = candidate.slice(base.length + 1);
  }
  candidate = candidate.replace(/^\.\//, '');
  const parts = candidate.split('/');
  if (!/\.(md|txt)$/i.test(candidate) || /[:?#]/.test(candidate)
    || parts.some(part => !part || part.startsWith('.') || /^(hive|palace|roster-backups|node_modules)$/i.test(part))
    || /secret|credential/i.test(candidate)) return null;
  return candidate;
}

export function reportDocumentPaths(root: string, output: string): string[] {
  const paths = output.split(/[;\r\n]+/).flatMap(value => {
    const match = value.trim().replace(/^[`'"]/, '').match(/^(.*?\.(?:md|txt))(?=$|[\s`'"()])/i);
    const rel = match ? reportRelativePath(root, match[1]) : null;
    return rel ? [rel] : [];
  });
  return [...new Set(paths)];
}

export function reportDocumentTitle(rel: string): string {
  const name = rel.split('/').at(-1)?.replace(/\.(md|txt)$/i, '') ?? rel;
  if (name === 'e-invitation') return 'E-Invitation';
  if (name === 'yamcontools') return 'YamconTools';
  if (name === 'missing-info') return 'Questions for owner';
  return name.replace(/[-_]/g, ' ').replace(/^./, letter => letter.toUpperCase());
}
