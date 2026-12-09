import { randomBytes,createHash } from 'node:crypto';
const hash=value=>createHash('sha256').update(value).digest('hex');
const roles=['inquiries','quotes','booking'];
export class DesktopAccess{
  constructor(store,now=Date.now){this.store=store;this.now=now;store.db.exec(`CREATE TABLE IF NOT EXISTS desktop_pairs(hash TEXT PRIMARY KEY,label TEXT NOT NULL,roles TEXT NOT NULL,expires INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS desktop_devices(id TEXT PRIMARY KEY,hash TEXT NOT NULL UNIQUE,label TEXT NOT NULL,roles TEXT NOT NULL,expires INTEGER NOT NULL);`);}
  issuePair(input){
    if(typeof input?.label!=='string'||!input.label.trim()||input.label.length>80||!Array.isArray(input.roles)||!input.roles.length||input.roles.some(r=>!roles.includes(r))||new Set(input.roles).size!==input.roles.length)throw new Error('Choose a device name and valid Sales roles');
    this.store.run('DELETE FROM desktop_pairs WHERE expires<=?',this.now());
    if(this.store.get('SELECT count(*) AS n FROM desktop_pairs').n>=20)throw new Error('Too many pending pairing codes');
    const code=randomBytes(12).toString('hex'),expires=this.now()+300000;
    this.store.run('INSERT INTO desktop_pairs VALUES(?,?,?,?)',hash(code),input.label.trim(),JSON.stringify(input.roles),expires);return {code,expires};
  }
  redeem(code){return this.store.tx(()=>{
    if(typeof code!=='string'||!/^[a-f0-9]{24}$/.test(code))throw new Error('Invalid or expired pairing code');
    const p=this.store.get('SELECT * FROM desktop_pairs WHERE hash=? AND expires>?',hash(code),this.now());if(!p)throw new Error('Invalid or expired pairing code');
    this.store.run('DELETE FROM desktop_pairs WHERE hash=?',hash(code));this.store.run('DELETE FROM desktop_devices WHERE expires<=?',this.now());
    if(this.store.get('SELECT count(*) AS n FROM desktop_devices').n>=30)throw new Error('Device limit reached');
    const token=randomBytes(32).toString('hex'),deviceId=randomBytes(12).toString('hex'),expires=this.now()+30*86400000;
    this.store.run('INSERT INTO desktop_devices VALUES(?,?,?,?,?)',deviceId,hash(token),p.label,p.roles,expires);return {token,deviceId,expires};
  });}
  authorize(token,scope,role){
    if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw new Error('Invalid device connection');
    const d=this.store.get('SELECT id,label,roles,expires FROM desktop_devices WHERE hash=? AND expires>?',hash(token),this.now());if(!d)throw new Error('Invalid, expired or revoked device connection');
    if(scope!=='sales:read')throw new Error('Device scope does not allow this action');
    const allowed=JSON.parse(d.roles);if(role&&!allowed.includes(role))throw new Error('Device role is not allowed');return {...d,roles:allowed};
  }
  list(){return this.store.db.prepare('SELECT id,label,roles,expires FROM desktop_devices WHERE expires>?').all(this.now()).map(d=>({...d,roles:JSON.parse(d.roles)}));}
  revoke(id){if(typeof id!=='string'||!/^[a-f0-9]{24}$/.test(id))throw new Error('Invalid device');this.store.run('DELETE FROM desktop_devices WHERE id=?',id);}
}
