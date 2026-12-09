import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
class Element{
 constructor(tag,text=''){this.tag=tag;this.textContent=text;this.children=[];this.attrs={};}
 append(...children){this.children.push(...children);}
 setAttribute(k,v){this.attrs[k]=v;}
 addEventListener(){}
}
const text=n=>typeof n==='object'?n.textContent+' '+n.children.map(text).join(' '):String(n??'');
function render(conversation,messages){
 const app=new Element('main'),context=vm.createContext({Node:Element,document:{querySelector:()=>app,createElement:t=>new Element(t),createTextNode:s=>new Element('#text',s),addEventListener(){},hidden:true,hasFocus:()=>false},window:{addEventListener(){}},location:{hash:''},fetch:()=>new Promise(()=>{}),setInterval(){},requestAnimationFrame(){},Date,URL,console});
 vm.runInContext(readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),context);
 context.fixture={conversation,messages,receipts:[],unresolvedAttempt:null,nextMessageCursor:null};
 vm.runInContext("detail=fixture;selected=fixture.conversation.psid;state={conversations:[fixture.conversation],total:1,nextCursor:null,config:{mode:'auto',problems:[]}};renderInbox();",context);
 return text(app);
}
const row={psid:'123',role:'inquiries',owner:'ai',state:'attention',review_required:1,reason:'Attachment needs owner review',clientName:'Ana',unread:1};
test('the protected inbox gives an original-Messenger destination when an attachment has no image preview',()=>{
 const result=render(row,[{mid:'file',direction:'in',text:'[Attachment: owner review required]',attachment:1,imageUrls:[]}]);
 assert.match(result,/original attachment in Messenger/);assert.match(result,/Reviewed attachment; resume Sales/);assert.match(result,/Review attachment/);assert.doesNotMatch(result,/Open the client attachment below/);
});
test('the protected inbox displays team handling and outgoing attachments without a false client review claim',()=>{
 const result=render({...row,state:'human',owner:'human',pendingClientReply:false},[{mid:'page',direction:'out',text:'[Attachment: owner review required]',attachment:1,imageUrls:[]}]);
 assert.match(result,/Handled by team/);assert.match(result,/Sales remains paused/);assert.match(result,/\[Page attachment\]/);assert.doesNotMatch(result,/Next action: Review attachment|Next action: Needs your answer/);
});
