const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),load=require('./load-ts.cjs');
const {setOfficePaths}=load('src/core/paths.ts'),{HiveManager}=load('src/main/hive.ts');
function fixture(t){const home=fs.mkdtempSync(path.join(os.tmpdir(),'office-bag-'));setOfficePaths({userData:()=>path.join(home,'data'),bundled:name=>path.resolve('resources',name)});t.after(()=>{setOfficePaths(null);fs.rmSync(home,{recursive:true,force:true});});const hive=new HiveManager(()=>home);return {home,hive};}
const task=(id,extra={})=>({id,title:id,status:'todo',dependsOn:[],priority:3,createdAt:'2026-12-06T00:00:00Z',...extra});
test('main rejects an empty owner answer without changing the ledger',t=>{const {hive}=fixture(t);hive.addTask(task('q',{status:'blocked',humanQA:[{q:'Decision?',askedAt:'2026-12-06T00:00:00Z'}]}));const actual=hive.tasks().tasks[0],before=JSON.stringify(hive.tasks());const [result]=hive.answerQuestions([{taskId:actual.id,ref:{q:'Decision?'},change:{a:'   ',answeredAt:'2026-12-06T01:00:00Z'}}]);assert.equal(result.ok,false);assert.equal(JSON.stringify(hive.tasks()),before);});
test('group archive/delete covers descendants and keeps saved memory and unrelated task metadata',t=>{
 const {hive,home}=fixture(t);hive.addTask(task('main',{isMainTask:true}));const root=hive.tasks().tasks[0];hive.addTask(task('child',{parentTaskId:root.id,custom:'keep'}));hive.addTask(task('other',{webhook:{tokenHash:'do-not-drop'}}));const memory=path.join(home,'saved-memory.md');fs.writeFileSync(memory,'independent knowledge');
 let bag=hive.taskBagsSnapshot().bags[0];assert.equal(bag.taskIds.length,2);hive.editTaskBag(root.id,bag.revision,{kind:'archive'});bag=hive.taskBagsSnapshot().bags[0];assert.equal(bag.archived,true);hive.editTaskBag(root.id,bag.revision,{kind:'delete'});assert.equal(hive.tasks().tasks.length,1);assert.equal(fs.readFileSync(memory,'utf8'),'independent knowledge');
 hive.writeTasks([...hive.tasks().tasks,root]);assert.equal(hive.tasks().tasks.length,1,'stale writes must not resurrect deleted tasks');
});
test('posting metadata uses whole-task revision and travels with archive/restore/delete',t=>{
 const {hive}=fixture(t);hive.addTask(task('main',{isMainTask:true,custom:'keep'}));let bag=hive.taskBagsSnapshot().bags[0];
 const record={draft:{platforms:['facebook'],accounts:{facebook:'Logica'},media:['a.png'],caption:'Exact',timing:'now'}};
 hive.setTaskBagPosting(bag.id,bag.revision,record);assert.deepEqual(hive.taskBagPosting(bag.id),record);assert.equal(hive.tasks().tasks[0].custom,'keep');
 assert.throws(()=>hive.setTaskBagPosting(bag.id,bag.revision,{}),/changed/);bag=hive.taskBagsSnapshot().bags[0];hive.editTaskBag(bag.id,bag.revision,{kind:'archive'});bag=hive.taskBagsSnapshot().bags[0];assert.deepEqual(hive.taskBagPosting(bag.id),record);assert.throws(()=>hive.setTaskBagPosting(bag.id,bag.revision,{}),/active/);
 hive.editTaskBag(bag.id,bag.revision,{kind:'restore'});bag=hive.taskBagsSnapshot().bags[0];assert.deepEqual(hive.taskBagPosting(bag.id),record);hive.editTaskBag(bag.id,bag.revision,{kind:'delete'});assert.equal(hive.taskBagPosting(bag.id),undefined);
});
