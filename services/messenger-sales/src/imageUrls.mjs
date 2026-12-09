export function safeImageUrl(value){
  if(typeof value!=='string'||value.length>4096||/[\u0000-\u0020\u007f]/.test(value))return null;
  try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['fbcdn.net','fbsbx.com'].some(host=>u.hostname===host||u.hostname.endsWith('.'+host))?u.href:null;}catch{return null;}
}
export function imageUrls(values){return Array.isArray(values)?values.map(safeImageUrl).filter(Boolean).slice(0,10):[];}
