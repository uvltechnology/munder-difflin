import {createHash,randomBytes} from 'node:crypto';
import {constants,openSync,closeSync,writeSync,fsyncSync,readFileSync,lstatSync,mkdirSync,chmodSync,renameSync,rmSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const probe=promisify(execFile);
const MAX=100*1024*1024;
export function inspectMedia(bytes,mime){
  if(mime==='image/jpeg'){
    if(bytes.length<12||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)throw new Error('Invalid JPEG media');
    let i=2;while(i+8<bytes.length){if(bytes[i++]!==255)throw new Error('Invalid JPEG marker');let marker=bytes[i++];while(marker===255)marker=bytes[i++];if(marker===218)break;const size=bytes.readUInt16BE(i);if(size<2||i+size>bytes.length)break;
      if([192,193,194].includes(marker)){const height=bytes.readUInt16BE(i+3),width=bytes.readUInt16BE(i+5);if(width<1||height<1||width>20000||height>20000||width*height>80000000)throw new Error('JPEG dimensions exceed limits');return {width,height};}i+=size;
    }throw new Error('JPEG dimensions could not be validated');
  }
  if(mime==='video/mp4'){
    if(bytes.length<24||bytes.toString('ascii',4,8)!=='ftyp'||!['isom','iso2','mp41','mp42','avc1','M4V ','qt  '].includes(bytes.toString('ascii',8,12)))throw new Error('Invalid MP4 media');return {width:null,height:null};
  }
  throw new Error('Use JPEG images or MP4 video; convert before approval');
}
export class MarketingMedia {
  constructor({store,dir,origin,now=Date.now}){this.store=store;this.dir=resolve(dir);this.origin=origin;this.now=now;this.uploads=0;if(existsSync(this.dir)&&lstatSync(this.dir).isSymbolicLink())throw new Error('Unsafe media directory');mkdirSync(this.dir,{recursive:true,mode:0o700});chmodSync(this.dir,0o700);
    store.db.exec(`CREATE TABLE IF NOT EXISTS marketing_media(id TEXT PRIMARY KEY,mime TEXT NOT NULL,bytes INTEGER NOT NULL,width INTEGER,height INTEGER,created_at INTEGER NOT NULL);CREATE TABLE IF NOT EXISTS marketing_grants(hash TEXT PRIMARY KEY,media TEXT NOT NULL,job TEXT NOT NULL,expires INTEGER NOT NULL);`);
  }
  async upload(stream,mime){
    if(!['image/jpeg','video/mp4'].includes(mime))throw new Error('Use JPEG images or MP4 video');if(this.uploads>=2)throw new Error('Two uploads are already running; wait');
    if(Number(this.store.get('SELECT COALESCE(SUM(bytes),0) AS n FROM marketing_media').n)>1024*1024*1024)throw new Error('Private media storage limit reached');
    this.uploads++;const tmp=join(this.dir,randomBytes(16).toString('hex')+'.tmp');let fd,size=0;const hash=createHash('sha256'),started=Date.now(),timeout=setTimeout(()=>stream.destroy(new Error('Media upload timed out')),120000);timeout.unref();
    try{fd=openSync(tmp,'wx',0o600);for await(const chunk of stream){size+=chunk.length;if(size>MAX)throw new Error('Media too large; limit is 100 MiB');if(Date.now()-started>120000)throw new Error('Media upload timed out');writeSync(fd,chunk);hash.update(chunk);}fsyncSync(fd);closeSync(fd);fd=undefined;
      const bytes=readFileSync(tmp),dimensions=inspectMedia(bytes,mime),id=hash.digest('hex'),dest=join(this.dir,id);
      if(!this.store.get('SELECT id FROM marketing_media WHERE id=?',id)&&(Number(this.store.get('SELECT COALESCE(SUM(bytes),0) AS n FROM marketing_media').n)+size>1024*1024*1024||this.store.get('SELECT count(*) n FROM marketing_media').n>=1000))throw new Error('Private media storage limit reached');
      if(existsSync(dest)){this.read(id);rmSync(tmp);}else renameSync(tmp,dest);
      this.store.run('INSERT OR IGNORE INTO marketing_media VALUES(?,?,?,?,?,?)',id,mime,size,dimensions.width,dimensions.height,this.now());return this.meta(id);
    }finally{clearTimeout(timeout);if(fd!==undefined)closeSync(fd);rmSync(tmp,{force:true});this.uploads--;}
  }
  meta(id){if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id))throw new Error('Invalid media ID');const m=this.store.get('SELECT * FROM marketing_media WHERE id=?',id);if(!m)throw new Error('Media not found');return {...m,sha256:m.id};}
  read(id){this.meta(id);const path=join(this.dir,id),stat=lstatSync(path);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>MAX)throw new Error('Unsafe or changed media file');const fd=openSync(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0));try{const bytes=readFileSync(fd);if(createHash('sha256').update(bytes).digest('hex')!==id)throw new Error('Media changed since upload');return bytes;}finally{closeSync(fd);}}
  async videoInfo(id){
    if(this.meta(id).mime!=='video/mp4')throw new Error('TikTok requires MP4 media');this.read(id);
    let info;try{const r=await probe(process.platform==='win32'?'ffprobe':'/usr/bin/ffprobe',['-v','error','-show_entries','format=duration:stream=codec_type,width,height,avg_frame_rate','-of','json',join(this.dir,id)],{timeout:10000,maxBuffer:65536,windowsHide:true});info=JSON.parse(r.stdout);}catch{throw new Error('Video metadata could not be verified on the server');}
    const video=info.streams?.find(s=>s.codec_type==='video'),parts=String(video?.avg_frame_rate).split('/').map(Number);
    return {width:Number(video?.width),height:Number(video?.height),duration:Number(info.format?.duration),fps:parts.length===2?parts[0]/parts[1]:parts[0]};
  }
  grant(id,job,life=3600000){this.read(id);const token=randomBytes(32).toString('hex'),expires=this.now()+Math.min(life,3600000);this.store.run('DELETE FROM marketing_grants WHERE expires<=?',this.now());this.store.run('INSERT INTO marketing_grants VALUES(?,?,?,?)',createHash('sha256').update(token).digest('hex'),id,job,expires);return {url:this.origin+'/marketing-media/'+token,expires};}
  fromGrant(token){if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw new Error('Invalid media grant');const row=this.store.get('SELECT * FROM marketing_grants WHERE hash=? AND expires>?',createHash('sha256').update(token).digest('hex'),this.now());if(!row)throw new Error('Invalid or expired media grant');return this.meta(row.media);}
}
