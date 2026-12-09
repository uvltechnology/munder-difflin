const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');const load=require('./load-ts.cjs');
const rows=()=>[{id:'main',title:'Main',isMainTask:true,status:'doing',custom:{keep:true}},{id:'child',title:'Employee',parentTaskId:'main',status:'done',assignee:'ian'},{id:'other',title:'Main similar name',status:'todo',secretMetadata:'preserve'}];
test('bags use explicit membership, retain ungrouped legacy work and never use dependencies as parents',()=>{
 const {taskBagModel}=load('src/shared/taskBags.ts');const raw=rows();raw[2].dependsOn=['main'];const model=taskBagModel(raw,[],{});assert.equal(model.bags.length,1);assert.deepEqual(model.bags[0].taskIds,['main','child']);assert.equal(model.ungrouped.length,1);assert.equal(model.ungrouped[0].id,'other');
 const cycle=taskBagModel([{id:'a',parentTaskId:'b'},{id:'b',parentTaskId:'a'}],[],{});assert.equal(cycle.ungrouped.length,2);assert.ok(cycle.warning);
});
test('whole bag edits preserve unrelated fields and reject stale snapshots and external dependencies',()=>{
 const {taskBagRevision,editTaskBag}=load('src/main/taskBagEdits.ts');const raw=rows(),rev=taskBagRevision(raw,'main');
 const next=editTaskBag(raw,'main',rev,{kind:'archive'});assert.ok(next[0].taskBagArchivedAt);assert.ok(next[1].taskBagArchivedAt);assert.deepEqual(next[2],raw[2]);assert.deepEqual(next[0].custom,{keep:true});
 assert.throws(()=>editTaskBag([...raw,{id:'new',parentTaskId:'main'}],'main',rev,{kind:'delete'}),/changed/);
 assert.throws(()=>editTaskBag([...raw,{id:'dep',dependsOn:['child']}],'main',rev,{kind:'delete'}),/depends/);
 assert.deepEqual(editTaskBag(raw,'main',rev,{kind:'delete'}),[raw[2]]);
});
test('durable bag transaction recovers idempotently and refuses conflicting recovery',t=>{
 const {writeBagTransaction,recoverBagTransaction}=load('src/main/taskBagTransaction.ts');const root=fs.mkdtempSync(path.join(os.tmpdir(),'bag-tx-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));const files={live:path.join(root,'live.json'),evidence:path.join(root,'evidence.json')};fs.writeFileSync(files.live,'{"tasks":[]}');fs.writeFileSync(files.evidence,'{}');const journal=path.join(root,'pending.json');
 assert.throws(()=>writeBagTransaction(journal,files,{live:{tasks:[{id:'main'}]},evidence:{main:{report:'kept'}}},key=>{if(key==='live')throw Error('crash');}),/crash/);assert.ok(fs.existsSync(journal));recoverBagTransaction(journal,files);assert.equal(JSON.parse(fs.readFileSync(files.live)).tasks[0].id,'main');assert.equal(fs.existsSync(journal),false);
 assert.throws(()=>writeBagTransaction(journal,files,{live:{tasks:[]},evidence:{}},()=>{throw Error('crash');}));fs.writeFileSync(files.evidence,'{"concurrent":"keep"}');assert.throws(()=>recoverBagTransaction(journal,files),/changed/);assert.equal(JSON.parse(fs.readFileSync(files.evidence)).concurrent,'keep');
});
