const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), os=require('node:os'), path=require('node:path'), load=require('./load-ts.cjs');
const {setOfficePaths}=load('src/core/paths.ts'), {HiveManager}=load('src/main/hive.ts');
function fixture(t){const home=fs.mkdtempSync(path.join(os.tmpdir(),'task-flow-'));setOfficePaths({userData:()=>path.join(home,'data'),bundled:n=>path.resolve('resources',n)});t.after(()=>{setOfficePaths(null);fs.rmSync(home,{recursive:true,force:true});});return {home,hive:new HiveManager(()=>home)};}
const task=(id,extra={})=>({id,title:'Sunday ideas',description:'Draft only. Owner reviews before publishing.',workflow:'logica',assignee:'lichty',status:'todo',dependsOn:[],priority:3,createdAt:'2026-12-06T00:00:00Z',...extra});
test('a new delegated task is inside an active main task immediately, with its original ID and fields',t=>{
 const {hive}=fixture(t);hive.addTask(task('draft'));const rows=hive.tasks().tasks,child=rows.find(t=>t.alias==='draft');
 const snap=hive.taskBagsSnapshot();assert.equal(snap.bags.length,1);assert.equal(snap.ungrouped.length,0);assert.equal(snap.bags[0].archived,false);assert.ok(snap.bags[0].taskIds.includes(child.id));assert.equal(child.description,task('').description);
 hive.patchTask(child.id,{status:'done'});assert.equal(hive.taskBagsSnapshot().bags[0].state,'verifying','raw done is not verified acceptance');
});
test('agent-written assignments are repaired once; explicit work groups together and saved legacy work stays hidden',t=>{
 const {hive,home}=fixture(t);hive.addTask(task('seed',{workflow:undefined}));const file=path.join(home,'hive/tasks.json');let ledger=JSON.parse(fs.readFileSync(file));
 ledger.tasks.push(task('LVO-25',{work:'sunday'}),task('LVO-26',{work:'sunday'}),task('LVO-24',{legacyMemoryArchivedAt:'2026-12-06T00:00:00Z'}));fs.writeFileSync(file,JSON.stringify(ledger));
 hive.keyAgentTasks();let snap=hive.taskBagsSnapshot();assert.equal(snap.bags.length,1);assert.equal(snap.bags[0].envelopes.filter(e=>e.id!==snap.bags[0].id).length,2);const before=fs.readFileSync(file,'utf8');hive.keyAgentTasks();assert.equal(fs.readFileSync(file,'utf8'),before);assert.equal(hive.tasks().tasks.find(t=>t.id==='LVO-24').parentTaskId,undefined);
});
test('an explicit parent is preserved and unrelated work never joins another main task',t=>{
 const {hive}=fixture(t);hive.addTask(task('main',{isMainTask:true,assignee:'god'}));const main=hive.tasks().tasks[0];hive.addTask(task('child',{parentTaskId:main.id}));hive.addTask(task('other'));const snap=hive.taskBagsSnapshot();assert.equal(snap.bags.length,2);assert.equal(snap.bags.find(b=>b.id===main.id).taskIds.length,2);
});
test('main progress distinguishes manager review, blocked work, and accepted completion',()=>{
 const {taskBagModel}=load('src/shared/taskBags.ts');const raw=[task('main',{isMainTask:true,workflow:undefined,assignee:'god'}),task('child',{parentTaskId:'main',status:'done'})];
 const report={id:'child',state:'done',report:{messageId:'r',summary:'Five ideas ready',output:'reports/ideas.md'},review:{messageId:'v',summary:'Accepted'}};
 let bag=taskBagModel(raw,[report]).bags[0];assert.equal(bag.state,'done');assert.equal(bag.accepted,1);assert.match(bag.summary,/Five ideas ready/);
 bag=taskBagModel(raw,[{...report,state:'for_review'}]).bags[0];assert.equal(bag.state,'verifying');
 bag=taskBagModel(raw.map(t=>t.id==='child'?{...t,status:'blocked'}:t),[{...report,state:'blocked'}]).bags[0];assert.equal(bag.state,'blocked');
});
test('snapshot recovers an interrupted bag transaction before normalizing assignments',t=>{
 const {hive}=fixture(t);hive.ensureHive();const files=hive.taskBagFiles(),journal=files.evidence.replace(/\.json$/,'.bag-transaction.json');
 const {writeBagTransaction}=load('src/main/taskBagTransaction.ts');
 assert.throws(()=>writeBagTransaction(journal,files,{live:{tasks:[task('LVO-25')]},archive:{tasks:[]}},key=>{if(key==='live')throw Error('interrupted');}),/interrupted/);
 assert.equal(hive.taskBagsSnapshot().bags.length,1);assert.equal(fs.existsSync(journal),false);
});
test('independent housekeeping never archives part of a main task with active work',t=>{
 const {hive}=fixture(t),{planSweep,TASK_HYGIENE_DEFAULTS,DAY_MS}=load('src/shared/taskHygiene.ts');hive.addTask(task('work',{status:'doing'}));
 const tasks=hive.tasks().tasks,plan=planSweep(tasks,TASK_HYGIENE_DEFAULTS,Date.now()+22*DAY_MS);assert.equal(plan.archive.length,0);assert.equal(plan.stale.length,0);
});
test('question count uses the same actionable-card rule as the answer form',()=>{
 const {taskBagModel}=load('src/shared/taskBags.ts'),{waitsOnHuman}=load('src/shared/humanAsk.ts');
 const raw=[task('main',{isMainTask:true,assignee:'god'}),task('a',{parentTaskId:'main',status:'done',humanQA:[{q:'historical'}]}),task('b',{parentTaskId:'main',humanQA:[{q:'one'},{q:'two'}]})];
 const bag=taskBagModel(raw,[]).bags[0];assert.equal(bag.envelopes.filter(e=>e.needsAnswer).length,raw.filter(waitsOnHuman).length);assert.equal(bag.envelopes.find(e=>e.id==='a').needsAnswer,false);
});
