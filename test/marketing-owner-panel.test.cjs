const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
class Element {
 constructor(tag='text',text=''){this.tag=tag;this.children=[];this.attrs={};this.events={};this.value='';this.disabled=false;this.checked=false;this.text=text;this.parent=null;}
 append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
 replaceChildren(...nodes){for(const n of this.children)n.parent=null;this.children=[];this.append(...nodes);}
 setAttribute(k,v){this.attrs[k]=String(v);if(k==='value')this.value=String(v);}
 addEventListener(k,v){this.events[k]=v;}
 get isConnected(){return this.root===true||!!this.parent?.isConnected;}
 get textContent(){return this.text+this.children.map(n=>n.textContent).join('');}
 querySelectorAll(s){const matches=n=>s.split(',').some(q=>q.startsWith('[')?q.slice(1,-1) in n.attrs:n.tag===q);const found=[];for(const n of this.children){if(matches(n))found.push(n);found.push(...n.querySelectorAll(s));}return found;}
 querySelector(s){return this.querySelectorAll(s)[0]??null;}
 event(type){if(!this.disabled)this.events[type]?.({target:this});}
}
const flush=async()=>{for(let i=0;i<40;i++)await Promise.resolve();};
async function fixture({rejectSecond=false,deferSave=false}={}){
 let stored={id:'a'.repeat(24),revision:1,hash:'b'.repeat(64),state:'draft',package:{taskId:'Owner test',caption:'Saved caption',scheduledAt:null,destinations:[{provider:'facebook',accountId:'999',format:'feed'}],media:[]},approval:null,attempts:[]};
 const calls=[];let uploads=0,release;
 const document={createElement:t=>new Element(t),createTextNode:t=>new Element('text',t)},root=new Element('root');root.root=true;
 const api=async(path,body)=>{calls.push({path,body:body&&structuredClone(body)});if(path.includes('/jobs?'))return {jobs:[structuredClone(stored)],nextOffset:null};if(path.endsWith('/status'))return {meta:{state:'verified',facebook:{name:'Logica',id:'999',postingPermission:true}},scopes:[]};if(path.endsWith('/devices'))return {devices:[]};if(path.endsWith('/save')){if(deferSave)await new Promise(r=>release=r);stored={...stored,package:structuredClone(body.package),revision:2,hash:'c'.repeat(64)};return {job:structuredClone(stored)};}if(path.endsWith('/approve'))return {job:structuredClone(stored)};if(path.endsWith('/pair'))return {code:'fixture',expires:1800000000000};throw Error(path);};
 const context={Node:Element,document,location:{hash:'#marketing='+stored.id},structuredClone,URL,Date,fetch:async()=>{uploads++;return Response.json(rejectSecond&&uploads===2?{error:'Second upload rejected'}:{media:{id:String(uploads).repeat(64),mime:'image/jpeg',bytes:100}}, {status:rejectSecond&&uploads===2?400:200});}};
 vm.createContext(context);vm.runInContext(fs.readFileSync('services/messenger-sales/public/marketing.js','utf8').replace('export async function mountMarketing','async function mountMarketing')+';globalThis.mount=mountMarketing;',context);
 await context.mount(root,{api,csrf:'fixture'});await flush();
 const button=label=>root.querySelectorAll('button').find(n=>n.textContent===label);
 const files=()=>root.querySelectorAll('input').find(n=>n.attrs.type==='file');
 return {root,calls,button,files,release:()=>release(),saved:()=>stored,check:()=>root.querySelector('[data-marketing-reviewed]'),approve:()=>root.querySelector('[data-marketing-approve]')};
}
for(const failure of ['size','server'])test('failed second '+failure+' upload leaves preview identical to the saved package',async()=>{
 const x=await fixture({rejectSecond:failure==='server'}),input=x.files();input.files=[{type:'image/jpeg',size:100},{type:'image/jpeg',size:failure==='size'?101*1024*1024:100}];input.event('change');await flush();
 assert.equal(x.root.querySelectorAll('img').length,0);assert.equal(x.saved().package.media.length,0);
 assert.match(x.root.textContent,failure==='size'?/exceeds 100 MiB/:/Second upload rejected/);
 x.check().checked=true;x.check().event('change');assert.equal(x.approve().disabled,false);
});
test('successful batch appears in order and requires saving/reviewing the changed package',async()=>{
 const x=await fixture(),input=x.files();x.check().checked=true;x.check().event('change');input.files=[{type:'image/jpeg',size:100},{type:'image/jpeg',size:100}];input.event('change');await flush();
 assert.equal(x.root.querySelectorAll('img').length,2);assert.equal(x.check().checked,false);assert.equal(x.approve().disabled,true);
 x.button('Save draft for review').event('click');await flush();assert.deepEqual(x.saved().package.media.map(m=>m.id),['1'.repeat(64),'2'.repeat(64)]);
});
test('pending save immediately disables mounted controls and preserves pairing checkbox value',async()=>{
 const x=await fixture({deferSave:true}),caption=x.root.querySelector('textarea');caption.value='First saved edit';caption.event('input');
 const pair=x.root.querySelectorAll('input').filter(n=>n.attrs.type==='checkbox'&&!('data-marketing-reviewed' in n.attrs)).at(-1);pair.checked=true;
 x.button('Save draft for review').event('click');assert.equal(caption.disabled,true);assert.equal(x.root.querySelector('fieldset').disabled,true);
 caption.value='Second unsent edit';caption.event('input');x.button('Save draft for review').event('click');
 assert.equal(x.calls.filter(c=>c.path.endsWith('/save')).length,1);x.release();await flush();assert.equal(x.root.querySelector('textarea').value||x.root.querySelector('textarea').textContent,'First saved edit');
 const pairNow=x.root.querySelectorAll('input').filter(n=>n.attrs.type==='checkbox'&&!('data-marketing-reviewed' in n.attrs)).at(-1);pairNow.checked=true;x.button('Create Marketing pairing code').event('click');await flush();assert.ok(x.calls.find(c=>c.path.endsWith('/pair')).body.scopes.includes('marketing:approve'));
});
