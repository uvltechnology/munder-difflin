const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const load=require('./load-ts.cjs');
test('report-specific filesystem guard blocks private junctions before returning metadata or content',async(t)=>{
  const {listOfficeReportFiles,readOfficeReportFile}=load('src/main/reportFiles.ts');
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'logica-report-files-'));const links=[];
  t.after(()=>{for(const link of links)try{fs.unlinkSync(link);}catch{}const target=path.resolve(root);assert.equal(path.dirname(target),path.resolve(os.tmpdir()));assert.ok(path.basename(target).startsWith('logica-report-files-'));fs.rmSync(target,{recursive:true,force:true});});
  const notes=path.join(root,'hive','agents','god');fs.mkdirSync(notes,{recursive:true});fs.writeFileSync(path.join(notes,'memory.md'),'private-marker');
  const briefs=path.join(root,'product-briefs');fs.symlinkSync(notes,briefs,'junction');links.push(briefs);
  const listing=await listOfficeReportFiles(root);assert.equal(listing.ok,false);assert.doesNotMatch(JSON.stringify(listing),/private-marker/);
  const read=await readOfficeReportFile(root,'product-briefs/memory.md');assert.equal(read.ok,false);assert.doesNotMatch(JSON.stringify(read),/private-marker/);
  fs.unlinkSync(briefs);links.pop();fs.mkdirSync(briefs);fs.writeFileSync(path.join(briefs,'good.md'),'# Public report');
  fs.symlinkSync(notes,path.join(briefs,'alias'),'junction');links.push(path.join(briefs,'alias'));
  const safe=await listOfficeReportFiles(root);assert.equal(safe.ok,true);assert.deepEqual(safe.entries.map(e=>e.name),['good.md']);
  assert.equal((await readOfficeReportFile(root,'product-briefs/good.md')).ok,true);
  assert.equal((await readOfficeReportFile(root,'product-briefs/alias/memory.md')).ok,false);
});
