/** Fixed capability tool: employees cannot grant credentials or approve drafts. */
export const MD_MARKETING_SCRIPT=String.raw`#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
(async()=>{
 const args=process.argv.slice(2).filter(a=>a!=='--json'),action=args[0]||'status';
 if(action==='--help'){process.stdout.write('md-marketing status | list | get ID | draft PACKAGE.json | execute ID REVISION | reconcile ID REVISION\nFB/IG use Meta API; authorized TikTok video posts use Business API on the Logica server. TikTok needs tiktokDisclosure: own-business. Draft never approves or publishes. Owner approval is required in the Marketing panel.\n');return;}
 if(!['status','list','get','draft','execute','reconcile'].includes(action))throw Error('Unsupported action. Employees cannot approve posts.');
 let cap;try{if(process.env.AGENT_DIR)cap=JSON.parse(fs.readFileSync(path.join(process.env.AGENT_DIR,'.broker'),'utf8'));}catch{}
 cap=cap||{url:process.env.MD_BROKER_URL,token:process.env.MD_BROKER_TOKEN};const u=new URL(cap.url);
 if(u.protocol!=='http:'||!['127.0.0.1','localhost','[::1]'].includes(u.hostname)||!u.port||u.username||u.password||u.pathname!=='/'||u.search||u.hash||typeof cap.token!=='string'||!cap.token)throw Error('Open Logica; current worker capability is unavailable.');
 let input={};if(action==='draft'){if(args.length!==2)throw Error('Use draft PACKAGE.json');const stat=fs.lstatSync(args[1]);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>262144)throw Error('Use a small regular JSON package file');input=JSON.parse(fs.readFileSync(args[1],'utf8'));}
 else if(['get','execute','reconcile'].includes(action)){if(!/^[a-f0-9]{24}$/.test(args[1]||''))throw Error('Use the exact server post ID');input={id:args[1]};if(action!=='get'){input.revision=Number(args[2]);if(!Number.isSafeInteger(input.revision)||input.revision<1)throw Error('Use the exact post revision');}}
 const body=['status','list'].includes(action)?null:JSON.stringify(input);
 await new Promise((resolve,reject)=>{const req=http.request({hostname:u.hostname,port:u.port,path:'/marketing/'+action,method:body?'POST':'GET',timeout:600000,headers:{'x-md-broker-token':cap.token,...(body?{'content-type':'application/json','content-length':Buffer.byteLength(body)}:{})}},res=>{const chunks=[];let size=0;res.on('data',c=>{size+=c.length;if(size>10*1024*1024)res.destroy();else chunks.push(c);});res.on('error',()=>reject(Error('Marketing response interrupted')));res.on('end',()=>{try{const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(res.statusCode!==200)throw Error(data.error||'Marketing request failed');process.stdout.write(JSON.stringify(data,null,2)+'\n');resolve();}catch(e){reject(e);}});});req.on('error',()=>reject(Error('Marketing broker unavailable; open Logica and retry status.')));req.on('timeout',()=>req.destroy());req.end(body);});
})().catch(e=>{process.stderr.write('md-marketing: '+e.message+'\n');process.exitCode=1;});
`;
