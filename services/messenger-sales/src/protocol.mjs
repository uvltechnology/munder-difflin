import { createHmac, timingSafeEqual } from 'node:crypto';
import { imageUrls } from './imageUrls.mjs';

export const BODY_LIMIT = 262144;
export const MAX_TEXT = 2000;
export const ID = /^\d{1,40}$/;
export const ATTEMPT_PREFIX = 'logica-sales:';
export function sameSecret(a,b) {
  if(typeof a!=='string'||typeof b!=='string'||!a||!b)return false;
  const x=Buffer.from(a),y=Buffer.from(b);
  return x.length===y.length&&timingSafeEqual(x,y);
}
export function verifySignature(raw,signature,secret) {
  if(!Buffer.isBuffer(raw)||typeof signature!=='string'||!/^sha256=[a-fA-F0-9]{64}$/.test(signature)||!secret)return false;
  return sameSecret(signature.toLowerCase(),'sha256='+createHmac('sha256',secret).update(raw).digest('hex'));
}
export function challenge(url,token) {
  if(url.searchParams.getAll('hub.mode').length!==1||url.searchParams.get('hub.mode')!=='subscribe'||url.searchParams.getAll('hub.verify_token').length!==1||!sameSecret(url.searchParams.get('hub.verify_token'),token))return null;
  const value=url.searchParams.get('hub.challenge');
  return typeof value==='string'&&/^\d{1,100}$/.test(value)&&url.searchParams.getAll('hub.challenge').length===1?value:null;
}
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
export function parseEvents(body,pageId,now=Date.now()) {
  if(!ID.test(pageId)||body?.object!=='page'||!Array.isArray(body.entry))return [];
  if(body.entry.length>50)throw new Error('Webhook batch too large');
  const out=[];let count=0;
  for(const rawEntry of body.entry){
    const entry=obj(rawEntry);if(entry.id!==pageId||!Array.isArray(entry.messaging))continue;
    for(const raw of entry.messaging){
      if(++count>100)throw new Error('Webhook batch too large');
      const e=obj(raw),m=obj(e.message),echo=m.is_echo===true;
      const psid=echo?obj(e.recipient).id:obj(e.sender).id;
      if(!ID.test(psid??'')||psid===pageId||(echo?obj(e.sender).id:obj(e.recipient).id)!==pageId)continue;
      if(typeof m.mid!=='string'||!m.mid||m.mid.length>200||/[\x00-\x1f]/.test(m.mid))continue;
      if(!Number.isSafeInteger(e.timestamp)||e.timestamp<=0||e.timestamp>now+300000)continue;
      const text=typeof m.text==='string'?m.text.trim().slice(0,MAX_TEXT):'';
      const attachment=Array.isArray(m.attachments)&&m.attachments.length>0;
      if(!text&&!attachment)continue;
      const metadata=typeof m.metadata==='string'?m.metadata:'';
      const aid=metadata.startsWith(ATTEMPT_PREFIX)?metadata.slice(ATTEMPT_PREFIX.length):'';
      const previews=imageUrls(Array.isArray(m.attachments)?m.attachments.filter(a=>a?.type==='image').map(a=>a.payload?.url):[]);
      out.push({mid:m.mid,psid,at:e.timestamp,text:attachment&&!text?'[Attachment: owner review required]':text,direction:echo?'out':'in',attachment,imageUrls:previews,...(echo&&/^[a-f0-9-]{36}$/.test(aid)?{attemptId:aid}:{})});
    }
  }
  return out;
}
