const fs=require('node:fs');let continued=false;
const mode=process.env.YOUTUBE_MODE;
const home='https://studio.youtube.com/',target=home+'?approve_browser_access=true',channel=home+'channel/UCtest001';
const notice=`### Page URL: ${home}\n- generic: Improve your experience\n- generic: You are using an unsupported browser or an old browser version that may cause YouTube Studio to be slow or unreliable.\n${mode==='missing'?'':`- link "Skip to YouTube Studio" [ref=e39] [cursor=pointer]:\n  - /url: ${mode==='foreign'?'https://evil.example/':target}`}`;
const dashboard=`### Page URL: ${channel}\n- button "Search"\n- button "Create"\n- generic: Your channel\n- generic: Sample Studio`;
require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
 const m=JSON.parse(line);if(m.id===undefined)return;
 const send=result=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:m.id,result})+'\n');
 if(m.method==='initialize')return send({protocolVersion:'2024-11-05',capabilities:{}});
 if(m.method==='tools/list')return send({tools:['browser_tabs','browser_snapshot','browser_navigate'].map(name=>({name,inputSchema:{type:'object'}}))});
 const {name,arguments:args}=m.params;fs.appendFileSync(process.env.YOUTUBE_EVENTS,JSON.stringify({name,args})+'\n');
 if(name==='browser_navigate'){
  if(mode==='navigation-error')return send({isError:true,content:[{type:'text',text:'Navigation failed'}]});
  continued=args.url===target;
 }
 send({content:[{type:'text',text:name==='browser_tabs'?`- 0: (current) [Studio](${continued?channel:home})`:continued?dashboard:notice}]});
});
