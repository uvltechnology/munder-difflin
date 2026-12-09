import {randomBytes,createHash} from 'node:crypto';
const hash=s=>createHash('sha256').update(s).digest('hex');
const allowed=['marketing:read','marketing:draft','marketing:approve','marketing:execute'];
export class MarketingAccess {
  constructor(store,now=Date.now){this.store=store;this.now=now;store.db.exec(`CREATE TABLE IF NOT EXISTS marketing_pairs(hash TEXT PRIMARY KEY,label TEXT NOT NULL,scopes TEXT NOT NULL,expires INTEGER NOT NULL);CREATE TABLE IF NOT EXISTS marketing_devices(id TEXT PRIMARY KEY,hash TEXT NOT NULL UNIQUE,label TEXT NOT NULL,scopes TEXT NOT NULL,expires INTEGER NOT NULL);`);}
  issue(input){
    if(typeof input?.label!=='string'||!input.label.trim()||input.label.length>80||!Array.isArray(input.scopes)||!input.scopes.includes('marketing:read')||input.scopes.length>4||new Set(input.scopes).size!==input.scopes.length||input.scopes.some(s=>!allowed.includes(s)))throw new Error('Choose a device label and explicit Marketing permissions');
    this.store.run('DELETE FROM marketing_pairs WHERE expires<=?',this.now());if(this.store.get('SELECT count(*) n FROM marketing_pairs').n>=20)throw new Error('Pairing limit reached');
    const code=randomBytes(12).toString('hex'),expires=this.now()+300000;this.store.run('INSERT INTO marketing_pairs VALUES(?,?,?,?)',hash(code),input.label.trim(),JSON.stringify(input.scopes),expires);return {code,expires,scopes:input.scopes};
  }
  redeem(code){return this.store.tx(()=>{
    if(typeof code!=='string'||!/^[a-f0-9]{24}$/.test(code))throw new Error('Invalid pairing code');const p=this.store.get('SELECT * FROM marketing_pairs WHERE hash=? AND expires>?',hash(code),this.now());if(!p)throw new Error('Invalid or expired pairing code');
    this.store.run('DELETE FROM marketing_pairs WHERE hash=?',hash(code));this.store.run('DELETE FROM marketing_devices WHERE expires<=?',this.now());if(this.store.get('SELECT count(*) n FROM marketing_devices').n>=30)throw new Error('Device limit reached');
    const token=randomBytes(32).toString('hex'),deviceId=randomBytes(12).toString('hex'),expires=this.now()+30*86400000;this.store.run('INSERT INTO marketing_devices VALUES(?,?,?,?,?)',deviceId,hash(token),p.label,p.scopes,expires);return {token,deviceId,expires,scopes:JSON.parse(p.scopes)};
  });}
  authorize(token,scope){if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw new Error('Invalid device');const d=this.store.get('SELECT id,label,scopes,expires FROM marketing_devices WHERE hash=? AND expires>?',hash(token),this.now());if(!d)throw new Error('Invalid device');const scopes=JSON.parse(d.scopes);if(!scopes.includes(scope)){const e=new Error('This device does not have '+scope);e.status=403;throw e;}return {...d,scopes};}
  list(){return this.store.db.prepare('SELECT id,label,scopes,expires FROM marketing_devices WHERE expires>?').all(this.now()).map(d=>({...d,scopes:JSON.parse(d.scopes)}));}
  revoke(id){if(typeof id!=='string'||!/^[a-f0-9]{24}$/.test(id))throw new Error('Invalid device');this.store.run('DELETE FROM marketing_devices WHERE id=?',id);}
}
