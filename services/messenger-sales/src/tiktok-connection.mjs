import {createCipheriv,createDecipheriv,createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync,renameSync,chmodSync} from 'node:fs';
import {join} from 'node:path';

const hash=value=>createHash('sha256').update(value).digest('hex');
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const nonce=()=>randomBytes(32).toString('hex');
const account='logicatechnology';
const requiredScopes=['user.info.basic','user.info.username','video.publish'];
const scopes=value=>typeof value==='string'?value.split(',').map(x=>x.trim()).filter(Boolean):[];
function error(message,status=400){const e=new Error(message);e.status=status;return e;}
export class TikTokConnection {
 constructor({dir,store,origin,fetcher=fetch,now=Date.now,publisherReady=false}){
  Object.assign(this,{dir,store,origin,fetcher,now,publisherReady});this.file=join(dir,'tiktok-secrets.json');this.keyFile=join(dir,'tiktok-secrets.key');this.refreshing=null;this.propertyWork=null;
  this.callback=origin+'/oauth/tiktok/callback/';this.data={revision:0};
  store.db.exec('CREATE TABLE IF NOT EXISTS tiktok_oauth_states(hash TEXT PRIMARY KEY,browser_hash TEXT NOT NULL,revision INTEGER NOT NULL,expires INTEGER NOT NULL)');
  if(existsSync(this.file)){
   try{const key=readFileSync(this.keyFile),sealed=JSON.parse(readFileSync(this.file,'utf8'));const decipher=createDecipheriv('aes-256-gcm',key,Buffer.from(sealed.nonce,'hex'));decipher.setAuthTag(Buffer.from(sealed.tag,'hex'));this.data=JSON.parse(Buffer.concat([decipher.update(Buffer.from(sealed.data,'base64')),decipher.final()]));}
   catch{this.storageError=true;this.data={revision:0};}
  }
 }
 save(data){
  if(this.storageError)throw error('TikTok storage needs recovery; preserve the credential files and matching key',409);
  if(!existsSync(this.keyFile))writeFileSync(this.keyFile,randomBytes(32),{mode:0o600,flag:'wx'});
  const key=readFileSync(this.keyFile),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
  const encrypted=Buffer.concat([cipher.update(JSON.stringify(data),'utf8'),cipher.final()]);
  const temp=this.file+'.'+nonce()+'.tmp';writeFileSync(temp,JSON.stringify({nonce:iv.toString('hex'),tag:cipher.getAuthTag().toString('hex'),data:encrypted.toString('base64')}),{mode:0o600,flag:'wx'});
  renameSync(temp,this.file);chmodSync(this.file,0o600);chmodSync(this.keyFile,0o600);this.data=data;
 }
 configure(input){
  if(this.storageError)throw error('TikTok storage needs recovery; preserve the credential files and matching key',409);
  const c=this.data;if(input?.revision!==c.revision)throw error('TikTok settings changed; refresh before saving',409);
  const clientId=input.clientId,clientSecret=input.clientSecret||c.clientSecret;
  if(typeof clientId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(clientId)||typeof clientSecret!=='string'||clientSecret.length<8||clientSecret.length>512)throw error('Use the approved Business API App ID and Secret');
  let u;try{u=new URL(input.authorizationUrl);}catch{throw error('Copy the TikTok account holder authorization URL from the approved app');}
  if(u.protocol!=='https:'||!['www.tiktok.com','tiktok.com'].includes(u.hostname)||u.port||u.username||u.password||u.hash||!/^\/v2\/auth\/authorize\/?$/.test(u.pathname)
   ||u.searchParams.getAll('client_key').length!==1||u.searchParams.get('client_key')!==clientId||u.searchParams.getAll('redirect_uri').length!==1||u.searchParams.get('redirect_uri')!==this.callback
   ||u.searchParams.get('response_type')!=='code'||[...u.searchParams.keys()].some(k=>!['client_key','redirect_uri','response_type','scope','disable_auto_auth'].includes(k)))throw error('Authorization URL must belong to this approved TikTok app and exact HTTPS callback');
  const wanted=scopes(u.searchParams.get('scope'));if(requiredScopes.some(s=>!wanted.includes(s)))throw error('Account authorization needs basic profile, username and video.publish permissions');
  this.save({revision:c.revision+1,clientId,clientSecret,authorizationUrl:u.href});this.clearStates();return this.view();
 }
 view(){const c=this.data,authorized=!!c.token&&c.token.refreshExpiresAt>this.now(),postingReady=!!(this.publisherReady&&authorized&&c.token.scope.includes('video.list')&&c.property?.verified&&c.capability?.canPublishPublic);return {revision:c.revision,state:this.storageError?'storage-unavailable':!c.clientId?'awaiting-app-credentials':!c.token?'authorization-required':c.token.refreshExpiresAt<=this.now()?'authorization-expired':'authorized',
  company:'Universal Logic Technology Inc.',expectedAccount:'@'+account,callback:this.callback,clientId:c.clientId??'',hasClientSecret:!!c.clientSecret,authorizationUrl:c.authorizationUrl??'',
  account:c.token?{id:c.token.openId,username:c.token.username,name:c.token.name}:null,checkedAt:c.token?Math.max(c.token.checkedAt,c.capability?.canPublishPublic?c.capability.checkedAt:0):null,expiresAt:c.token?.expiresAt??null,
  property:c.property?{url:c.property.url,verified:c.property.verified===true,checkedAt:c.property.checkedAt??null}:null,
  capability:c.capability?{canPublishPublic:c.capability.canPublishPublic,checkedAt:c.capability.checkedAt,maxDuration:c.capability.maxDuration}:null,
  postingReady,blocker:postingReady?'Ready for an exact owner-approved MP4 post; no test publication is automatic.':'Account authorization, video.list permission, media URL ownership and public-post readiness must be verified before posting.'};}
 fingerprint(){const c=this.data;return hash(JSON.stringify([c.clientId,c.clientSecret,c.token?.openId,c.token?c.grantId??'legacy':null]));}
 proof(path){const p=this.data.property;return p&&path==='/marketing-media/'+p.fileName?p.signature:null;}
 async propertyAction(register){
  if(this.propertyWork)return this.propertyWork;
  const run=async()=>{
   const c={...this.data};if(this.storageError||!c.clientId||!c.clientSecret)throw error('Save the approved TikTok app credentials first',409);
   if(!register&&!c.property)throw error('Register the Logica media URL before verification',409);
   const meta={url:this.origin+'/marketing-media/',property_type:2};
   const response=await this.request('business/property/'+(register?'add/':'verify/'),{app_id:c.clientId,secret:c.clientSecret,url_property_meta:meta});
   const p=response.url_property_info;
   if(!p||p.url!==meta.url||p.property_type!==2||!Number.isInteger(p.property_status)||![0,1,2].includes(p.property_status)||typeof p.file_name!=='string'||!/^[-_A-Za-z0-9]{1,180}\.txt$/.test(p.file_name)||typeof p.signature!=='string'||! /^[\x20-\x7e]{1,2000}$/.test(p.signature))throw error('TikTok returned an invalid media URL proof; no URL property was saved');
   if(this.data.revision!==c.revision)throw error('TikTok connection changed during URL verification; check again',409);
   this.save({...c,revision:c.revision+1,property:{url:meta.url,fileName:p.file_name,signature:p.signature,verified:!register&&p.property_status===1,checkedAt:this.now()}});return this.view();
  };
  this.propertyWork=run().finally(()=>{this.propertyWork=null;});return this.propertyWork;
 }
 checkReadiness(){
  if(this.readinessWork)return this.readinessWork;const binding=this.fingerprint();
  const run=async()=>{try{
  const token=await this.credentials();
  const profile=await this.request('business/get/?'+new URLSearchParams({business_id:token.openId,fields:JSON.stringify(['username','display_name'])}),null,token.accessToken);
  if(profile.username?.toLowerCase()!==account)throw error('TikTok account identity changed; posting is blocked',409);
  if(!token.scope.includes('video.list'))throw error('Authorize TikTok video.list permission for public receipt verification',409);
  const settings=await this.request('business/video/settings/?'+new URLSearchParams({business_id:token.openId}),null,token.accessToken);
  if(!Array.isArray(settings.privacy_level_options)||!settings.privacy_level_options.includes('PUBLIC_TO_EVERYONE')||!Number.isFinite(settings.max_video_post_duration_sec)||settings.max_video_post_duration_sec<3)throw error('TikTok account does not currently allow public video posting',409);
  await this.propertyAction(false);
  if(this.fingerprint()!==binding||!this.data.property?.verified)throw error('TikTok account or media URL verification changed; check again',409);
  this.save({...this.data,revision:this.data.revision+1,capability:{canPublishPublic:true,checkedAt:this.now(),maxDuration:Math.min(600,settings.max_video_post_duration_sec)}});
  return {token,settings,status:this.view()};
  }catch(e){if(this.fingerprint()===binding&&this.data.capability?.canPublishPublic)this.save({...this.data,revision:this.data.revision+1,capability:{...this.data.capability,canPublishPublic:false,checkedAt:this.now()}});throw e;}};
  this.readinessWork=run().finally(()=>{this.readinessWork=null;});return this.readinessWork;
 }
 begin(){
  if(this.storageError)throw error('TikTok storage needs recovery before authorization',409);
  const c=this.data;if(!c.clientId||!c.clientSecret||!c.authorizationUrl)throw error('Await the approved Business API app credentials and save its authorization URL first',409);
  const state=nonce(),browser=nonce(),expires=this.now()+600000;
  this.store.tx(()=>{this.store.run('DELETE FROM tiktok_oauth_states');this.store.run('INSERT INTO tiktok_oauth_states VALUES(?,?,?,?)',hash(state),hash(browser),c.revision,expires);this.store.run("INSERT OR REPLACE INTO metadata(key,value) VALUES('tiktok-oauth-generation',?)",hash(state));});
  const u=new URL(c.authorizationUrl);u.searchParams.set('state',state);u.searchParams.set('disable_auto_auth','1');return {url:u.href,browser,expires};
 }
 async request(endpoint,body,token){
  // At most five sequential calls (including refresh) keep the protected readiness check below the 30s proxy deadline.
  let r;try{r=await this.fetcher('https://business-api.tiktok.com/open_api/v1.3/'+endpoint,{method:body?'POST':'GET',headers:{...(body?{'content-type':'application/json'}:{}),...(token?{'Access-Token':token}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(5000)});}catch{throw error('TikTok connection unavailable; check again from the protected panel');}
  const reader=r.body?.getReader();let length=0,chunks=[];
  try{if(reader)for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>262144)throw new Error();chunks.push(value);}let data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   if(!r.ok||data.code!==0||!data.data)throw new Error();return data.data;
  }catch{try{await reader?.cancel();}catch{}throw error('TikTok rejected or interrupted authorization; check the approved app and requested permissions');}finally{reader?.releaseLock();}
 }
 async checkedToken(raw,expectedId){
  if(!raw||typeof raw.access_token!=='string'||raw.access_token.length<8||raw.access_token.length>4096||typeof raw.refresh_token!=='string'||raw.refresh_token.length<8||raw.refresh_token.length>4096
   ||typeof raw.open_id!=='string'||!/^[-_A-Za-z0-9]{1,200}$/.test(raw.open_id)||(expectedId&&raw.open_id!==expectedId)||!Number.isSafeInteger(raw.expires_in)||raw.expires_in<=0||raw.expires_in>172800
   ||!Number.isSafeInteger(raw.refresh_token_expires_in)||raw.refresh_token_expires_in<=0||raw.refresh_token_expires_in>63244800||requiredScopes.some(s=>!scopes(raw.scope).includes(s)))throw error('TikTok token identity, expiry or publishing permissions are incomplete');
  const q=new URLSearchParams({business_id:raw.open_id,fields:JSON.stringify(['username','display_name'])});
  const actual=await this.request('business/get/?'+q,null,raw.access_token);
  if(typeof actual.username!=='string'||actual.username.toLowerCase()!==account)throw error('The authorized TikTok account is not @'+account+'; no account connection was saved');
  return {accessToken:raw.access_token,refreshToken:raw.refresh_token,openId:raw.open_id,scope:scopes(raw.scope),username:actual.username,name:typeof actual.display_name==='string'?actual.display_name.slice(0,100):'',expiresAt:this.now()+raw.expires_in*1000,refreshExpiresAt:this.now()+raw.refresh_token_expires_in*1000,checkedAt:this.now()};
 }
 async callbackResult(url,cookie){
  const one=key=>url.searchParams.getAll(key).length===1?url.searchParams.get(key):null;
  const state=one('state'),code=one('auth_code')??one('code');
  if(!state||!/^([a-f0-9]{64})$/.test(state)||!cookie||!/^[a-f0-9]{64}$/.test(cookie)||!code||code.length>2048||url.searchParams.getAll('auth_code').length>1||url.searchParams.getAll('code').length>1
   ||(one('auth_code')&&one('code')&&one('auth_code')!==one('code'))||url.searchParams.has('error'))throw error('Invalid or expired TikTok authorization; start again from the protected panel');
  const c={...this.data};this.store.tx(()=>{const row=this.store.get('SELECT * FROM tiktok_oauth_states WHERE hash=?',hash(state));
   if(!row||!equal(row.browser_hash,hash(cookie))||row.revision!==c.revision||row.expires<this.now())throw error('Invalid or expired TikTok authorization; start again from the protected panel');
   this.store.run('DELETE FROM tiktok_oauth_states WHERE hash=?',hash(state));});
  const raw=await this.request('tt_user/oauth2/token/',{client_id:c.clientId,client_secret:c.clientSecret,grant_type:'authorization_code',auth_code:code,redirect_uri:this.callback});
  const token=await this.checkedToken(raw);
  if(this.data.revision!==c.revision||this.store.get("SELECT value FROM metadata WHERE key='tiktok-oauth-generation'")?.value!==hash(state))throw error('TikTok settings or authorization flow changed; no connection was saved',409);
  this.save({...c,revision:c.revision+1,token,grantId:nonce(),capability:undefined});return this.view();
 }
 async credentials(){
  if(!this.data.token)throw error('Authorize the approved TikTok app first',409);
  if(this.data.token.expiresAt>this.now()+60000)return {...this.data.token};
  if(this.refreshing)return this.refreshing;
  const c={...this.data};if(c.token.refreshExpiresAt<=this.now())throw error('TikTok authorization expired; authorize the account again',409);
  this.refreshing=(async()=>{const raw=await this.request('tt_user/oauth2/refresh_token/',{client_id:c.clientId,client_secret:c.clientSecret,grant_type:'refresh_token',refresh_token:c.token.refreshToken});
   const token=await this.checkedToken(raw,c.token.openId);if(this.data.revision!==c.revision)throw error('TikTok settings changed during token refresh',409);this.save({...c,revision:c.revision+1,token});return {...token};})().finally(()=>{this.refreshing=null;});return this.refreshing;
 }
 clearStates(){this.store.run('DELETE FROM tiktok_oauth_states');this.store.run("DELETE FROM metadata WHERE key='tiktok-oauth-generation'");}
 disconnect(){const {token,...c}=this.data;this.save({...c,revision:c.revision+1});this.clearStates();return this.view();}
}

export function tiktokRouter({connection,auth,jsonBody,reply,fail,limited,origin}){
 return async(req,res,path)=>{
  const proof=connection.proof(path);if(proof!==null&&['GET','HEAD'].includes(req.method)){reply(res,200,req.method==='HEAD'?'':proof,'text/plain; charset=utf-8');return true;}
  if(path==='/oauth/tiktok/callback/'){
   if(req.method!=='GET')throw fail(405,'Use the protected TikTok connection flow');
   const cookie=/(?:^|;\s*)tiktok_oauth=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie??'')?.[1];
   await connection.callbackResult(new URL(req.url,origin),cookie);
   res.setHeader('set-cookie','tiktok_oauth=; HttpOnly; Secure; SameSite=Lax; Path=/oauth/tiktok/callback/; Max-Age=0');res.writeHead(303,{location:'/#tiktok'});res.end();return true;
  }
  if(!path.startsWith('/api/tiktok/'))return false;auth(req);
  if(req.method==='GET'&&path==='/api/tiktok/status'){reply(res,200,connection.view());return true;}
  if(req.method!=='POST')throw fail(405,'Unsupported TikTok setup action');
  const input=await jsonBody(req);
  if(path==='/api/tiktok/config'){reply(res,200,connection.configure(input));return true;}
  if(path==='/api/tiktok/disconnect'){reply(res,200,connection.disconnect());return true;}
  if(path==='/api/tiktok/property/register'){reply(res,200,await connection.propertyAction(true));return true;}
  if(path==='/api/tiktok/property/verify'){reply(res,200,await connection.propertyAction(false));return true;}
  if(path==='/api/tiktok/check'){reply(res,200,(await connection.checkReadiness()).status);return true;}
  if(path==='/api/tiktok/connect'){
   if(limited('tiktok-start',20,900000))throw fail(429,'Wait before starting TikTok authorization again');
   const {url,browser,expires}=connection.begin();res.setHeader('set-cookie',`tiktok_oauth=${browser}; HttpOnly; Secure; SameSite=Lax; Path=/oauth/tiktok/callback/; Max-Age=600`);reply(res,200,{url,expires});return true;
  }
  throw fail(404,'TikTok setup action not found');
 };
}
