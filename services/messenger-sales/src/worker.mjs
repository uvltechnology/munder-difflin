const WINDOW=86400000;
export class SalesWorker {
  constructor({store,config,providers,now=Date.now}){this.store=store;this.config=config;this.providers=providers;this.now=now;this.busy=false;this.sending=new Set();}
  async tick(){
    if(this.busy)return;
    this.store.closeInactive(this.now());
    if(this.config.get().mode==='off')return;
    const cfg=this.config.get();
    if(!cfg.geminiKey||!cfg.geminiModel||!cfg.answers.length||cfg.approvedHash!==this.config.knowledgeHash())return;
    this.busy=true;
    try{
      const work=this.store.claim(this.now());if(!work)return;
      if(this.now()-work.client_at>=WINDOW){this.store.attention(work.psid,work.version,'Messaging window expired; owner review required',this.now());return;}
      try{
        const contextual=typeof this.providers.compose==='function';
        const result=contextual?await this.providers.compose(cfg,this.store.messages(work.psid,30),{attachmentReviewed:work.review_required===0}):await this.providers.select(cfg,this.store.messages(work.psid,20),cfg.answers);
        if(this.config.get().revision!==cfg.revision){this.store.attention(work.psid,work.version,'Configuration changed during preparation',this.now());return;}
        if(contextual&&result?.needsHuman===true){this.store.attention(work.psid,work.version,result.reason||'The team needs to review this inquiry',this.now(),result.role);return;}
        const answer=contextual&&result?.needsHuman===false&&['inquiries','quotes','booking'].includes(result.role)&&typeof result.text==='string'?{text:result.text,role:result.role}:cfg.answers.find(a=>a.id===result?.replyId);
        if(!answer){this.store.attention(work.psid,work.version,'No approved answer fits this inquiry; owner review required',this.now());return;}
        if(!this.store.saveDraft(work.psid,work.version,answer.text,this.config.knowledgeHash(),answer.role,this.now()))return;
        if(cfg.mode==='auto')await this.approve(work.psid,work.version,true);
      }catch{this.store.attention(work.psid,work.version,'Reply preparation failed; check connections and review this inquiry',this.now());}
    }finally{this.busy=false;}
  }
  async approve(psid,version,automatic=false){
    if(this.sending.has(psid))throw new Error('A reply attempt is already in progress');
    const c=this.store.conversation(psid),cfg=this.config.get();
    if(!c||c.version!==version||c.state!=='draft')throw new Error('Draft changed; reload the conversation');
    if((cfg.mode==='off'&&!c.manual)||(!c.manual&&c.review_required)||(automatic&&(cfg.mode!=='auto'||this.config.problems().length||c.manual||c.owner!=='ai')))throw new Error('Sales sending is not ready');
    if(this.now()-c.client_at>=WINDOW){this.store.attention(psid,version,'Messaging window expired',this.now());throw new Error('Messaging window expired');}
    if(!cfg.pageToken||!cfg.pageId||!this.config.view().pageName||(!c.manual&&cfg.approvedHash!==this.config.knowledgeHash())||c.knowledge!==this.config.knowledgeHash())throw new Error('Draft, Page connection or approved knowledge changed');
    this.sending.add(psid);
    try{
      const incoming=this.store.messages(psid,100).filter(m=>m.direction==='in').at(-1);
      const check=await this.providers.preflight(cfg,c,incoming);
      if(!check?.ok){if(!c.manual)this.store.takeover(psid,this.now());throw new Error('A reply or newer message was detected; review and save the draft again');}
      if(this.config.get().revision!==cfg.revision||this.now()-c.client_at>=WINDOW)throw new Error('Configuration or messaging window changed');
      const attempt=this.store.beginSend(psid,version,c.knowledge,this.now());
      if(!attempt)throw new Error('Draft changed; reload the conversation');
      try{
        const receipt=await this.providers.send(cfg,attempt);
        if(typeof receipt?.mid!=='string'||!receipt.mid||receipt.mid.length>200)throw new Error('Missing send receipt');
        this.store.finishSend(attempt.id,receipt.mid,this.now());
      }catch{
        this.store.failSend(attempt.id,'Provider outcome unknown',this.now());
        throw new Error('Send outcome unknown; check Messenger before another reply');
      }
    }finally{this.sending.delete(psid);}
  }
}
