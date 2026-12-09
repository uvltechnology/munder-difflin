import { createHash,randomBytes } from 'node:crypto';
import { mkdirSync,existsSync,lstatSync,readFileSync,openSync,writeFileSync,fsyncSync,closeSync,renameSync,chmodSync } from 'node:fs';
import { dirname,resolve } from 'node:path';
import { ID } from './protocol.mjs';

const keys=['pageId','appId','graphVersion','pageToken','appSecret','geminiKey','geminiModel','graceSeconds','followupSeconds','websitePricing','answers','suiteCoordinated','businessGuide'];
const secrets=['pageToken','appSecret','geminiKey'];
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export const ROLES=['inquiries','quotes','booking'];
export class SalesConfig {
  constructor(file){
    this.file=resolve(file);const dir=dirname(this.file);
    if(existsSync(dir)&&lstatSync(dir).isSymbolicLink())throw new Error('Configuration directory cannot be a symlink');
    mkdirSync(dir,{recursive:true,mode:0o700});chmodSync(dir,0o700);
    if(existsSync(this.file)&&lstatSync(this.file).isSymbolicLink())throw new Error('Configuration cannot be a symlink');
    const defaults={revision:1,mode:'draft',pageId:'',appId:'',graphVersion:'',pageToken:'',appSecret:'',geminiKey:'',geminiModel:'',graceSeconds:300,followupSeconds:15,websitePricing:false,answers:[],businessGuide:'',suiteCoordinated:false,approvedHash:'',verifyToken:randomBytes(32).toString('hex'),metaCheck:null,geminiCheck:null,webhookAt:null,lastEventAt:null};
    this.data=existsSync(this.file)?{...defaults,...JSON.parse(readFileSync(this.file,'utf8'))}:defaults;
    this.validate(this.data);if(!['off','draft','auto'].includes(this.data.mode)||!Number.isSafeInteger(this.data.revision)||typeof this.data.verifyToken!=='string'||this.data.verifyToken.length<32)throw new Error('Invalid stored configuration');
    this.persist();
  }
  validate(c){
    for(const k of ['pageId','appId'])if(typeof c[k]!=='string'||(c[k]&&!ID.test(c[k])))throw new Error('Invalid '+k);
    if(typeof c.graphVersion!=='string'||(c.graphVersion&&!/^v\d{1,3}\.0$/.test(c.graphVersion)))throw new Error('Invalid Graph API version');
    if(typeof c.geminiModel!=='string'||(c.geminiModel&&!/^[a-zA-Z0-9._-]{1,100}$/.test(c.geminiModel)))throw new Error('Invalid Gemini model');
    for(const k of secrets)if(typeof c[k]!=='string'||c[k].length>8192||/[\x00-\x20\x7f]/.test(c[k]))throw new Error('Invalid credential '+k);
    if(!Number.isInteger(c.graceSeconds)||c.graceSeconds<30||c.graceSeconds>3600)throw new Error('Reply delay must be 30–3600 seconds');
    if(!Number.isInteger(c.followupSeconds)||c.followupSeconds<5||c.followupSeconds>3600)throw new Error('Follow-up delay must be 5–3600 seconds');
    if(typeof c.websitePricing!=='boolean')throw new Error('Invalid website pricing setting');
    if(typeof c.suiteCoordinated!=='boolean')throw new Error('Confirm the existing automation configuration');
    if(typeof c.businessGuide!=='string'||c.businessGuide.length>20000)throw new Error('Business guide must be at most 20000 characters');
    if(!Array.isArray(c.answers)||c.answers.length>60)throw new Error('Use at most 60 approved answers');
    const ids=new Set();
    for(const a of c.answers){
      if(!a||typeof a.id!=='string'||! /^[a-zA-Z0-9_-]{1,40}$/.test(a.id)||a.id==='none'||ids.has(a.id)||typeof a.topic!=='string'||!a.topic.trim()||a.topic.length>300||typeof a.text!=='string'||!a.text.trim()||a.text.length>2000||!ROLES.includes(a.role))throw new Error('Each answer needs a unique ID, topic, reply and Sales role');
      ids.add(a.id);
    }
  }
  persist(data=this.data){
    const tmp=this.file+'.tmp-'+randomBytes(6).toString('hex');
    const fd=openSync(tmp,'wx',0o600);try{writeFileSync(fd,JSON.stringify(data,null,2));fsyncSync(fd);}finally{closeSync(fd);}
    renameSync(tmp,this.file);
  }
  save(next){this.persist(next);this.data=next;}
  get(){return structuredClone(this.data);}
  update(patch){
    if(!patch||typeof patch!=='object'||Array.isArray(patch)||Object.keys(patch).some(k=>!keys.includes(k)))throw new Error('Unknown configuration field');
    const next={...this.data,...patch};this.validate(next);
    next.answers=next.answers.map(({id,topic,text,role})=>({id,topic:topic.trim(),text:text.trim(),role}));
    next.mode='draft';next.revision++;
    this.save(next);return this.view();
  }
  knowledgeHash(){return this.data.websitePricing?hash([this.data.answers,this.data.businessGuide,'published-website-pricing-v1']):this.data.businessGuide?hash([this.data.answers,this.data.businessGuide]):hash(this.data.answers);}
  metaFingerprint(){const c=this.data;return hash([c.pageId,c.appId,c.graphVersion,c.pageToken,c.appSecret]);}
  geminiFingerprint(){return hash([this.data.geminiModel,this.data.geminiKey]);}
  approveKnowledge(){if(!this.data.answers.length)throw new Error('Add owner-approved answers first');this.save({...this.get(),approvedHash:this.knowledgeHash(),revision:this.data.revision+1,mode:'draft'});}
  recordMeta(page){if(page?.id!==this.data.pageId)throw new Error('Wrong Page');this.save({...this.get(),metaCheck:{fingerprint:this.metaFingerprint(),name:page.name,at:Date.now()}});}
  recordGemini(){this.save({...this.get(),geminiCheck:{fingerprint:this.geminiFingerprint(),at:Date.now()}});}
  recordSubscription(){this.save({...this.get(),subscription:{fingerprint:this.metaFingerprint(),at:Date.now()}});}
  recordWebhook(){this.save({...this.get(),webhookAt:{fingerprint:this.metaFingerprint(),at:Date.now()}});}
  recordEvent(){this.save({...this.get(),lastEventAt:{fingerprint:this.metaFingerprint(),at:Date.now()}});}
  problems(){
    const c=this.data,out=[];
    if(!c.pageId||!c.appId||!c.graphVersion||!c.pageToken||!c.appSecret)out.push('Complete Meta app, Page and credentials');
    if(c.metaCheck?.fingerprint!==this.metaFingerprint())out.push('Check the Meta Page connection');
    if(!c.geminiKey||!c.geminiModel||c.geminiCheck?.fingerprint!==this.geminiFingerprint())out.push('Check the Gemini API connection');
    if(c.webhookAt?.fingerprint!==this.metaFingerprint())out.push('Verify the public callback in Meta');
    if(c.subscription?.fingerprint!==this.metaFingerprint())out.push('Subscribe this app to Page messages and echoes');
    if(c.lastEventAt?.fingerprint!==this.metaFingerprint())out.push('Receive a real signed tester message');
    if(!c.answers.length||c.approvedHash!==this.knowledgeHash())out.push('Approve the current Sales answers');
    if(!c.suiteCoordinated)out.push('Confirm existing Meta Business Suite automation coordination');
    return out;
  }
  setMode(mode,proof={}){
    if(!['off','draft','auto'].includes(mode))throw new Error('Invalid reply mode');
    if(mode==='auto'){
      const missing=this.problems();if(!proof.receipt)missing.push('Complete one authorized test reply');if(!proof.takeover)missing.push('Test human takeover');
      if(missing.length)throw new Error(missing.join('; '));
    }
    this.save({...this.get(),mode,revision:this.data.revision+1});
  }
  view(){const c=this.get();for(const k of secrets){c['has'+k[0].toUpperCase()+k.slice(1)]=!!c[k];delete c[k];}
    c.knowledgeApproved=!!c.answers.length&&c.approvedHash===this.knowledgeHash();
    c.pageName=c.metaCheck?.fingerprint===this.metaFingerprint()?c.metaCheck.name:'';
    c.problems=this.problems();delete c.approvedHash;delete c.metaCheck?.fingerprint;delete c.geminiCheck?.fingerprint;delete c.webhookAt?.fingerprint;delete c.lastEventAt?.fingerprint;delete c.subscription?.fingerprint;
    return c;
  }
}
