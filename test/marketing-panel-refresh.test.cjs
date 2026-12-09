const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react');
const {renderToStaticMarkup}=require('react-dom/server'),load=require('./load-ts.cjs');
const status={meta:{state:'verified',checkedAt:1234,facebook:{id:'999',name:'Logica',postingPermission:true},instagram:null},scopes:['marketing:read','marketing:draft','marketing:execute'],serverNow:1234};
const history={jobs:[{id:'a'.repeat(24),revision:1,hash:'b'.repeat(64),state:'published',package:{taskId:'Existing published post',caption:'Saved caption',scheduledAt:null,media:[],destinations:[]},attempts:[]}],nextOffset:null};
const settle=()=>new Promise(setImmediate),deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
function fixture(t){
 const slots=[],effects=[];let cursor=0,mounted=false,tree,poll,cleanups=[],failure=null,nextRead=null,reads=0,writes=0;
 const previous=global.window;global.window={cth:{marketingStatus:async()=>status,marketingList:()=>{reads++;const next=nextRead;nextRead=null;return next??(failure?Promise.reject(failure):Promise.resolve(history));},marketingSave:async()=>{writes++;throw Error('Draft revision changed; reload');}}};
 const source=fs.readFileSync(path.resolve('src/renderer/src/components/marketing/MarketingPanel.tsx'),'utf8');
 const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,mod={exports:{}};
 const useState=initial=>{const index=cursor++;if(index>=slots.length)slots[index]=typeof initial==='function'?initial():initial;return [slots[index],value=>{slots[index]=typeof value==='function'?value(slots[index]):value;}];};
 const localRequire=request=>request==='react'?{...React,useState,useRef:initial=>useState(()=>({current:initial}))[0],useEffect:effect=>{if(!mounted)effects.push(effect);}}:request.endsWith('.css')?{}:request.endsWith('useSalesInbox')?{useSalesInbox:()=>({status:{meta:status.meta}})}:request.startsWith('@shared/')?load('src/shared/'+request.slice(8)+'.ts'):require(request);
 new Function('module','exports','require','setInterval','clearInterval','document',output)(mod,mod.exports,localRequire,fn=>{poll=fn;return 1;},()=>{},{hidden:false});
 const render=()=>{cursor=0;tree=mod.exports.MarketingPanel();return renderToStaticMarkup(tree);};render();mounted=true;cleanups=effects.map(e=>e());
 const text=v=>Array.isArray(v)?v.map(text).join(''):React.isValidElement(v)?text(v.props.children):v==null||typeof v==='boolean'?'':String(v);
 const find=(predicate)=>{let result;const walk=v=>{if(Array.isArray(v))return v.forEach(walk);if(!React.isValidElement(v))return;if(predicate(v))result=v;walk(v.props.children);};walk(tree);assert(result,'Expected actual rendered control');return result;};
 t.after(()=>{for(const cleanup of cleanups)cleanup?.();global.window=previous;});
 return {render,poll:async()=>{poll();await settle();return render();},fail:e=>failure=e,next:p=>nextRead=p,button:label=>find(e=>e.type==='button'&&text(e.props.children)===label),field:label=>find(e=>e.type==='label'&&text(e.props.children).startsWith(label)).props.children,find,get reads(){return reads;},get writes(){return writes;}};
}
test('a recovered background refresh clears its warning and preserves draft and last posts',async t=>{
 const f=fixture(t);await settle();f.render();f.find(e=>e.type==='textarea').props.onChange({target:{value:'Keep my unsaved caption'}});f.render();
 f.fail(Error("Error invoking remote method 'marketing:list': TypeError: fetch failed"));let html=await f.poll();assert.match(html,/Existing published post/);assert.match(html,/Keep my unsaved caption/);
 f.fail(null);html=await f.poll();assert.doesNotMatch(html,/fetch failed|role="alert"/);assert.match(html,/Existing published post/);assert.match(html,/Keep my unsaved caption/);assert.equal(f.writes,0);
});
test('initial checking and temporary offline state do not ask for another pairing token',async t=>{
 const f=fixture(t);assert.doesNotMatch(f.render(),/Connect Marketing on this desktop/);await settle();f.render();f.fail(Error('fetch failed'));const html=await f.poll();assert.match(html,/Cannot reach Marketing server/);assert.doesNotMatch(html,/TypeError|marketing:list|Connect Marketing on this desktop/);
});
test('a late failed request cannot replace a newer successful refresh',async t=>{
 const f=fixture(t);await settle();f.render();const old=deferred();f.next(old.promise);await f.poll();await f.poll();old.reject(Error('fetch failed'));await settle();assert.doesNotMatch(f.render(),/fetch failed|role="alert"/);
});
test('successful polling keeps an unresolved action error visible',async t=>{
 const f=fixture(t);await settle();f.render();f.find(e=>e.type==='input'&&e.props.maxLength===160).props.onChange({target:{value:'Current task'}});f.render();f.find(e=>e.type==='textarea').props.onChange({target:{value:'Draft caption'}});f.render();f.find(e=>e.type==='label'&&e.props.children?.[1]==='facebook').props.children[0].props.onChange({target:{checked:true}});f.render();
 const save=f.button('Save draft for review');assert.equal(save.props.disabled,false);save.props.onClick();await settle();assert.match(f.render(),/Draft revision changed/);await f.poll();assert.match(f.render(),/Draft revision changed/);assert.equal(f.writes,1);
});
test('actual expired pairing shows reconnection controls and successful recovery hides them',async t=>{
 const f=fixture(t);await settle();f.render();f.fail(Error("Error invoking remote method 'marketing:list': Error: Marketing device expired or not paired; open the protected server to reconnect"));assert.match(await f.poll(),/Connect Marketing on this desktop/);f.fail(null);assert.doesNotMatch(await f.poll(),/Connect Marketing on this desktop|role="alert"/);
});
