let generation=0;
const node=(tag,attrs={},...children)=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else if(k==='disabled')e.disabled=v;else e.setAttribute(k,v);}for(const c of children.flat())if(c!=null)e.append(c instanceof Node?c:document.createTextNode(String(c)));return e;};
export async function mountTikTok(root,{api}){
 const runId=++generation;let status,error='',busy=false;
 const current=()=>root.isConnected&&generation===runId;
 try{status=await api('/api/tiktok/status');}catch(e){if(current())root.replaceChildren(node('p',{class:'notice error',role:'alert'},e.message));return;}
 if(!current())return;
 const field=(label,type,value='',placeholder='')=>{const input=node('input',{type,value,placeholder,autocomplete:'off',maxlength:type==='password'?512:4000});return {input,row:node('label',{},label,input)};};
 async function run(action){if(busy||!current())return;busy=true;root.querySelectorAll('input,button').forEach(e=>e.disabled=true);error='';try{await action();}catch(e){error=e.message;}finally{if(current()){try{status=await api('/api/tiktok/status');}catch(e){error=error||e.message;status={...status,postingReady:false,blocker:'Current posting readiness could not be verified; refresh the connection status.'};}}busy=false;if(current())draw();}}
 const button=(label,action,disabled=false)=>node('button',{type:'button',disabled:busy||disabled,onclick:()=>run(action)},label);
 function draw(){
  root.replaceChildren(node('h2',{},'TikTok · API connection'));
  const labels={'awaiting-app-credentials':'App approval / credentials pending','authorization-required':'Authorize the Logica TikTok account','authorization-expired':'Account authorization expired','authorized':status.postingReady?'Ready for approved TikTok video posts':'Account authorized · verify media & posting','storage-unavailable':'Connection storage needs attention'};
  root.append(node('p',{class:'badge warn'},labels[status.state]??'Setup needs attention'),node('p',{},'Universal Logic Technology Inc. · uvltechnology.com · own account @logicatechnology'),node('p',{class:'notice'},status.blocker));
  if(error)root.append(node('p',{class:'notice error',role:'alert'},error));
  const id=field('Business API App ID','text',status.clientId,'Issued after TikTok approves the app');
  const secret=field('Business API App Secret','password','',status.hasClientSecret?'Saved on server · leave blank to keep':'Enter only in this protected panel');
  const auth=field('TikTok account holder authorization URL','url',status.authorizationUrl,'Copy from My Apps → Basic Information');
  const callback=field('Registered callback URL','text',status.callback);callback.input.readOnly=true;
  const form=node('form',{class:'card',onsubmit:e=>{e.preventDefault();const payload={revision:status.revision,clientId:id.input.value.trim(),clientSecret:secret.input.value,authorizationUrl:auth.input.value.trim()};void run(async()=>{await api('/api/tiktok/config',payload);secret.input.value='';});}},node('h3',{},'Approved app credentials'),id.row,secret.row,auth.row,callback.row,node('p',{class:'muted'},'The Business API app was submitted for TikTok review. App ID and Secret are separate from the older TikTok for Developers draft app. Saving credentials clears an earlier account authorization.'),node('button',{type:'submit',disabled:busy||status.state==='storage-unavailable'},'Save app connection'));
  root.append(form);
  const account=node('section',{class:'card'},node('h3',{},'Account authorization'));
  if(status.account)account.append(node('strong',{},status.account.name+' · @'+status.account.username),node('p',{},'Last verified: '+new Date(status.checkedAt).toLocaleString('en-PH',{timeZone:'Asia/Manila'})+' Manila'));
  account.append(node('p',{},'Sign in to @logicatechnology on TikTok and review the requested permissions. A different account is rejected; tokens stay encrypted on the server.'),button('Authorize Logica on TikTok',async()=>{const result=await api('/api/tiktok/connect',{});if(!current())return;const url=new URL(result.url);if(url.protocol!=='https:'||!['www.tiktok.com','tiktok.com'].includes(url.hostname)||url.username||url.password||url.port||!/^\/v2\/auth\/authorize\/?$/.test(url.pathname))throw Error('Invalid TikTok authorization destination');location.assign(url.href);},!status.hasClientSecret),button('Disconnect server authorization',async()=>{await api('/api/tiktok/disconnect',{});},!status.account));
  const ready=node('section',{class:'card'},node('h3',{},'Posting readiness'),node('p',{},'Media URL: '+status.callback.replace('/oauth/tiktok/callback/','/marketing-media/')),node('ul',{},node('li',{},(status.hasClientSecret?'✓ ':'○ ')+'Approved app credentials saved'),node('li',{},(status.account?'✓ ':'○ ')+'Exact Logica account authorized'),node('li',{},(status.property?.verified?'✓ ':'○ ')+'Media URL ownership verified'),node('li',{},(status.postingReady?'✓ ':'○ ')+'Public video publishing ready')),button('Verify media & posting',async()=>{if(!status.property)await api('/api/tiktok/property/register',{});await api('/api/tiktok/check',{});},!status.account),node('p',{},'TikTok currently supports one MP4 per post. Own-business posts use the Promotional content label. Publishing requires approval of each exact post; the public receipt is checked after publishing.'));
  root.append(account,ready,button('Refresh connection status',async()=>{}));
 }
 draw();
}
