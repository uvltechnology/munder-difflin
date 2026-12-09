const test=require('node:test');const assert=require('node:assert/strict');const load=require('./load-ts.cjs');
const model=()=>load('src/shared/salesInbox.ts');
test('canonical sales roles and next actions distinguish unread, preparation, review and delivery',()=>{
  const {salesRoleFor,salesNextAction}=model();assert.equal(salesRoleFor({name:'Lockon'}),'inquiries');assert.equal(salesRoleFor({name:'Feldt'}),'quotes');assert.equal(salesRoleFor({name:'Marina'}),null);
  const row={state:'waiting',owner:'ai',due_at:301000,review_required:0,reason:''};
  assert.match(salesNextAction(row,1000,'draft').detail,/5:00/);assert.match(salesNextAction(row,302000,'off').detail,/paused/i);
  assert.equal(salesNextAction({...row,state:'draft'},1000,'draft').label,'For review');
  assert.equal(salesNextAction({...row,state:'replied'},1000,'auto').label,'Waiting for client');
  assert.equal(salesNextAction({...row,state:'closed'},1000,'auto').label,'Closed');
  assert.equal(salesNextAction({...row,state:'unknown'},1000,'auto').label,'Needs your answer');
});
test('stale selection guard refuses an earlier response and keeps new messages unread until displayed',()=>{
  const {SalesSelection}=model();const x=new SalesSelection();const first=x.select('123');const second=x.select('456');
  assert.equal(x.current(first,'123'),false);assert.equal(x.current(second,'456'),true);x.select(null);assert.equal(x.current(second,'456'),false);
});
test('opening a Sales inbox in focus mode follows the requested employee and selects conversations',()=>{
  const {openSalesConversation}=load('src/renderer/src/components/sales/salesNavigation.ts');
  const state={fullscreenAgentId:'other',selectedId:'other',sidebarTab:'terminal',select(id){this.selectedId=id;},refocusFullscreen(id){this.fullscreenAgentId=id;},setSidebarTab(tab){this.sidebarTab=tab;}};
  openSalesConversation(state,'lockon');assert.equal(state.fullscreenAgentId,'lockon');assert.equal(state.selectedId,'lockon');assert.equal(state.sidebarTab,'conversations');
  state.fullscreenAgentId=null;openSalesConversation(state,'feldt');assert.equal(state.fullscreenAgentId,null);assert.equal(state.selectedId,'feldt');
});

test('handoff target keeps the same client for exactly one destination open, without marking read',()=>{
  const {openSalesRole,takeSalesTarget}=load('src/renderer/src/components/sales/salesNavigation.ts');
  const state={agents:[{id:'feldt',name:'Feldt'}],fullscreenAgentId:null,select(){},refocusFullscreen(){},setSidebarTab(){}};
  assert.equal(openSalesRole(state,'quotes','123'),true);assert.equal(takeSalesTarget('inquiries'),null);assert.equal(takeSalesTarget('quotes'),'123');assert.equal(takeSalesTarget('quotes'),null);
});
