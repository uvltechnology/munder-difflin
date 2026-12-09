const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server'),load=require('./load-ts.cjs');
const NOW=1_800_000_000_000;
const row={psid:'123',clientName:'Ana Reyes',role:'inquiries',owner:'ai',state:'attention',version:1,client_at:NOW,updated_at:NOW,due_at:NOW+300000,review_required:1,reason:'Image needs review',lastMessage:'Photo',lastMessageAt:NOW,lastInboundSeq:1,seenInboundSeq:0,unread:2};
function component(file,inbox,states=[]){let stateIndex=0;const fakeReact={...React,useState:initial=>[stateIndex<states.length?states[stateIndex++]:initial,()=>{}],useRef:v=>({current:v}),useEffect(){}};
 const req=id=>id==='react'?fakeReact:id==='react/jsx-runtime'?require(id):id==='@shared/salesInbox'?load('src/shared/salesInbox.ts'):id.endsWith('useSalesInbox')?{useSalesInbox:()=>inbox,refreshSalesInbox(){}}:id==='../../store/store'?{useStore:{getState:()=>({})}}:id==='./salesNavigation'?{openSalesConversation(){}}:id==='./SalesImage'?{SalesImage:props=>React.createElement('img',{src:props.url,alt:'Client image '+(props.index+1)})}:{};
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;const m={exports:{}};new Function('module','exports','require',code)(m,m.exports,req);return m.exports;
}
test('actual conversation view shows a client name, image previews, assignment and explicit read state',()=>{
 const inbox={connected:true,verifiedAt:NOW,status:{unread:{inquiries:2},mode:'draft',ready:true,serverNow:NOW}};
 const detail={conversation:row,messages:[{mid:'m1',direction:'in',text:'Photo',at:NOW,attachment:1,delivery_seq:1,seen:0,imageUrls:['https://scontent.xx.fbcdn.net/photo.jpg']}],nextMessageCursor:null,draft:'',receipts:[]};
 const {SalesConversations}=component('src/renderer/src/components/sales/SalesConversations.tsx',inbox,[{conversations:[row],total:1,nextCursor:null},detail,'',NOW,false]);
 const html=renderToStaticMarkup(React.createElement(SalesConversations,{role:'inquiries'}));assert.match(html,/<h3>Ana Reyes<\/h3>/);assert.match(html,/<strong>Ana Reyes<\/strong>/);assert.match(html,/Client image 1/);assert.match(html,/2 unread/);assert.match(html,/Assigned: Lockon/);assert.match(html,/Image received/);
});
test('employee card badges show changing unread numbers without marking a conversation read',()=>{
 const inbox={connected:true,status:{roles:['inquiries'],unread:{inquiries:2}}};const {SalesUnreadBadge}=component('src/renderer/src/components/sales/SalesUnreadBadge.tsx',inbox);
 const render=()=>renderToStaticMarkup(React.createElement(SalesUnreadBadge,{member:{name:'Lockon'},agentId:'lockon'}));assert.match(render(),/2 unread/);assert.match(render(),/background:#2563eb/);inbox.status.unread.inquiries=3;assert.match(render(),/3 unread/);inbox.status.unread.inquiries=0;assert.match(render(),/Inbox/);assert.doesNotMatch(render(),/background:#2563eb/);
});
test('a read pricing inquiry still shows Feldt needs-answer badge and visible Sales inbox navigation',()=>{
 const inbox={connected:true,verifiedAt:NOW,status:{roles:['inquiries','quotes','booking'],unread:{inquiries:0,quotes:0},totals:{inquiries:0,quotes:1,booking:0},needsAnswer:{quotes:1},mode:'auto',ready:true,serverNow:NOW}};
 const {SalesUnreadBadge}=component('src/renderer/src/components/sales/SalesUnreadBadge.tsx',inbox);
 const badge=renderToStaticMarkup(React.createElement(SalesUnreadBadge,{member:{name:'Feldt'},agentId:'feldt'}));assert.match(badge,/1 needs your answer/);assert.doesNotMatch(badge,/Inbox · read/);
 const {SalesConversations}=component('src/renderer/src/components/sales/SalesConversations.tsx',inbox,[{conversations:[],total:0,nextCursor:null},null,'',NOW,false]);
 const html=renderToStaticMarkup(React.createElement(SalesConversations,{role:'inquiries'}));assert.match(html,/Sales inboxes/);assert.match(html,/Feldt/);assert.match(html,/1 chat/);assert.match(html,/1 needs your answer/);
});

test('a handled staff conversation stays visibly paused without asking for another answer',()=>{
 const {salesNextAction}=load('src/shared/salesInbox.ts');const handled={...row,owner:'human',state:'human',pendingClientReply:false,lastMessage:'Thank u'};
 const action=salesNextAction(handled,NOW,'auto',true);assert.equal(action.label,'Handled by team');assert.equal(action.tone,'neutral');assert.match(action.detail,/paused/i);
 assert.equal(salesNextAction({...handled,state:'unknown'},NOW,'auto',true).label,'Needs your answer');
 assert.equal(salesNextAction({...handled,state:'draft'},NOW,'auto',true).tone,'attention');
});
test('a client attachment offers review while Page attachments never claim to be client images needing review',()=>{
 const inbox={connected:true,verifiedAt:NOW,status:{unread:{inquiries:0},mode:'auto',ready:true,serverNow:NOW}};
 const detail={conversation:row,messages:[{mid:'page-image',direction:'out',text:'Sent sample',at:NOW,attachment:1,delivery_seq:2,seen:1,imageUrls:[]}],nextMessageCursor:null,draft:'',receipts:[]};
 const {SalesConversations}=component('src/renderer/src/components/sales/SalesConversations.tsx',inbox,[{conversations:[row],total:1,nextCursor:null},detail,'',NOW,false]);
 const html=renderToStaticMarkup(React.createElement(SalesConversations,{role:'inquiries'}));assert.match(html,/Review attachment in inbox/);assert.match(html,/Attachment sent by Page/);assert.doesNotMatch(html,/Attachment - needs review in Messenger/);
});

test('an incoming attachment without a safe preview directs the owner to the original in Messenger',()=>{
 const inbox={connected:true,verifiedAt:NOW,status:{unread:{inquiries:1},mode:'auto',ready:true,serverNow:NOW}};
 const detail={conversation:row,messages:[{mid:'file',direction:'in',text:'[Attachment: owner review required]',at:NOW,attachment:1,delivery_seq:1,seen:0,imageUrls:[]}],nextMessageCursor:null,draft:'',receipts:[]};
 const {SalesConversations}=component('src/renderer/src/components/sales/SalesConversations.tsx',inbox,[{conversations:[row],total:1,nextCursor:null},detail,'',NOW,false]);
 const html=renderToStaticMarkup(React.createElement(SalesConversations,{role:'inquiries'}));assert.match(html,/original attachment in Messenger/);assert.match(html,/Review attachment/);assert.match(html,/\[Attachment received\]/);assert.doesNotMatch(html,/Open the client attachment below/);
});
