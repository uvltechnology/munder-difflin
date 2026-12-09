export class MetaAccounts{
  constructor({config,providers,now=Date.now}){this.config=config;this.providers=providers;this.now=now;this.cached=null;this.fingerprint='';this.next=0;this.pending=null;this.closed=false;}
  status(){
    const fingerprint=this.config.metaFingerprint();
    if(this.fingerprint!==fingerprint){this.cached=null;this.next=0;}
    const cfg=this.config.get();
    if(!['pageId','appId','pageToken','appSecret','graphVersion'].every(key=>typeof cfg[key]==='string'&&cfg[key].trim()))return {state:'unavailable',checkedAt:null,facebook:null,instagram:null};
    if(!this.closed&&!this.pending&&this.now()>=this.next&&typeof this.providers.socialAccounts==='function'){
      this.fingerprint=fingerprint;this.next=this.now()+30000;
      this.pending=this.providers.socialAccounts(cfg).then(accounts=>{if(this.closed||this.config.metaFingerprint()!==fingerprint)return;this.cached={state:'verified',...accounts};this.next=this.now()+300000;}).catch(()=>{if(!this.closed&&this.config.metaFingerprint()===fingerprint)this.cached={state:'unavailable',checkedAt:this.cached?.checkedAt??null,facebook:this.cached?.facebook??null,instagram:this.cached?.instagram??null};}).finally(()=>{this.pending=null;});
    }
    return this.cached??{state:'checking',checkedAt:null,facebook:null,instagram:null};
  }
  async close(){this.closed=true;await this.pending;}
}
