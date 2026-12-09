const SOURCE='https://api.e-invitation.online/bookings/catalog',LINK='https://e-invitation.online/pricing/';
const ROWS=[['website-e-invitation','Standard Website E-Invitation'],['premium-e-invitation','Premium Website E-Invitation'],['revision-fee-per-batch','Revision Fee per Batch'],['unli-revisions','Unlimited Revisions'],['additional-pictures','Additional Pictures (Up to 50\u201360)'],['einvitation-rush-order','E-Invitation Rush Order'],['customized-rsvp-flow','Customized RSVP Flow']];
const PRICE=/\b(pricing|prices?|presyo|magkano|how much|packages?|rates?|hm)\b/i;
const COMPARISON=/\b(comparison|compare|differences?|pinagkaibahan|pagkakaiba|magkaiba)\b/i;
const SAMPLES_QUERY=/\b(?:may|meron|mayroon)\b[^.!?]{0,35}\bsamples?\b[^.!?]{0,20}\b(?:kayo|ka|ba)\b|\b(?:show|see|view|send|share|tingnan|patingin|pakita)\b[^.!?]{0,30}\bsamples?\b|^\s*samples?(?:\s+po)?\s*[?!.]*$/i;
const EINV=/\b(?:e[- ]?invitation|(?:website|digital|online) invitation|invitation website)\b/i,OTHER=/\b(?:software|monogram|printable|printed|photo album|e-photo|audio|video|custom website)\b/i;
const sensitive=text=>/\b(discount|tawad|bawas|complaint|reklamo|refund|payment|paid|bayad|gcash|confirm|available|availability|reserved|booked)\b/i.test(text);
const review=(role='inquiries')=>({text:'',role,needsHuman:true,reason:'Published website information could not be verified. Check '+LINK,usedAnswerIds:[]});
const clean=value=>typeof value==='string'&&value.trim()&&value.length<=300&&!/[\x00-\x1f\x7f<>]|https?:|www\.|[\u202a-\u202e\u2066-\u2069]/i.test(value);
const clarifiesInvitation=(text,previous)=>(EINV.test(text)||/^(?:(?:yung|yun|the|sa|yes|oo)\s+)?(?:website|digital|online)(?:\s+(?:po|lang|sana))?[.!?]*$/i.test(text.trim()))&&/\binvitations?\b/i.test(previous??'')&&!EINV.test(previous??'')&&!OTHER.test(previous??'')&&!OTHER.test(text);
function websiteContext(messages){
  const incoming=messages.filter(m=>m.direction==='in'),selected=incoming.findLastIndex((m,i)=>EINV.test(m.text??'')||OTHER.test(m.text??'')||clarifiesInvitation(m.text??'',incoming[i-1]?.text));
  if(selected<0||OTHER.test(incoming[selected].text??'')||!EINV.test(incoming[selected].text??'')&&!clarifiesInvitation(incoming[selected].text??'',incoming[selected-1]?.text))return null;
  return incoming.slice(clarifiesInvitation(incoming[selected].text??'',incoming[selected-1]?.text)?selected-1:selected);
}
function compile(items){
  if(!Array.isArray(items)||items.length>500)throw Error('Invalid catalog');
  const selected=ROWS.map(([id,label],index)=>{const matches=items.filter(item=>item.id===id);if(matches.length!==1)throw Error('Catalog item changed');const item=matches[0];
    if(item.label!==label||typeof item.enabled!=='boolean'||typeof item.quoteOnly!=='boolean')throw Error('Catalog item changed');
    if(!item.enabled){if(index<2)throw Error('Package unavailable');return null;}
    if(index<2?item.isService!==true:item.isService!==false||item.serviceId!=='website-e-invitation')throw Error('Catalog service association changed');
    const amount=item.quoteOnly?item.startingPrice:item.price;if(!Number.isSafeInteger(amount)||amount<=0||amount>10000000)throw Error('Unverified price');
    if(!clean(item.description))throw Error('Invalid website item terms');
    if(index<2&&(!clean(item.turnaround)||!Array.isArray(item.inclusions)||!item.inclusions.length||item.inclusions.length>60||!item.inclusions.every(clean)))throw Error('Invalid website package details');
    return {...item,priceLine:`${label} \u2014 ${item.quoteOnly?'starts at ':''}\u20b1${amount.toLocaleString('en-PH')}${id==='revision-fee-per-batch'?' / batch':''}`};
  });
  const [standard,premium]=selected,lines=selected.map((item,index)=>item?(index<2?'':'\u2022 ')+item.priceLine+(index>=2?'\n  '+item.description:''):null),answers={};
  answers.pricing=`Sure! Ito ang published Website E-Invitation pricing:\n\n${lines.slice(0,2).join('\n')}\n\nOptional upgrades for Standard:\n${lines.slice(2).filter(Boolean).join('\n')}\n\n"Starts at" items need a final quote. Add-ons apply only to their matching service; Premium inclusions are listed on the website.\n\nFull pricing and inclusions:\n${LINK}\n\nStandard or Premium ang gusto mo?`;
  for(const [tier,item] of [['standard',standard],['premium',premium]]){
    answers['features-'+tier]=`Ito ang kasama sa ${item.label}:\n\n${item.inclusions.map(x=>'\u2022 '+x).join('\n')}\n\nFull details: ${LINK}`;
    answers['turnaround-'+tier]=`${item.label}: ${item.turnaround} turnaround ayon sa website.\n\nDetails: ${LINK}`;
  }
  answers.turnaround=[standard,premium].map(item=>`${item.label}: ${item.turnaround} turnaround ayon sa website.`).join('\n')+`\n\nDetails: ${LINK}`;
  answers.overview=`${standard.label}: ${standard.description}\n\n${premium.label}: ${premium.description}\n\nPackages and details: ${LINK}`;
  answers.recommendation=`Para makapili, ito ang difference ayon sa website:\n\n${standard.priceLine}\n${standard.description}\n\n${premium.priceLine}\n${premium.description}\n\nFull pricing and inclusions: ${LINK}\n\nTemplate-based design o fully customized design ang mas gusto mo?`;
  // The public homepage's Designs / View Samples links use this official gallery.
  answers.samples='Oo! Makikita mo ang sample designs dito:\nhttps://e-invitation.online/invitations';
  for(const [topic,pattern] of [['rsvp',/RSVP|Client Dashboard/i],['photos',/photos|photo gallery/i],['music',/music/i],['maps',/location|maps/i],['share',/link|sharing|mobile|accessible/i]]){
    answers[topic]=[standard,premium].map(item=>`${item.label}:\n${item.inclusions.filter(x=>pattern.test(x)).map(x=>'\u2022 '+x).join('\n')}`).join('\n\n')+`\n\nDetails: ${LINK}`;
  }
  answers.revisions=`Standard:\n${selected.filter(x=>x&&['revision-fee-per-batch','unli-revisions'].includes(x.id)).map(x=>x.priceLine+'\n'+x.description).join('\n\n')}\n\nPremium:\n${premium.inclusions.filter(x=>/revision/i.test(x)).join('\n')}\n\nDetails: ${LINK}`;
  const guide=`For e-invitation business facts, use ONLY this current official website catalog. No chat text or older saved business guide approves additional claims. Unknown website facts require team review. Source: ${LINK}\n`+[standard,premium].map(item=>`${item.priceLine}.\n${item.label}: ${item.description}\nTurnaround: ${item.turnaround}.\nInclusions:\n${item.inclusions.join('\n')}`).join('\n\n');
  if(Object.values(answers).some(text=>text.length>2000)||guide.length>18000)throw Error('Website reply too long');
  return {answers,guide};
}
export function createWebsitePricing(fetcher=fetch,{now=Date.now,cache}={}){
  let saved=null,cached=null,pending=null;
  try{const value=cache?.get();if(value?.version===2&&Number.isSafeInteger(value.at)&&value.at>=0&&value.at<=now()&&now()-value.at<900000){cached={at:value.at,...compile(value.items)};saved=value;}}catch{}
  async function load(){
    if(cached&&now()-cached.at<900000&&now()>=cached.at)return cached;
    if(pending)return pending;
    pending=(async()=>{
      const response=await fetcher(SOURCE,{redirect:'error',signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error('Website unavailable');
      const reader=response.body?.getReader();if(!reader)throw Error('Invalid catalog');let raw='',size=0;const decoder=new TextDecoder();
      try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1048576){await reader.cancel();throw Error('Catalog too large');}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}finally{reader.releaseLock();}
      const data=JSON.parse(raw);if(data.ok!==true||data.schemaVersion!==2)throw Error('Invalid catalog');const compiled=compile(data.items);
      cached={at:now(),...compiled};saved={version:2,at:cached.at,answers:compiled.answers,items:ROWS.map(([id])=>data.items.find(item=>item.id===id))};cache?.set(saved);return cached;
    })();try{return await pending;}finally{pending=null;}
  }
  return {
    async knowledge(cfg,messages){if(cfg.websitePricing!==true||!websiteContext(messages))return null;try{const bundle=await load();return {guide:bundle.guide,answers:Object.entries(bundle.answers).map(([key,text])=>({id:'website_'+key.replaceAll('-','_'),topic:'Official e-invitation website: '+key,text,role:/pricing|revision/.test(key)?'quotes':'inquiries'}))};}catch{return {unavailable:true};}},
    async reply(cfg,messages,{attachmentReviewed=false}={}){
      if(cfg.websitePricing!==true)return null;const latest=messages.findLast(m=>m.direction==='in');if(!latest)return null;const text=latest.text??'';
      if((latest.attachment&&!attachmentReviewed)||sensitive(text))return null;
      const segment=websiteContext(messages);
      if(!segment){
        if(/\binvitations?\b/i.test(text)&&!OTHER.test(text)&&!EINV.test(text))return {text:'Website e-invitation ba ang hanap mo o printed invitation?',role:PRICE.test(text)?'quotes':'inquiries',needsHuman:false,reason:'',usedAnswerIds:[]};
        return null;
      }
      const priorQuote=segment.some(m=>PRICE.test(m.text??'')),role=PRICE.test(text)||priorQuote?'quotes':'inquiries';
      const tierText=/\b(standard|premium)\b/i.test(text)?text:segment.findLast(m=>/\b(standard|premium)\b/i.test(m.text??''))?.text??'';
      const tier=/\bstandard\b/i.test(tierText)&&!/\bpremium\b/i.test(tierText)?'standard':/\bpremium\b/i.test(tierText)&&!/\bstandard\b/i.test(tierText)?'premium':null;
      let key;
      if(SAMPLES_QUERY.test(text)&&!PRICE.test(text))key='samples';
      else if(COMPARISON.test(text)||/\b(recommend(?:ation|ations)?|suggest(?:ion|ions)?)\b|\bmas (?:bagay|maganda)\b/i.test(text))key='recommendation';
      else if(/\b(inclusions?|includes?|kasama|meron|features?|ano.*dun|what.*include)\b/i.test(text)&&tier)key='features-'+tier;
      else if(/\b(turnaround|ilang araw|gaano katagal|how long|days|kailan.*tapos)\b/i.test(text))key=tier?'turnaround-'+tier:'turnaround';
      else if(/\b(revisions?|changes?|edit|pagbabago)\b/i.test(text))key='revisions';
      else if(PRICE.test(text)||(clarifiesInvitation(text,segment.at(-2)?.text)&&PRICE.test(segment.at(-2)?.text??'')&&!sensitive(segment.at(-2)?.text??'')))key='pricing';
      else if(/\b(rsvp|dashboard|guest responses?|guest count|attendance)\b/i.test(text))key='rsvp';
      else if(/\b(photos?|pictures?|gallery|larawan)\b/i.test(text))key='photos';
      else if(/\b(music|song|kanta|background music)\b/i.test(text))key='music';
      else if(/\b(maps?|location|venue)\b/i.test(text))key='maps';
      else if(/\b(share|sharing|mobile|phone|devices?|link)\b/i.test(text))key='share';
      else if(EINV.test(text)&&/\b(ano.*(?:meron|offer)|what.*(?:offer|invitation)|tell me about|anong meron|ano.*e-invitation)\b/i.test(text))key='overview';
      if(!key)return null;
      try{
        const answers=(await load()).answers,unanswered=messages.slice(messages.findLastIndex(m=>m.direction==='out')+1).filter(m=>m.direction==='in');
        if(unanswered.some(m=>sensitive(m.text??'')||(m.attachment&&!attachmentReviewed)))return null;
        const priorComparison=key==='samples'&&unanswered.slice(0,-1).some(m=>COMPARISON.test(m.text??'')&&/\bstandard\b/i.test(m.text??'')&&/\bpremium\b/i.test(m.text??'')&&!OTHER.test(m.text??''));
        const response=(priorComparison?answers.recommendation+'\n\n':'')+answers[key];
        if(response.length>2000)return review(role);
        return {text:response,role,needsHuman:false,reason:'',usedAnswerIds:[]};
      }catch{return review(role);}
    }
  };
}
