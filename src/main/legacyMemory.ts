import { createHash, randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readOfficeReportFile } from './reportFiles';
import { reportDocumentPaths } from '../shared/officeReports';
import type { TaskBagSnapshot } from '../shared/taskBags';
const digest = (text: string) => createHash('sha256').update(text).digest('hex');
interface Collection { id: string; title: string; savedAt: string; taskIds: string[]; documents: string[]; documentVersions: Record<string, string>; sha256: string; rel: string; complete: boolean }
interface Collections { collections: Collection[] }
function safeFile(root: string, parts: string[]): string {
  let file = realpathSync(root);
  for (let i=0; i<parts.length; i++) {
    file = join(file, parts[i]);
    if (!existsSync(file) && i < parts.length-1) mkdirSync(file);
    if (existsSync(file) && (lstatSync(file).isSymbolicLink() || realpathSync(file) !== file)) throw new Error('Memory transfer cannot use linked files or folders');
  }
  return file;
}
function atomic(file: string, body: string) { const tmp=file+'.'+randomUUID()+'.tmp';writeFileSync(tmp,body,{flag:'wx',mode:0o600});renameSync(tmp,file); }
export function readLegacyMemory(root: string): Collections {
  const file=safeFile(root,['hive','memory-collections','index.json']);
  if (!existsSync(file)) return {collections:[]};
  const value=JSON.parse(readFileSync(file,'utf8')) as Collections;
  if (!Array.isArray(value.collections) || value.collections.some(c=>!c || !/^[a-f0-9]{64}$/.test(c.id) || c.rel!==`hive/memory-collections/${c.id}.md` || !Array.isArray(c.taskIds) || !Array.isArray(c.documents))) throw new Error('Saved memory catalog needs review');
  return {collections:value.collections.filter(c=>{const doc=safeFile(root,['hive','memory-collections',c.id+'.md']);return c.complete && existsSync(doc) && digest(readFileSync(doc,'utf8'))===c.sha256;})};
}
/** Owner-requested transfer. Immutable full source + actual CEO notes precede
 * recoverable task archiving; never hide anything on a queued AI promise. */
export async function transferLegacyMemory(root: string, snapshot: () => TaskBagSnapshot, archive: (ids: string[]) => Promise<void>, shared: string[]) {
  const before=snapshot();if(before.root!==root)throw new Error('Office changed');
  const tasks=before.ungrouped, taskIds=tasks.map(t=>t.id), revisions=JSON.stringify(before.ungroupedRevisions);
  const paths=[...new Set([...shared,...tasks.flatMap(t=>reportDocumentPaths(root,t.report?.output??''))])].sort();
  const documents=[];
  for (const rel of paths) { const doc=await readOfficeReportFile(root,rel);if(!doc.ok)throw new Error(`Source report unavailable: ${rel}. Nothing was hidden.`);documents.push(doc); }
  const content=['# Previous office work saved to memory','Historical source records. Unanswered questions, unapproved prices and unresolved decisions remain unresolved. This transfer is not approval or QA acceptance.',
    ...tasks.map(t=>`## ${t.id}: ${t.title}\n${JSON.stringify(t,null,2)}\n${t.questions.some(q=>!q.a?.trim())?'UNRESOLVED: owner questions still need answers.':''}`),
    ...documents.map(d=>`## Source: ${d.rel}\nSource SHA-256: ${d.version}\n\n${d.content}`)].join('\n\n')+'\n';
  if(Buffer.byteLength(content)>2_000_000)throw new Error('Transfer is too large. Save smaller batches; nothing was hidden.');
  for(const doc of documents){const latest=await readOfficeReportFile(root,doc.rel);if(!latest.ok||latest.version!==doc.version)throw new Error('A report changed. Retry the transfer.');}
  const current=snapshot();if(current.root!==root||JSON.stringify(current.ungroupedRevisions)!==revisions)throw new Error('Tasks changed. Retry the transfer.');
  const id=digest(content), rel=`hive/memory-collections/${id}.md`,file=safeFile(root,['hive','memory-collections',id+'.md']);
  if(existsSync(file)&&readFileSync(file,'utf8')!==content)throw new Error('Memory snapshot conflict');
  if(!existsSync(file))atomic(file,content);
  if(digest(readFileSync(file,'utf8'))!==id)throw new Error('Memory snapshot verification failed');
  const notes=safeFile(root,['hive','agents','god','memory.md']), marker=`<!-- LOGICA_LEGACY_MEMORY ${id} -->`;
  if(!existsSync(notes)||!readFileSync(notes,'utf8').includes(marker))appendFileSync(notes,`\n\n${marker}\nCanonical full source: ${rel}\n\n${content}`,{mode:0o600});
  if(!readFileSync(notes,'utf8').includes(marker))throw new Error('CEO memory save could not be verified');
  await archive(taskIds);
  const collection:Collection={id,title:'Previous office work',savedAt:new Date().toISOString(),taskIds,documents:paths,documentVersions:Object.fromEntries(documents.map(d=>[d.rel,d.version])),sha256:id,rel,complete:true};
  const index=safeFile(root,['hive','memory-collections','index.json']);
  const previous=existsSync(index)?JSON.parse(readFileSync(index,'utf8')) as Collections:{collections:[]};
  if(!Array.isArray(previous.collections))throw new Error('Memory catalog needs review');
  atomic(index,JSON.stringify({collections:[...previous.collections.filter(c=>c.id!==id),collection]},null,2)+'\n');
  return {...collection,content};
}
