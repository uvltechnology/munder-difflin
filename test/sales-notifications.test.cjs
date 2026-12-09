const test=require('node:test'),assert=require('node:assert/strict'),load=require('./load-ts.cjs');
test('new messages and read-but-blocked handoffs notify once; read acknowledgements and unchanged polling do not',()=>{
 const {salesInboxAlerts}=load('src/shared/salesInbox.ts');const first={roles:['inquiries','quotes'],unread:{inquiries:1,quotes:0},totals:{inquiries:1,quotes:0},needsAnswer:{inquiries:0,quotes:0},latestInboundSeq:{inquiries:5,quotes:0}};
 assert.deepEqual(salesInboxAlerts(null,first),['inquiries']);assert.deepEqual(salesInboxAlerts(first,first),[]);
 const read={...first,unread:{inquiries:0,quotes:0}};assert.deepEqual(salesInboxAlerts(first,read),[]);
 const moved={...read,totals:{inquiries:0,quotes:1},needsAnswer:{quotes:1},latestInboundSeq:{inquiries:0,quotes:5}};assert.deepEqual(salesInboxAlerts(read,moved),['quotes']);assert.deepEqual(salesInboxAlerts(moved,moved),[]);
 const unavailable={...moved,roles:['inquiries']};assert.deepEqual(salesInboxAlerts(read,unavailable),[]);
});
test('opening the destination role selects Feldt and the client conversations tab without marking anything read',()=>{
 const {openSalesRole}=load('src/renderer/src/components/sales/salesNavigation.ts');const state={agents:[{id:'lock',name:'Lockon'},{id:'felt',name:'Feldt'}],fullscreenAgentId:null,select(id){this.selectedId=id},setSidebarTab(tab){this.tab=tab},refocusFullscreen(){throw Error('Unexpected')}};
 assert.equal(openSalesRole(state,'quotes'),true);assert.equal(state.selectedId,'felt');assert.equal(state.tab,'conversations');assert.equal(openSalesRole(state,'booking'),false);
});

test('durable role notice catches balanced read handoffs and deduplicates a repeated poll',()=>{const {salesInboxAlerts}=load('src/shared/salesInbox.ts');const before={roles:['quotes'],unread:{quotes:0},needsAnswer:{quotes:1},totals:{quotes:2},latestInboundSeq:{quotes:3},noticeRevision:{quotes:5}},after={...before,noticeRevision:{quotes:6}};assert.deepEqual(salesInboxAlerts(before,after),['quotes']);assert.deepEqual(salesInboxAlerts(after,after),[]);});
