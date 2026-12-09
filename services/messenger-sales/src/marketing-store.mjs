import {createHash,randomBytes} from 'node:crypto';
const id=()=>randomBytes(12).toString('hex');
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const providers=['facebook','instagram','tiktok','youtube'];
export const hasReceiptMarker=a=>!!a?.checkpoint?.id||(a?.provider==='tiktok'&&typeof a.checkpoint?.shareId==='string'&&a.checkpoint.shareId.length>0);
export class MarketingStore {
  constructor({store,now=Date.now}){
    this.store=store;this.now=now;
    store.db.exec(`CREATE TABLE IF NOT EXISTS marketing_media(id TEXT PRIMARY KEY,mime TEXT NOT NULL,bytes INTEGER NOT NULL,width INTEGER,height INTEGER,created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS marketing_jobs(id TEXT PRIMARY KEY,revision INTEGER NOT NULL,package TEXT NOT NULL,hash TEXT NOT NULL,approval TEXT,state TEXT NOT NULL,due INTEGER NOT NULL,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS marketing_attempts(job TEXT NOT NULL,provider TEXT NOT NULL,revision INTEGER NOT NULL,state TEXT NOT NULL,checkpoint TEXT NOT NULL DEFAULT '{}',reason TEXT NOT NULL DEFAULT '',receipt TEXT,PRIMARY KEY(job,provider));
      CREATE TABLE IF NOT EXISTS marketing_grants(hash TEXT PRIMARY KEY,media TEXT NOT NULL,job TEXT NOT NULL,expires INTEGER NOT NULL);
      UPDATE marketing_attempts SET state='needs-verification',reason='Server restarted during provider work; reconcile recorded IDs before any retry' WHERE state='processing';
      UPDATE marketing_jobs SET state='needs-verification' WHERE state='processing';`);
  }
  normalize(input){
    if(!input||typeof input.taskId!=='string'||!input.taskId.trim()||input.taskId.length>160||typeof input.caption!=='string'||input.caption.length>63206)throw new Error('Use a task reference and a caption under 63,206 characters');
    if(input.scheduledAt!==null&&(!Number.isSafeInteger(input.scheduledAt)||input.scheduledAt<this.now()-60000||input.scheduledAt>this.now()+30*86400000))throw new Error('Choose now or a time within the next 30 days');
    if(!Array.isArray(input.destinations)||!input.destinations.length||input.destinations.length>4)throw new Error('Choose explicit destinations');
    const seen=new Set(),destinations=input.destinations.map(d=>{
      if(!d||!providers.includes(d.provider)||seen.has(d.provider)||!['feed','reel'].includes(d.format)||typeof d.accountId!=='string'||!(d.provider==='tiktok'?/^[-_A-Za-z0-9]{0,200}$/:/^\d{0,40}$/).test(d.accountId)||(['facebook','instagram'].includes(d.provider)&&!d.accountId))throw new Error('Choose unique destinations and exact detected accounts');
      seen.add(d.provider);return {provider:d.provider,accountId:d.accountId,format:d.format};
    });
    if(!Array.isArray(input.media)||input.media.length>10)throw new Error('At most 10 ordered media files');
    let total=0;const media=input.media.map(m=>{
      if(!m||typeof m.id!=='string'||!/^[a-f0-9]{64}$/.test(m.id))throw new Error('Use uploaded immutable media IDs');
      const value=this.store.get('SELECT * FROM marketing_media WHERE id=?',m.id);if(!value)throw new Error('Media not found; upload it first');total+=value.bytes;
      return {id:value.id,sha256:value.id,mime:value.mime,bytes:value.bytes,width:value.width,height:value.height};
    });
    if(total>250*1024*1024)throw new Error('Package exceeds 250 MiB');
    if(!input.caption.trim()&&!media.length)throw new Error('Add a caption or media');
    if(input.aiGenerated!==undefined&&typeof input.aiGenerated!=='boolean')throw new Error('Choose the AI-generated disclosure explicitly');
    const tiktok=destinations.find(d=>d.provider==='tiktok');if(tiktok?.accountId&&input.tiktokDisclosure!=='own-business')throw new Error('TikTok needs the exact own-business promotional disclosure');
    return {taskId:input.taskId.trim(),caption:input.caption,scheduledAt:input.scheduledAt,aiGenerated:input.aiGenerated===true,destinations,media,...(tiktok&&input.tiktokDisclosure==='own-business'?{tiktokDisclosure:'own-business'}:{})};
  }
  get(job){
    const j=this.store.get('SELECT * FROM marketing_jobs WHERE id=?',job);if(!j)return null;
    return {...j,package:JSON.parse(j.package),approval:j.approval?JSON.parse(j.approval):null,attempts:this.store.db.prepare('SELECT * FROM marketing_attempts WHERE job=? ORDER BY rowid').all(job).map(a=>({...a,checkpoint:JSON.parse(a.checkpoint),receipt:a.receipt?JSON.parse(a.receipt):null}))};
  }
  list(offset=0){return this.store.db.prepare("SELECT id FROM marketing_jobs ORDER BY CASE WHEN state IN ('approved','scheduled','processing','needs-verification','partial','blocked','needs-review') THEN 0 ELSE 1 END,created_at DESC,rowid DESC LIMIT 100 OFFSET ?").all(offset).map(j=>this.get(j.id));}
  active(){return this.store.db.prepare("SELECT id FROM marketing_jobs j WHERE state<>'cancelled' AND EXISTS(SELECT 1 FROM marketing_attempts a WHERE a.job=j.id AND ((j.state='processing' AND a.state IN ('queued','processing')) OR (a.state='processing' AND (json_extract(a.checkpoint,'$.id') IS NOT NULL OR (a.provider='tiktok' AND json_type(a.checkpoint,'$.shareId')='text' AND length(json_extract(a.checkpoint,'$.shareId'))>0))))) ORDER BY updated_at,id").all().map(j=>this.get(j.id));}
  saveDraft(job,revision,input){return this.store.tx(()=>{
    const value=this.normalize(input),hash=digest(value),at=this.now();
    if(job){const j=this.get(job);if(!j||j.revision!==revision)throw new Error('Draft revision changed; reload');if(j.attempts.length)throw new Error('Provider work already started; preserve receipts and create a new draft');
      this.store.run("UPDATE marketing_jobs SET revision=revision+1,package=?,hash=?,approval=NULL,state='draft',due=0,updated_at=? WHERE id=?",JSON.stringify(value),hash,at,job);
      this.store.run('DELETE FROM marketing_grants WHERE job=?',job);
    }else{job=id();this.store.run("INSERT INTO marketing_jobs VALUES(?,1,?,?,NULL,'draft',0,?,?)",job,JSON.stringify(value),hash,at,at);}
    return this.get(job);
  });}
  approve(job,revision,hash){return this.store.tx(()=>{
    const j=this.get(job);if(!j||j.revision!==revision||j.hash!==hash)throw new Error('Draft revision or hash changed; review exact post again');
    if(j.approval&&['approved','scheduled','processing','published','partial'].includes(j.state))return j;
    if(j.attempts.length)throw new Error('Existing provider attempt requires reconciliation; approval cannot retry it');
    if(!['draft','needs-review'].includes(j.state))throw new Error('This post cannot be approved');
    if(j.package.scheduledAt!==null&&j.package.scheduledAt<this.now()-60000)throw new Error('Scheduled time passed; edit and review a new time');
    const due=j.package.scheduledAt??this.now(),approval={revision,hash,at:this.now()};
    this.store.run('UPDATE marketing_jobs SET approval=?,state=?,due=?,updated_at=? WHERE id=?',JSON.stringify(approval),due>this.now()?'scheduled':'approved',due,this.now(),job);return this.get(job);
  });}
  claimDue(){return this.store.tx(()=>{
    const row=this.store.get("SELECT id FROM marketing_jobs WHERE state IN ('approved','scheduled') AND due<=? ORDER BY due LIMIT 1",this.now());if(!row)return null;
    const j=this.get(row.id);
    if(this.now()-j.due>300000){this.store.run("UPDATE marketing_jobs SET state='needs-review',approval=NULL WHERE id=?",j.id);return null;}
    this.guard(j.id,j.revision);this.store.run("UPDATE marketing_jobs SET state='processing',updated_at=? WHERE id=?",this.now(),j.id);
    for(const d of j.package.destinations)this.store.run("INSERT INTO marketing_attempts(job,provider,revision,state) VALUES(?,?,?,'queued')",j.id,d.provider,j.revision);
    return this.get(j.id);
  });}
  guard(job,revision){const j=this.get(job);if(!j||j.revision!==revision||j.state==='cancelled'||!j.approval||j.approval.hash!==j.hash||j.approval.revision!==revision||digest(j.package)!==j.hash)throw new Error('Approval changed or job cancelled');return true;}
  checkpoint(job,provider,patch){
    const a=this.get(job)?.attempts.find(a=>a.provider===provider);if(!a)throw new Error('Attempt missing');
    this.store.run("UPDATE marketing_attempts SET checkpoint=?,state='processing' WHERE job=? AND provider=?",JSON.stringify({...a.checkpoint,...patch}),job,provider);
  }
  bind(job,provider,fingerprint){const a=this.get(job)?.attempts.find(a=>a.provider===provider);if(a?.state==='queued'&&!a.checkpoint.fingerprint)this.store.run('UPDATE marketing_attempts SET checkpoint=? WHERE job=? AND provider=?',JSON.stringify({...a.checkpoint,fingerprint}),job,provider);}
  aggregate(job){const j=this.get(job);if(j.state==='cancelled')return;const states=j.attempts.map(a=>a.state);const state=states.every(s=>s==='published')?'published':states.includes('needs-verification')?'needs-verification':states.some(s=>['queued','processing'].includes(s))?'processing':states.includes('published')?'partial':'blocked';this.store.run('UPDATE marketing_jobs SET state=?,updated_at=? WHERE id=?',state,this.now(),job);}
  hold(job,provider,reason,uncertain=false){this.store.run('UPDATE marketing_attempts SET state=?,reason=? WHERE job=? AND provider=?',uncertain?'needs-verification':'blocked',String(reason).slice(0,500),job,provider);this.aggregate(job);}
  complete(job,provider,receipt){this.store.run("UPDATE marketing_attempts SET state='published',reason='',receipt=? WHERE job=? AND provider=?",JSON.stringify(receipt),job,provider);this.aggregate(job);}
  cancel(job,revision){return this.store.tx(()=>{const j=this.get(job);if(!j||j.revision!==revision)throw new Error('Post changed; reload');if(j.state==='published')throw new Error('Already published; cancellation does not delete posts');this.store.run("UPDATE marketing_jobs SET state='cancelled',approval=NULL,updated_at=? WHERE id=?",this.now(),job);this.store.run('DELETE FROM marketing_grants WHERE job=?',job);return this.get(job);});}
}
