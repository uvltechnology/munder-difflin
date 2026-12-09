const mode=process.env.FIXTURE_MODE||'ok';let active=0,max=0;
const send=x=>process.stdout.write(JSON.stringify(x)+'\n');
let platformTab = 0;
const platformUrls = ['https://www.facebook.com/profile.php?id=123456789', 'https://www.tiktok.com/tiktokstudio'];
const platformSnapshot = () => platformTab === 0
  ? '### Page URL: ' + platformUrls[0] + '\n- heading "Manage Page"\n- link "Sample Brand":\n  - /url: /profile.php?id=123456789\n- link "Business Dashboard"\n- main:\n  - heading "Sample Brand"\n  - button "Edit"'
  : '### Page URL: ' + platformUrls[1] + '\n- link "samplebrand":\n  - /url: /@samplebrand\n- button "Key metrics"';
require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
  const m=JSON.parse(line);if(m.id===undefined)return;
  if(mode==='malformed')return process.stdout.write('not-json\n');
  if(mode==='oversized')return process.stdout.write('x'.repeat(100000)+'\n');
  if(mode==='timeout')return;
  if(m.method==='initialize')return send({jsonrpc:'2.0',id:m.id,result:{protocolVersion:'2024-11-05',capabilities:{tools:{}},serverInfo:{name:'fixture',version:'1'}}});
  if(m.method==='tools/list')return send({jsonrpc:'2.0',id:m.id,result:{tools:['browser_tabs','browser_snapshot','browser_click','browser_navigate','browser_evaluate','browser_network_requests',...(mode==='platforms-leak'?['browser_take_screenshot']:[])].map(name=>({name,inputSchema:{type:'object',properties:{}}}))}});
  if(mode==='exit')return process.exit(1);
  if(mode==='platforms'||mode==='platforms-leak') {
    const name = m.params?.name, args = m.params?.arguments;
    if(mode==='platforms-leak'&&name==='browser_take_screenshot') {
      platformTab=1;
      return send({jsonrpc:'2.0',id:m.id,result:{content:[{type:'image',data:Buffer.from('other platform image').toString('base64'),mimeType:'image/png'}]}});
    }
    if(name==='browser_tabs' && args.action==='select') platformTab=args.index;
    if(name==='browser_navigate') {
      if(args.url==='https://www.facebook.com/me') platformUrls[0]='https://www.facebook.com/personal-user/';
      else platformUrls[platformTab]=args.url;
    }
    const text = name==='browser_tabs' ? platformUrls.map((url,i)=>`- ${i}: ${i===platformTab?'(current) ':''}[Fixture](${url})`).join('\n') : platformSnapshot();
    return send({jsonrpc:'2.0',id:m.id,result:{content:[{type:'text',text}]}});
  }
  active++;max=Math.max(max,active);
  setTimeout(()=>{active--;send({jsonrpc:'2.0',id:m.id,result:mode==='waiting'?{isError:true,content:[{type:'text',text:'Waiting for browser extension connection approval'}]}:{content:[{type:'text',text:m.params.name==='browser_tabs'?'### Open tabs\n- 0: (current) Fixture (https://example.com/)':'### Page URL: https://www.tiktok.com/tiktokstudio\n- link "logicatechnology":\n  - /url: https://www.tiktok.com/@logicatechnology\n- button "Key metrics"'}],maxActive:max}});},Number(process.env.FIXTURE_DELAY||0));
});
