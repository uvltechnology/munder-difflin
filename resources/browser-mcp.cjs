#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),readline=require('node:readline');
const MAX=8*1024*1024;
const cliProvider=process.argv[process.argv.indexOf('--provider')+1];
const providers=new Set(['facebook','instagram','tiktok','youtube']);
function capability(){
 let value;try{if(process.env.AGENT_DIR)value=JSON.parse(fs.readFileSync(path.join(process.env.AGENT_DIR,'.broker'),'utf8'));}catch{}
 value=value||{url:process.env.MD_BROKER_URL,token:process.env.MD_BROKER_TOKEN};
 const url=new URL(value.url);if(url.protocol!=='http:'||url.hostname!=='127.0.0.1'||!url.port||url.username||url.password||url.pathname!=='/'||url.search||url.hash||typeof value.token!=='string'||!value.token)throw Error('Broker unavailable');
 return{url:new URL('/browser/mcp',url),token:value.token};
}
function request(body,provider=cliProvider){return new Promise((resolve,reject)=>{
 if(!providers.has(provider))return reject(Error('Choose a platform-specific Logica MCP server'));
 let cap;try{cap=capability();}catch{return reject(Error('Open Logica and grant this worker browser access'));}
 const bytes=Buffer.from(JSON.stringify({...body,provider}));if(bytes.length>1024*1024)return reject(Error('Request too large'));
 const req=http.request(cap.url,{method:'POST',headers:{authorization:'Bearer '+cap.token,'content-type':'application/json','content-length':bytes.length}},res=>{
  const chunks=[];let size=0;res.on('data',chunk=>{size+=chunk.length;if(size>MAX){res.destroy();reject(Error('Response too large'));return;}chunks.push(chunk);});res.on('error',()=>reject(Error('Broker response stopped')));res.on('end',()=>{if(res.statusCode!==200)return reject(Error('Browser access unavailable; check Logica'));try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));}catch{reject(Error('Invalid broker response'));}});
 });req.on('error',()=>reject(Error('Logica browser connection unavailable')));req.setTimeout(75000,()=>{req.destroy();reject(Error('Browser timed out; verify earlier action before retrying'));});req.end(bytes);
});}
function run(){
 let queue=Promise.resolve();const rl=readline.createInterface({input:process.stdin});
 rl.on('line',line=>{if(Buffer.byteLength(line)>1024*1024){process.exitCode=1;rl.close();return;}let m;try{m=JSON.parse(line);}catch{return;}
  if(m.id===undefined)return;
  queue=queue.then(async()=>{let answer;try{answer=await request(m);}catch{answer={jsonrpc:'2.0',id:m.id,error:{code:-32000,message:'Browser connection unavailable. Check Logica MCP settings. Verify any earlier action before retrying.'}};}process.stdout.write(JSON.stringify(answer)+'\n');});
 });
}
module.exports={capability,request};if(require.main===module)run();
