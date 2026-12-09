import { useEffect, useState } from 'react';
import { MarkdownPreview } from '@/markdown/MarkdownPreview';
export interface SavedWorkCatalog { collections: Array<{ id: string; title: string; savedAt: string; taskIds: string[]; documents: string[]; documentVersions?: Record<string,string>; rel: string; complete: boolean }> }
export async function savedWorkCatalog(root: string): Promise<SavedWorkCatalog> {
  const read=await window.cth.readFile(root,'hive/memory-collections/index.json');
  if(!read.ok)return {collections:[]};
  const value=JSON.parse(read.content) as SavedWorkCatalog;
  if(!Array.isArray(value.collections))throw new Error('Saved memory catalog could not be read.');
  return {collections:value.collections.filter(c=>c?.complete===true&&/^[a-f0-9]{64}$/.test(c.id)&&c.rel===`hive/memory-collections/${c.id}.md`&&Array.isArray(c.taskIds)&&Array.isArray(c.documents))};
}
export function SavedWorkMemory() {
  const [root,setRoot]=useState(''),[catalog,setCatalog]=useState<SavedWorkCatalog>({collections:[]}),[content,setContent]=useState(''),[error,setError]=useState('');
  useEffect(()=>{let alive=true;void window.cth.getConfig().then(async config=>{if(!config.harnessHome)return;const value=await savedWorkCatalog(config.harnessHome);if(alive){setRoot(config.harnessHome);setCatalog(value);}}).catch(()=>{if(alive)setError('Saved work could not be loaded.');});return()=>{alive=false;};},[]);
  if(!catalog.collections.length&&!error)return null;
  return <section style={{padding:14,borderBottom:'1px solid var(--cth-ink-300)'}} aria-label="Work saved to memory"><h3>Work saved to memory</h3><p>Full historical reports and source documents. Unanswered decisions remain unresolved. Task deletion does not delete this memory.</p>{catalog.collections.map(c=><button key={c.id} onClick={()=>{void window.cth.readFile(root,c.rel).then(result=>{if(result.ok){setContent(result.content);setError('');}else setError('This saved source could not be read.');});}}>{c.title} · {c.taskIds.length} tasks · {c.documents.length} sources</button>)}{error&&<p role="alert">{error}</p>}{content&&<details open><summary>Saved reports and sources</summary><MarkdownPreview source={content} variant="card" /></details>}</section>;
}
