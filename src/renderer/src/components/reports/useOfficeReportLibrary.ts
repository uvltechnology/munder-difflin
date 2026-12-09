import { useEffect, useState } from 'react';
import { loadOfficeReportLibrary, type OfficeReportLibrary } from './reportLibrary';
import { savedWorkCatalog } from './SavedWorkMemory';

export interface ReportLibraryState extends OfficeReportLibrary { loading: boolean; error: string }
export function useOfficeReportLibrary(): ReportLibraryState {
  const [state, setState] = useState<ReportLibraryState>({ root: '', tasks: [], documents: [], taskDocuments: {}, count: 0, warning: '', loading: true, error: '' });
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const config = await window.cth.getConfig();
        if (!config?.harnessHome) throw new Error('Open an office workspace to view reports.');
        const root = config.harnessHome;
        if (alive) setState(previous => previous.root && previous.root !== root
          ? { root, tasks: [], documents: [], taskDocuments: {}, count: 0, warning: '', loading: true, error: '' } : previous);
        const snapshot = await window.cth.officeWorkflow();
        const library = await loadOfficeReportLibrary(root, snapshot, window.cth);
        // A saved source is removed from the task workspace only at its exact
        // saved revision. A later edit appears again for review.
        const saved = await savedWorkCatalog(root);
        const versions = Object.assign({}, ...saved.collections.map(c => c.documentVersions ?? {})) as Record<string,string>;
        const hidden = new Set<string>();
        await Promise.all(library.documents.filter(d => versions[d.rel]).map(async d => { const doc=await window.cth.officeReportRead(root,d.rel);if(doc.ok&&doc.version===versions[d.rel])hidden.add(d.rel); }));
        library.documents = library.documents.filter(d => !hidden.has(d.rel));
        library.count = library.tasks.length + library.documents.length;
        const current = await window.cth.getConfig();
        if (current.harnessHome !== root) return;
        if (alive) setState(previous => {
          const next = { ...library, loading: false, error: '' };
          return JSON.stringify(previous) === JSON.stringify(next) ? previous : next;
        });
      } catch {
        if (alive) setState(previous => ({ ...previous, loading: false, error: 'Reports could not refresh. Previously loaded reports may be out of date; retrying automatically.' }));
      } finally { if (alive) timer = setTimeout(() => { void refresh(); }, 5000); }
    };
    void refresh();
    return () => { alive = false; clearTimeout(timer); };
  }, []);
  return state;
}
