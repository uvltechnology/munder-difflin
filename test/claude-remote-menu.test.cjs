const test=require('node:test'),assert=require('node:assert/strict');
const load=require('./load-ts.cjs');
const {PtySubmitter}=load('src/main/ptySubmit.ts');
const {HookProofRecord}=load('src/main/hookProof.ts');
const status=['Remote Control','This session is available in the Claude mobile app and at','https://claude.ai/code/session_example','Disconnect this session','Show QR code','> Continue','up/down to navigate - Enter to select - Esc to close'];
function fixture(screen=status,safe=true){
 let now=1000,menu=true;const writes=[],proof=new HookProofRecord(()=>now);
 proof.note('ceo','SessionStart');
 const request={ptyId:'pty',agentId:'ceo',provider:'claude',source:'queue',text:'Read the current owner instruction',idle:true};
 const submitter=new PtySubmitter({now:()=>now,sleep:async ms=>{now+=ms},info:()=>({pid:123,cols:80,rows:24,hasOutput:true,startedAt:1}),
  probe:async()=>({safe,pooled:true,lines:menu?screen:['\u2500'.repeat(70),'> ','\u2500'.repeat(70)]}),proof,claudeVersion:async()=>null,log:()=>{},
  write:(_id,data)=>{writes.push(data);if(data==='\x1b')menu=false;else if(data==='\r'||data==='\x1b[13u')proof.note('ceo','UserPromptSubmit',request.text);return{ok:true}}});
 return{submitter,writes,request};
}
test('queued Claude instruction closes only its existing Remote Control status panel with the new footer',async()=>{
 const f=fixture();const result=await f.submitter.submit(f.request);
 assert.equal(result.outcome,'submitted');
 assert.equal(f.writes[0],'\x1b');
 assert.equal(f.writes.filter(x=>x==='\x1b').length,1);
 assert.equal(f.writes.filter(x=>x.includes(f.request.text)).length,1);
});
for(const [name,screen,safe]of[
 ['Shell security prompt',['CRITICAL SECURITY WARNING: Untrusted Command Flags Detected','Allow execution of Shell?','1. Allow once','Esc to close'],true],
 ['Remote Control permission prompt',['Remote Control','Allow this client to access the session?','Allow once','Esc to close'],true],
 ['permission over the status panel',[...status.slice(0,-1),'Do you want to allow this client?','Allow once',status.at(-1)],true],
 ['Shell approval after status text',[...status.slice(0,-1),'CRITICAL SECURITY WARNING: Untrusted Command Flags Detected','Allow execution of [Shell]?','1. Allow once',status.at(-1)],true],
 ['status panel being used by the owner',status,false]
])test('queue never dismisses '+name,async()=>{
 const f=fixture(screen,safe);await assert.rejects(f.submitter.submit(f.request));assert.deepEqual(f.writes,[]);
});
