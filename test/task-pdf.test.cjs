const test=require('node:test'),assert=require('node:assert/strict'),load=require('./load-ts.cjs');
const envelope={id:'child',title:'Ideas',employeeName:'Lichty',status:'done',summary:'Five ideas ready',result:'',report:{summary:'Five ideas ready',output:'content-drafts/ideas.md'},review:{summary:'Sumeragi checked the output'},questions:[]};
const snapshot=()=>({root:'D:/Office',bags:[{id:'main',revision:'rev',title:'Sunday <ideas>',state:'done',description:'Draft only',summary:'Consolidated result',verifier:'Sumeragi',envelopes:[envelope]}]});
test('PDF includes the entire accepted task and sources, with inert escaped content',async()=>{
 const {prepareTaskBagPdf}=load('src/main/taskBagPdf.ts');
 const result=await prepareTaskBagPdf('D:/Office','main','rev',undefined,snapshot,async(_root,rel)=>({ok:true,rel,content:'# Full ideas\n\n<script>alert(1)</script>\n\n![remote](https://remote/image.png)',version:'hash'}));
 assert.match(result.html,/Full ideas/);assert.match(result.html,/Sumeragi checked/);assert.match(result.html,/Sunday &lt;ideas&gt;/);assert.doesNotMatch(result.html,/<script|<img|src="https:/i);assert.match(result.html,/Consolidated result/);
});
test('PDF rejects unfinished work, stale tasks, missing sources and changed source revisions',async()=>{
 const {prepareTaskBagPdf}=load('src/main/taskBagPdf.ts'),read=async()=>({ok:true,rel:'content-drafts/ideas.md',content:'Full report',version:'hash'});
 await assert.rejects(()=>prepareTaskBagPdf('D:/Office','main','old',undefined,snapshot,read),/changed/);
 await assert.rejects(()=>prepareTaskBagPdf('D:/Office','main','rev',undefined,()=>({...snapshot(),bags:[{...snapshot().bags[0],state:'working'}]}),read),/completed/);
 await assert.rejects(()=>prepareTaskBagPdf('D:/Office','main','rev',undefined,snapshot,async()=>({ok:false,error:'missing'})),/source/);
 let calls=0;await assert.rejects(()=>prepareTaskBagPdf('D:/Office','main','rev',undefined,snapshot,async()=>({...await read(),version:String(calls++)})),/changed/);
});
test('PDF retains non-document deliverable references, distinct results and handover details',async()=>{
 const {prepareTaskBagPdf}=load('src/main/taskBagPdf.ts');
 const bag=snapshot();bag.bags[0].envelopes=[{...envelope,result:'Detailed handover',report:{...envelope.report,output:'deliverables/brand-kit.zip',nextStep:'Send to printer',blocker:'Owner must approve printing'}}];
 const result=await prepareTaskBagPdf('D:/Office','main','rev',undefined,()=>bag,async()=>{throw Error('Not a document');});
 for(const text of ['deliverables/brand-kit.zip','Detailed handover','Send to printer','Owner must approve printing'])assert.ok(result.html.includes(text),text);
});
test('whole-task PDF keeps the exact posting package with escaped caption and honest receipt status',async()=>{
 const {prepareTaskBagPdf}=load('src/main/taskBagPdf.ts'),data=snapshot();data.bags[0].envelopes=[];data.bags[0].posting={state:'approved',detail:'Approved, not published',draft:{platforms:['facebook'],accounts:{facebook:'Logica'},media:['slides/final.png'],caption:'<script>caption</script>',timing:'now'}};
 const result=await prepareTaskBagPdf('D:/Office','main','rev',undefined,()=>data);assert.match(result.html,/Posting package/);assert.match(result.html,/slides\/final.png/);assert.match(result.html,/&lt;script&gt;caption&lt;\/script&gt;/);assert.match(result.html,/not a published receipt/);assert.doesNotMatch(result.html,/<script>/);
});
