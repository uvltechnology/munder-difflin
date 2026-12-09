import type { TaskBagSnapshot } from '../shared/taskBags';
import { reportDocumentPaths } from '../shared/officeReports';
import { readOfficeReportFile } from './reportFiles';

const escape = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const inline = (s: string) => escape(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>');
/** Deliberately limited print formatting: no raw HTML, images, scripts or
 * external resources from report content can run in the print window. */
function markdown(source: string): string {
  const lines = source.replace(/\r\n/g, '\n').split('\n'), out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.includes('|') && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1] ?? '')) {
      const cells = (value: string, tag: string) => '<tr>' + value.replace(/^\s*\||\|\s*$/g, '').split('|').map(c => `<${tag}>${inline(c.trim())}</${tag}>`).join('') + '</tr>';
      let table = '<table><thead>' + cells(line, 'th') + '</thead><tbody>'; i++;
      while (lines[i + 1]?.includes('|')) table += cells(lines[++i], 'td');
      out.push(table + '</tbody></table>'); continue;
    }
    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (heading) { const level = Math.min(heading[1].length + 1, 6); out.push(`<h${level}>${inline(heading[2])}</h${level}>`); }
    else if (/^\s*[-*]\s+/.test(line)) out.push(`<p class="bullet">• ${inline(line.replace(/^\s*[-*]\s+/, ''))}</p>`);
    else if (/^\s*---+\s*$/.test(line)) out.push('<hr>');
    else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
  }
  return out.join('\n');
}

export async function prepareTaskBagPdf(root: string, id: string, revision: string, envelopeId: string | undefined,
  snapshot: () => TaskBagSnapshot, read = readOfficeReportFile) {
  const current = () => { const view = snapshot(), bag = view.bags.find(b => b.id === id); if (view.root !== root || !bag || bag.revision !== revision) throw new Error('Task changed. Review the latest report before downloading.'); return bag; };
  const bag = current(), target = envelopeId ? bag.envelopes.find(e => e.id === envelopeId) : undefined;
  if (envelopeId ? !target || target.status !== 'done' : bag.state !== 'done') throw new Error('Download is available for completed, verified work.');
  const envelopes = target ? [target] : bag.envelopes;
  const paths = [...new Set(envelopes.flatMap(e => reportDocumentPaths(root, e.report?.output ?? '')))];
  const docs: Array<{ rel: string; content: string; version: string }> = [];
  for (const rel of paths) { const doc = await read(root, rel); if (!doc.ok) throw new Error('A source report could not be read. Nothing was exported.'); docs.push(doc); }
  if (docs.reduce((size, d) => size + Buffer.byteLength(d.content), 0) > 4_000_000) throw new Error('This task is too large for one PDF. Download the completed reports individually.');
  for (const doc of docs) { const again = await read(root, doc.rel); if (!again.ok || again.version !== doc.version) throw new Error('A source report changed. Download the latest version again.'); }
  current();
  const title = target?.title ?? bag.title, at = new Date().toISOString();
  const body = `<header><p class="brand">LOGICA VIRTUAL OFFICE · COMPLETED WORK</p><h1>${escape(title)}</h1><p>${escape(id)}${target ? ' / ' + escape(target.id) : ''} · Verifier: ${escape(bag.verifier)}</p><p class="muted">Exported ${escape(at)} · Revision ${escape(revision)}</p></header>`
    + `<h2>Goal</h2>${markdown(bag.description)}<h2>Consolidated summary</h2>${markdown(bag.summary || 'No separate consolidated summary was recorded.')}`
    + (!target && bag.posting ? `<h2>Posting package</h2><pre style="white-space:pre-wrap;overflow-wrap:anywhere">${escape(JSON.stringify(bag.posting, null, 2))}</pre><p>Approval or assignment is not a published receipt. Media paths are references; original binary media is not embedded.</p>` : '')
    + envelopes.filter(e => e.id !== id || e.report || e.result || e.questions.length).map(e => `<section><h2>${escape(e.employeeName)} · ${escape(e.title)}</h2><p class="muted">${escape(e.id)} · ${escape(e.status)}</p>${markdown(e.summary)}${e.result && e.result !== e.summary ? `<h3>Detailed result</h3>${markdown(e.result)}` : ''}${e.report?.output ? `<h3>Deliverables</h3><p>${inline(e.report.output)}</p><p class="muted">Readable local text reports are included below. Other deliverables are listed as references; their binary contents are not embedded.</p>` : ''}${e.report?.blocker ? `<h3>Blocker</h3>${markdown(e.report.blocker)}` : ''}${e.report?.nextStep ? `<h3>Next step</h3>${markdown(e.report.nextStep)}` : ''}${e.review ? `<h3>Verifier report</h3>${markdown(e.review.summary)}` : ''}${e.questions.map(q => `<h3>Question</h3>${markdown(q.q)}<p><strong>Owner answer:</strong> ${inline(q.a?.trim() || (q.dismissedAt ? 'Dismissed; no approval was given.' : 'No answer recorded.'))}</p>`).join('')}</section>`).join('')
    + docs.map(d => `<section class="source"><h2>Full report · ${escape(d.rel)}</h2>${markdown(d.content)}</section>`).join('');
  return { title, html: `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${escape(title)}</title><style>@page{size:A4;margin:18mm}body{font:11pt/1.55 Arial,sans-serif;color:#252039}h1{font-size:23pt}h2{font-size:16pt;margin-top:24px}h3{font-size:12pt}h1,h2,h3{break-after:avoid}p{margin:7px 0;overflow-wrap:anywhere}.brand{font-size:9pt;color:#675194;letter-spacing:1px}.muted{font-size:9pt;color:#615c70;overflow-wrap:anywhere}header{border-bottom:2px solid #8056bc;padding-bottom:14px}table{border-collapse:collapse;width:100%;font-size:9pt}th,td{border:1px solid #c9c1d6;padding:7px;vertical-align:top;overflow-wrap:anywhere}thead{display:table-header-group}tr{break-inside:avoid}code{font-size:9pt;background:#f1edf6;overflow-wrap:anywhere}.bullet{padding-left:12px}.source{break-before:page}hr{border:0;border-top:1px solid #d5cce2}</style></head><body>${body}</body></html>` };
}
