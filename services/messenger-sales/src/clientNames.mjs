const DAY=86400000;
export function cleanClientName(value){return typeof value==='string'?value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim().slice(0,200):'';}
export class ClientNames{
  constructor({store,config,providers,now=Date.now}){Object.assign(this,{store,config,providers,now});this.pending=new Map();this.retryAt=new Map();this.closed=false;}
  refresh(rows){
    if(this.closed||typeof this.providers.clientName!=='function')return;
    const cfg=this.config.get();if(!cfg.pageId||!cfg.pageToken)return;
    for(const [id,until] of this.retryAt)if(until<=this.now())this.retryAt.delete(id);
    for(const row of rows){
      if(this.pending.size>=2)break;
      const c=this.store.conversation(row.psid),time=this.now();
      if(!c||c.client_at<time-30*DAY||c.client_name_at>time-DAY||this.pending.has(c.psid)||(this.retryAt.get(c.psid)??0)>time)continue;
      this.retryAt.set(c.psid,time+15*60000);
      const request=Promise.resolve().then(()=>this.providers.clientName(cfg,c.psid)).then(value=>{
        if(this.closed||this.config.get().revision!==cfg.revision)return;
        const name=cleanClientName(value);if(name)this.store.setClientName(c.psid,name,this.now());
      }).catch(()=>{}).finally(()=>{this.pending.delete(c.psid);});
      this.pending.set(c.psid,request);
    }
  }
  async close(){this.closed=true;await Promise.allSettled(this.pending.values());}
}
