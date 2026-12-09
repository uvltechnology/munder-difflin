import { DatabaseSync } from 'node:sqlite';
import { chmodSync, existsSync, lstatSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomUUID,createHash } from 'node:crypto';
import { ID } from './protocol.mjs';
import { cleanClientName } from './clientNames.mjs';
import { imageUrls } from './imageUrls.mjs';
const CONTENT_LIFE=30*86400000;
const textHash=text=>createHash('sha256').update(text).digest('hex');
const nextState=(owner,pending,review)=>pending?.status??(owner==='human'?'human':review?'attention':'waiting');
// Acknowledgments are display evidence only, never permission to resume or send.
const closingAcknowledgment=text=>typeof text==='string'&&!text.includes('?')&&/^(?:(?:ok(?:ay)?|sige|noted)(?: po)?\s+)?(?:thank\s*u|thank you|thanks|salamat)(?:\s+(?:po|din|rin|so much|very much))*[.!\s]*$/iu.test(text.trim());

export class SalesStore {
  constructor(path) {
    path=resolve(path);const dir=dirname(path);
    if(existsSync(dir)&&lstatSync(dir).isSymbolicLink())throw new Error('Data directory cannot be a symlink');
    mkdirSync(dir,{recursive:true,mode:0o700});chmodSync(dir,0o700);
    if(existsSync(path)&&lstatSync(path).isSymbolicLink())throw new Error('Database cannot be a symlink');
    this.db=new DatabaseSync(path);chmodSync(path,0o600);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS conversations(psid TEXT PRIMARY KEY,owner TEXT NOT NULL DEFAULT 'ai',state TEXT NOT NULL DEFAULT 'waiting',role TEXT NOT NULL DEFAULT 'inquiries',version INTEGER NOT NULL DEFAULT 1,client_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,due_at INTEGER NOT NULL,draft TEXT NOT NULL DEFAULT '',knowledge TEXT NOT NULL DEFAULT '',reason TEXT NOT NULL DEFAULT '',attempt_id TEXT);
      CREATE TABLE IF NOT EXISTS messages(mid TEXT PRIMARY KEY,psid TEXT NOT NULL,direction TEXT NOT NULL,text TEXT NOT NULL,at INTEGER NOT NULL,attachment INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS messages_thread ON messages(psid,at);
      CREATE TABLE IF NOT EXISTS attempts(id TEXT PRIMARY KEY,psid TEXT NOT NULL,version INTEGER NOT NULL,text TEXT NOT NULL,knowledge TEXT NOT NULL,status TEXT NOT NULL,started_at INTEGER NOT NULL,mid TEXT,finished_at INTEGER,reason TEXT NOT NULL DEFAULT '');
      CREATE INDEX IF NOT EXISTS attempts_thread ON attempts(psid,status);
      UPDATE attempts SET status='unknown',reason='Service restarted during send; reconcile before sending again' WHERE status='sending';
      UPDATE conversations SET state='unknown',reason='Send outcome unknown after restart' WHERE EXISTS(SELECT 1 FROM attempts a WHERE a.psid=conversations.psid AND a.status='unknown');
      UPDATE conversations SET state='waiting',reason='Generation interrupted; preparing again' WHERE state='preparing';`);
    try{this.tx(()=>{
    if(!this.db.prepare('PRAGMA table_info(conversations)').all().some(c=>c.name==='manual'))this.db.exec('ALTER TABLE conversations ADD COLUMN manual INTEGER NOT NULL DEFAULT 0');
    const add=(table,name,type)=>{if(this.db.prepare('PRAGMA table_info('+table+')').all().some(c=>c.name===name))return false;this.db.exec('ALTER TABLE '+table+' ADD COLUMN '+name+' '+type);return true;};
    add('conversations','draft_baseline',"TEXT NOT NULL DEFAULT ''");
    const reviewAdded=add('conversations','review_required','INTEGER NOT NULL DEFAULT 0');
    const expiryAdded=add('conversations','draft_expires_at','INTEGER');
    add('attempts','text_hash',"TEXT NOT NULL DEFAULT ''");
    // Historical receipts have no reliable answered-message boundary.
    add('attempts','answered_inbound_seq','INTEGER NOT NULL DEFAULT 0');
    const attemptExpiryAdded=add('attempts','text_expires_at','INTEGER');
    if(add('messages','delivery_seq','INTEGER NOT NULL DEFAULT 0'))this.run('UPDATE messages SET delivery_seq=rowid');
    add('conversations','seen_inbound_seq','INTEGER NOT NULL DEFAULT 0');
    add('conversations','client_name',"TEXT NOT NULL DEFAULT ''");
    add('conversations','client_name_at','INTEGER NOT NULL DEFAULT 0');
    if(add('conversations','ai_reset_at','INTEGER NOT NULL DEFAULT 0'))this.run('UPDATE conversations SET ai_reset_at=?',Date.now());
    add('messages','images',"TEXT NOT NULL DEFAULT '[]'");
    if(add('messages','seen','INTEGER NOT NULL DEFAULT 0'))this.run("UPDATE messages SET seen=1 WHERE direction='in' AND delivery_seq<=(SELECT seen_inbound_seq FROM conversations c WHERE c.psid=messages.psid)");
    this.db.exec('CREATE INDEX IF NOT EXISTS messages_delivery ON messages(psid,delivery_seq)');
    this.run("INSERT OR IGNORE INTO metadata(key,value) SELECT 'delivery_seq',CAST(COALESCE(MAX(delivery_seq),0) AS TEXT) FROM messages");
    for(const role of ['inquiries','quotes','booking'])this.run("INSERT OR IGNORE INTO metadata(key,value) VALUES(?, '0')",'notice-'+role);
    this.db.exec(`DROP TRIGGER IF EXISTS sales_notice_update; DROP TRIGGER IF EXISTS sales_notice_insert;
      CREATE TRIGGER sales_notice_update AFTER UPDATE OF role,state,owner,reason,review_required ON conversations
      WHEN NEW.client_at>0 AND (NEW.state IN ('attention','human','draft','unknown') OR NEW.review_required=1)
      AND (OLD.role<>NEW.role OR OLD.state<>NEW.state OR OLD.owner<>NEW.owner OR OLD.reason<>NEW.reason OR OLD.review_required<>NEW.review_required)
      BEGIN UPDATE metadata SET value=CAST(CAST(value AS INTEGER)+1 AS TEXT) WHERE key='notice-'||NEW.role; END;
      CREATE TRIGGER sales_notice_insert AFTER INSERT ON conversations
      WHEN NEW.client_at>0 AND (NEW.state IN ('attention','human','draft','unknown') OR NEW.review_required=1)
      BEGIN UPDATE metadata SET value=CAST(CAST(value AS INTEGER)+1 AS TEXT) WHERE key='notice-'||NEW.role; END;`);
    // Legacy content has no trustworthy creation deadline: redact it conservatively.
    if(expiryAdded)this.run("UPDATE conversations SET draft='',knowledge='',manual=0,draft_baseline='',state=CASE WHEN state='draft' THEN 'attention' ELSE state END,reason=CASE WHEN state='draft' THEN 'Legacy draft expired; review required' ELSE reason END WHERE draft<>''");
    if(reviewAdded)this.run("UPDATE conversations SET review_required=1 WHERE EXISTS(SELECT 1 FROM messages m WHERE m.psid=conversations.psid AND m.attachment=1)");
    if(attemptExpiryAdded)for(const a of this.db.prepare('SELECT id,text,started_at FROM attempts').all())this.run("UPDATE attempts SET text_hash=?,text='',text_expires_at=? WHERE id=?",textHash(a.text),a.started_at,a.id);
    });}catch(error){this.db.close();throw error;}
  }
  close(){if(!this.closed){this.closed=true;this.db.close();}}
  run(sql,...args){return this.db.prepare(sql).run(...args);}
  get(sql,...args){return this.db.prepare(sql).get(...args)??null;}
  tx(fn){if(this.transaction)return fn();this.db.exec('BEGIN IMMEDIATE');this.transaction=true;try{const out=fn();this.db.exec('COMMIT');return out;}catch(e){this.db.exec('ROLLBACK');throw e;}finally{this.transaction=false;}}
  conversation(psid){return this.get('SELECT * FROM conversations WHERE psid=?',psid);}
  setClientName(psid,name,at){this.run('UPDATE conversations SET client_name=?,client_name_at=? WHERE psid=?',cleanClientName(name),at,psid);}
  list(){return this.listPage({}).conversations;}
  listPage({cursor,limit=100}={}){
    if(!Number.isInteger(limit)||limit<1||limit>100)throw new Error('Invalid page limit');
    let after=null;if(cursor){try{if(typeof cursor!=='string'||cursor.length>200)throw 0;after=JSON.parse(Buffer.from(cursor,'base64url').toString());if(!Array.isArray(after)||after.length!==2||!Number.isSafeInteger(after[0])||typeof after[1]!=='string'||!ID.test(after[1]))throw 0;}catch{throw new Error('Invalid conversation cursor');}}
    const rows=after?this.db.prepare('SELECT * FROM conversations WHERE updated_at<? OR (updated_at=? AND psid<?) ORDER BY updated_at DESC,psid DESC LIMIT ?').all(after[0],after[0],after[1],limit+1):this.db.prepare('SELECT * FROM conversations ORDER BY updated_at DESC,psid DESC LIMIT ?').all(limit+1);
    const conversations=rows.slice(0,limit),last=conversations.at(-1);
    return {conversations,total:this.get('SELECT count(*) AS n FROM conversations').n,nextCursor:rows.length>limit?Buffer.from(JSON.stringify([last.updated_at,last.psid])).toString('base64url'):null};
  }
  messages(psid,limit=30){return this.db.prepare('SELECT * FROM (SELECT * FROM messages WHERE psid=? ORDER BY at DESC,mid DESC LIMIT ?) ORDER BY at,mid').all(psid,Math.min(100,limit));}
  queueMessages(psid,{before}={}){
    if(before!==undefined&&(!Number.isSafeInteger(before)||before<1))throw new Error('Invalid message cursor');
    const rows=this.db.prepare('SELECT mid,direction,text,at,attachment,delivery_seq,seen,images FROM messages WHERE psid=?'+(before?' AND delivery_seq<?':'')+' ORDER BY delivery_seq DESC LIMIT 101').all(psid,...(before?[before]:[]));
    const messages=rows.slice(0,100).reverse().map(({images,...m})=>({...m,imageUrls:imageUrls(JSON.parse(images))}));return {messages,nextMessageCursor:rows.length>100?messages[0].delivery_seq:null};
  }
  queue({role,cursor,limit=100}={}){
    if(role!==undefined&&!['inquiries','quotes','booking'].includes(role))throw new Error('Invalid Sales role');
    if(!Number.isInteger(limit)||limit<1||limit>100)throw new Error('Invalid page limit');
    let after;
    if(cursor){try{after=JSON.parse(Buffer.from(cursor,'base64url').toString());if(cursor.length>200||!Array.isArray(after)||after.length!==2||!Number.isSafeInteger(after[0])||!ID.test(after[1]))throw 0;}catch{throw new Error('Invalid cursor');}}
    const clauses=['client_at>0'],args=[];if(role){clauses.push('role=?');args.push(role);}if(after){clauses.push('(updated_at<? OR (updated_at=? AND psid<?))');args.push(after[0],after[0],after[1]);}
    const rows=this.db.prepare('SELECT psid FROM conversations'+(clauses.length?' WHERE '+clauses.join(' AND '):'')+' ORDER BY updated_at DESC,psid DESC LIMIT ?').all(...args,limit+1);
    const conversations=rows.slice(0,limit).map(r=>this.queueRow(r.psid)),last=conversations.at(-1);
    return {conversations,total:this.get('SELECT count(*) AS n FROM conversations WHERE client_at>0'+(role?' AND role=?':''),...(role?[role]:[])).n,nextCursor:rows.length>limit?Buffer.from(JSON.stringify([last.updated_at,last.psid])).toString('base64url'):null};
  }
  pendingClientReply(psid){
    const c=this.conversation(psid);if(!c||!c.client_at)return false;
    // Known service echoes use their captured inbound boundary, not receipt time.
    const lastOut=this.get("SELECT MAX(m.at) AS at FROM messages m WHERE m.psid=? AND m.direction='out' AND NOT EXISTS(SELECT 1 FROM attempts a WHERE a.psid=m.psid AND a.status='sent' AND a.mid=m.mid)",psid)?.at;
    const answered=this.get("SELECT COALESCE(MAX(answered_inbound_seq),0) AS seq FROM attempts WHERE psid=? AND status='sent'",psid).seq;
    if(lastOut==null&&!answered)return true;
    // Use event time so a delayed old staff echo cannot consume a newer question.
    // Equal timestamps, missing retained text, and oversized bursts stay conservative.
    const pending=this.db.prepare("SELECT text,attachment FROM messages WHERE psid=? AND direction='in' AND at>=? AND delivery_seq>? ORDER BY delivery_seq DESC LIMIT 101").all(psid,lastOut??0,answered);
    return pending.length>100||pending.some(m=>m.attachment||!closingAcknowledgment(m.text));
  }
  queueRow(psid){
    const c=this.conversation(psid);if(!c)return null;
    const m=this.get('SELECT text,at FROM messages WHERE psid=? ORDER BY delivery_seq DESC LIMIT 1',psid);
    const incoming=this.get("SELECT COALESCE(MAX(delivery_seq),0) AS seq,COUNT(CASE WHEN seen=0 THEN 1 END) AS unread FROM messages WHERE psid=? AND direction='in'",psid);
    return {psid:c.psid,clientName:c.client_name,role:c.role,state:c.state,owner:c.owner,version:c.version,client_at:c.client_at,updated_at:c.updated_at,due_at:c.due_at,reason:c.reason,review_required:c.review_required,pendingClientReply:this.pendingClientReply(psid),lastMessage:m?.text??'',lastMessageAt:m?.at??0,lastInboundSeq:incoming.seq,seenInboundSeq:c.seen_inbound_seq,unread:incoming.unread};
  }
  markSeen(psid,input){return this.tx(()=>{
    const seqs=Array.isArray(input)?input:[input];
    if(!seqs.length||seqs.length>100||new Set(seqs).size!==seqs.length||seqs.some(seq=>!Number.isSafeInteger(seq)||seq<1))throw new Error('Invalid displayed incoming sequence');
    const placeholders=seqs.map(()=>'?').join(',');
    if(this.get("SELECT count(*) AS n FROM messages WHERE psid=? AND direction='in' AND delivery_seq IN ("+placeholders+')',psid,...seqs).n!==seqs.length)throw new Error('Invalid displayed incoming sequence');
    this.run('UPDATE messages SET seen=1 WHERE psid=? AND delivery_seq IN ('+placeholders+')',psid,...seqs);
    this.run('UPDATE conversations SET seen_inbound_seq=MAX(seen_inbound_seq,?) WHERE psid=?',Math.max(...seqs),psid);return this.queueRow(psid);
  });}
  unreadCounts(){return Object.fromEntries(['inquiries','quotes','booking'].map(role=>[role,this.get("SELECT count(*) AS n FROM messages m JOIN conversations c ON c.psid=m.psid WHERE c.role=? AND m.direction='in' AND m.seen=0",role).n]));}
  inboxSummary(){
    const totals={},needsAnswer={},latestInboundSeq={},noticeRevision={};
    const visible=this.db.prepare('SELECT psid,role,state,review_required FROM conversations WHERE client_at>0').all();
    for(const role of ['inquiries','quotes','booking']){
      const rows=visible.filter(c=>c.role===role);
      totals[role]=rows.length;needsAnswer[role]=rows.filter(c=>c.state==='human'?this.pendingClientReply(c.psid):['attention','draft','unknown'].includes(c.state)||c.review_required===1).length;latestInboundSeq[role]=this.get("SELECT COALESCE(MAX(m.delivery_seq),0) AS seq FROM messages m JOIN conversations c ON c.psid=m.psid WHERE c.role=? AND m.direction='in'",role).seq;
      noticeRevision[role]=Number(this.get('SELECT value FROM metadata WHERE key=?','notice-'+role).value);
    }
    return {totals,needsAnswer,latestInboundSeq,noticeRevision};
  }
  replyDelay(c,at,policy){
    if(typeof policy==='number')return policy;
    if(!policy||!Number.isSafeInteger(policy.first)||policy.first<0||!Number.isSafeInteger(policy.followup)||policy.followup<0)throw new Error('Invalid reply timing');
    if(!c||c.owner!=='ai'||c.state==='closed'||c.manual||at<c.client_at||at-c.client_at>=86400000)return policy.first;
    const last=this.get("SELECT MAX(finished_at) AS at FROM attempts WHERE psid=? AND status='sent' AND started_at>=?",c.psid,c.ai_reset_at)?.at;
    return last!=null&&at>=last&&at-last<86400000?policy.followup:policy.first;
  }
  receipts(psid){return this.db.prepare("SELECT id,mid,started_at,finished_at,status,reason FROM attempts WHERE psid=? ORDER BY started_at DESC LIMIT 30").all(psid);}
  attempt(id){return this.get('SELECT * FROM attempts WHERE id=?',id);}
  unresolvedAttempt(psid){return this.get("SELECT id,status,started_at FROM attempts WHERE psid=? AND status IN ('sending','unknown') ORDER BY started_at LIMIT 1",psid);}
  ingest(event,delay,now) {return this.tx(()=>this.ingestOne(event,delay,now));}
  ingestBatch(events,delay,now){return this.tx(()=>events.filter(e=>this.ingestOne(e,delay,now)).length);}
  ingestOne(e,delay,now){
    if(this.get('SELECT mid FROM messages WHERE mid=?',e.mid))return false;
    let c=this.conversation(e.psid);
    if(!c&&this.get('SELECT count(*) AS n FROM conversations').n>=5000)throw new Error('Inbox capacity reached');
    this.run("UPDATE metadata SET value=CAST(value AS INTEGER)+1 WHERE key='delivery_seq'");
    const seq=Number(this.get("SELECT value FROM metadata WHERE key='delivery_seq'").value);
    this.run('INSERT INTO messages(mid,psid,direction,text,at,attachment,delivery_seq,images) VALUES(?,?,?,?,?,?,?,?)',e.mid,e.psid,e.direction,e.at<now-CONTENT_LIFE?'':e.text,e.at,e.attachment?1:0,seq,JSON.stringify(e.at<now-CONTENT_LIFE?[]:imageUrls(e.imageUrls)));
    if(!c){
      if(e.direction==='out')this.run("INSERT INTO conversations(psid,owner,state,client_at,updated_at,due_at,reason) VALUES(?,'human','human',0,?,?,?)",e.psid,now,now,'A reply outside this service was detected; Sales paused');
      else this.run('INSERT INTO conversations(psid,client_at,updated_at,due_at,state,reason,review_required) VALUES(?,?,?,?,?,?,?)',e.psid,e.at,now,e.at+this.replyDelay(null,e.at,delay),e.attachment?'attention':'waiting',e.attachment?'Attachment needs owner review':'',e.attachment?1:0);
      return true;
    }
    if(e.direction==='out'){
      const a=e.attemptId?this.attempt(e.attemptId):null;
      if(a&&a.psid===e.psid&&(a.text_hash?textHash(e.text)===a.text_hash:a.text===e.text)&&e.at>=a.started_at-1000){this.finishSend(a.id,e.mid,e.at);return true;}
      const pending=this.unresolvedAttempt(e.psid);
      this.run("UPDATE conversations SET owner='human',state=?,version=version+1,draft='',knowledge='',draft_baseline='',draft_expires_at=NULL,manual=0,reason=?,updated_at=? WHERE psid=?",nextState('human',pending,c.review_required),pending?'Earlier send needs reconciliation':'A reply outside this service was detected; Sales paused',now,e.psid);return true;
    }
    if(e.at<c.client_at)return true;
    const pending=this.unresolvedAttempt(e.psid),review=c.review_required||e.attachment?1:0;
    this.run("UPDATE conversations SET client_at=?,updated_at=?,due_at=?,version=version+1,draft='',knowledge='',draft_baseline='',draft_expires_at=NULL,manual=0,review_required=?,ai_reset_at=CASE WHEN state='closed' THEN ? ELSE ai_reset_at END,state=?,reason=? WHERE psid=?",e.at,now,e.at+this.replyDelay(c,e.at,delay),review,now,nextState(c.owner,pending,review),pending?'Earlier send needs reconciliation':review?'Attachment needs owner review':'',e.psid);
    return true;
  }
  claim(now){return this.tx(()=>{
    const c=this.get("SELECT * FROM conversations c WHERE owner='ai' AND review_required=0 AND state='waiting' AND due_at<=? AND NOT EXISTS(SELECT 1 FROM attempts a WHERE a.psid=c.psid AND a.status IN ('sending','unknown')) ORDER BY due_at LIMIT 1",now);
    if(!c)return null;
    this.run("UPDATE conversations SET state='preparing',updated_at=? WHERE psid=? AND version=?",now,c.psid,c.version);
    return {...c,state:'preparing'};
  });}
  closeInactive(now){
    return Number(this.run("UPDATE conversations SET state='closed',reason='',updated_at=? WHERE owner='ai' AND state='replied' AND review_required=0 AND updated_at<=? AND NOT EXISTS(SELECT 1 FROM attempts a WHERE a.psid=conversations.psid AND a.status IN ('sending','unknown'))",now,now-1800000).changes);
  }
  saveDraft(psid,version,text,knowledge,role,now){
    if(typeof text!=='string'||!text.trim()||text.length>2000)return false;
    return Number(this.run("UPDATE conversations SET state='draft',manual=0,draft=?,knowledge=?,role=?,draft_expires_at=?,draft_baseline='',reason='',updated_at=? WHERE psid=? AND version=? AND owner='ai' AND review_required=0 AND state='preparing'",text,knowledge,role,now+CONTENT_LIFE,now,psid,version).changes)===1;
  }
  editDraft(psid,version,text,knowledge,now){
    if(typeof text!=='string'||!text.trim()||text.length>2000)return false;
    if(this.get("SELECT id FROM attempts WHERE psid=? AND status IN ('sending','unknown')",psid))return false;
    const messages=this.messages(psid,100),incoming=messages.filter(m=>m.direction==='in').at(-1)?.mid??null;
    const baseline=JSON.stringify({incoming,outgoing:[...new Set([...messages.filter(m=>m.direction==='out').map(m=>m.mid),...this.receipts(psid).filter(a=>a.status==='sent'&&a.mid).map(a=>a.mid)])]});
    return Number(this.run("UPDATE conversations SET owner='human',state='draft',manual=1,version=version+1,draft=?,knowledge=?,draft_expires_at=?,draft_baseline=?,reason='Owner-written draft; waiting for explicit send',updated_at=? WHERE psid=? AND version=?",text.trim(),knowledge,now+CONTENT_LIFE,baseline,now,psid,version).changes)===1;
  }
  attention(psid,version,reason,now,role){if(role!==undefined&&!['inquiries','quotes','booking'].includes(role))throw new Error('Invalid Sales role');return Number(this.run("UPDATE conversations SET state='attention',reason=?,updated_at=?,role=COALESCE(?,role) WHERE psid=? AND version=? AND state IN ('waiting','preparing','draft')",reason.slice(0,300),now,role??null,psid,version).changes)===1;}
  takeover(psid,now){return Number(this.run("UPDATE conversations SET owner='human',state=CASE WHEN state IN ('sending','unknown') THEN state ELSE 'human' END,version=version+1,draft='',knowledge='',reason='Owner is handling this conversation',updated_at=? WHERE psid=?",now,psid).changes)===1;}
  resume(psid,delay,now,reviewed=false){
    if(this.get("SELECT id FROM attempts WHERE psid=? AND status IN ('sending','unknown')",psid))throw new Error('Reconcile the earlier send first');
    if(this.conversation(psid)?.review_required&&!reviewed)throw new Error('Review the attachment before resuming Sales');
    const c=this.conversation(psid);if(!c)return false;
    const lastOut=this.get("SELECT MAX(at) AS at FROM (SELECT at FROM messages WHERE psid=? AND direction='out' UNION ALL SELECT finished_at AS at FROM attempts WHERE psid=? AND status='sent')",psid,psid)?.at;
    const answered=lastOut!==null&&lastOut!==undefined&&lastOut>=c.client_at;
    const scheduled=now+(typeof delay==='number'?delay:c.owner==='human'||c.review_required?delay.first:this.replyDelay(c,now,delay));
    const due=c.owner==='ai'&&!c.review_required&&c.state==='attention'?Math.min(c.due_at,scheduled):scheduled;
    return Number(this.run("UPDATE conversations SET owner='ai',manual=0,review_required=0,state=?,version=version+1,draft='',knowledge='',draft_baseline='',draft_expires_at=NULL,reason=?,due_at=?,updated_at=?,ai_reset_at=? WHERE psid=?",answered?'replied':'waiting',answered?'Waiting for the next client message':'',due,now,c.owner==='human'||c.review_required?now:c.ai_reset_at,psid).changes)===1;
  }
  invalidate(now){this.run("UPDATE conversations SET version=version+1,draft='',knowledge='',draft_baseline='',draft_expires_at=NULL,state=CASE WHEN review_required=1 THEN 'attention' ELSE 'waiting' END,reason=CASE WHEN review_required=1 THEN 'Attachment needs owner review' ELSE 'Configuration changed; prepare again' END,updated_at=? WHERE owner='ai' AND state IN ('waiting','preparing','draft','attention')",now);}
  beginSend(psid,version,knowledge,now){return this.tx(()=>{
    const c=this.conversation(psid);
    if(!c||c.version!==version||c.state!=='draft'||c.knowledge!==knowledge||!c.draft||!(c.draft_expires_at>now)||(!c.manual&&c.review_required)||this.get("SELECT id FROM attempts WHERE psid=? AND status IN ('sending','unknown')",psid))return null;
    const id=randomUUID();
    const inbound=this.get("SELECT COALESCE(MAX(delivery_seq),0) AS seq FROM messages WHERE psid=? AND direction='in'",psid).seq;
    this.run("INSERT INTO attempts(id,psid,version,text,knowledge,status,started_at,text_hash,text_expires_at,answered_inbound_seq) VALUES(?,?,?,?,?,'sending',?,?,?,?)",id,psid,version,c.draft,knowledge,now,textHash(c.draft),c.draft_expires_at,inbound);
    this.run("UPDATE conversations SET state='sending',attempt_id=?,updated_at=? WHERE psid=?",id,now,psid);
    return this.attempt(id);
  });}
  finishSend(id,mid,now){return this.tx(()=>this.finishSendOne(id,mid,now));}
  finishSendOne(id,mid,now){
    const a=this.attempt(id);if(!a||a.status==='sent')return false;
    this.run("UPDATE attempts SET status='sent',mid=?,finished_at=?,reason='' WHERE id=?",mid,now,id);
    const c=this.conversation(a.psid);if(!c)return true;
    if(c.version===a.version)this.run("UPDATE conversations SET draft='',knowledge='',draft_baseline='',draft_expires_at=NULL,manual=0 WHERE psid=?",a.psid);
    const state=c.owner==='human'?'human':c.review_required?'attention':c.version===a.version?'replied':'waiting';
    this.run("UPDATE conversations SET state=?,reason=?,attempt_id=NULL,updated_at=? WHERE psid=?",state,c.review_required?'Attachment needs owner review':'',now,a.psid);
    return true;
  }
  failSend(id,reason,now){return this.tx(()=>{
    const a=this.attempt(id);if(!a||a.status==='sent')return;
    this.run("UPDATE attempts SET status='unknown',reason=? WHERE id=?",reason.slice(0,300),id);
    this.run("UPDATE conversations SET state='unknown',reason='Send outcome unknown; check Messenger before another reply',updated_at=? WHERE psid=?",now,a.psid);
  });}
  counts(){return this.db.prepare('SELECT state,count(*) AS count FROM conversations GROUP BY state').all();}
  boundPage(){return this.get("SELECT value FROM metadata WHERE key='page_id'")?.value??null;}
  bindPage(pageId){
    const row=this.get("SELECT value FROM metadata WHERE key='page_id'");
    if(row&&row.value!==pageId)throw new Error('This inbox is bound to another Page; use a separate service instance');
    this.run("INSERT OR IGNORE INTO metadata(key,value) VALUES('page_id',?)",pageId);
  }
  testProof(){return {receipt:!!this.get("SELECT id FROM attempts WHERE status='sent' LIMIT 1"),takeover:!!this.get("SELECT psid FROM conversations WHERE owner='human' LIMIT 1")};}
  prune(now){this.tx(()=>{
    this.run("UPDATE conversations SET client_name='',client_name_at=0 WHERE client_at<?",now-CONTENT_LIFE);
    this.run("UPDATE messages SET text='',images='[]' WHERE at<?",now-30*86400000);
    this.run("UPDATE conversations SET draft='',knowledge='',draft_baseline='',draft_expires_at=NULL,manual=0,version=version+1,state=CASE WHEN state='draft' THEN 'attention' ELSE state END,reason=CASE WHEN state='draft' THEN 'Reply content expired; review required' ELSE reason END WHERE draft_expires_at<=?",now);
    this.run("UPDATE attempts SET text='' WHERE text_expires_at<=?",now);
    this.run("DELETE FROM messages WHERE at<?",now-90*86400000);
    this.run("DELETE FROM attempts WHERE status='sent' AND finished_at<?",now-90*86400000);
    this.run("DELETE FROM conversations WHERE owner='ai' AND state IN ('replied','closed') AND updated_at<? AND NOT EXISTS(SELECT 1 FROM attempts a WHERE a.psid=conversations.psid AND a.status IN ('sending','unknown'))",now-90*86400000);
  });}
}
