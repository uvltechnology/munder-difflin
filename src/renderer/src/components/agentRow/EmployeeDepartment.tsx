import type { CSSProperties } from 'react';

export function EmployeeDepartment({ department, style }: { department: string; style?: CSSProperties }) {
  return <span data-department={department} title={`Department: ${department}`} style={{
    flexShrink: 0, marginLeft: 'auto', padding: '1px 5px', borderRadius: 4,
    fontSize: 10, lineHeight: '14px', fontWeight: 500,
    color: 'var(--cth-ink-700)', background: 'var(--cth-cream-100)',
    boxShadow: 'inset 0 0 0 1px var(--cth-ink-100)', ...style
  }}>{department}</span>;
}
