import {salesRoleFor,type SalesRole} from '@shared/salesInbox';
import type {OfficeIdentity} from '@shared/officeRoles';
interface SalesNavigation{fullscreenAgentId:string|null;select:(id:string)=>void;refocusFullscreen:(id:string)=>void;setSidebarTab:(tab:'conversations')=>void}
export function openSalesConversation(office:SalesNavigation,id:string){office.select(id);if(office.fullscreenAgentId)office.refocusFullscreen(id);office.setSidebarTab('conversations');}
let target:{role:SalesRole;psid:string}|null=null;
export function takeSalesTarget(role:SalesRole){if(target?.role!==role)return null;const id=target.psid;target=null;return id;}
export function openSalesRole(office:SalesNavigation&{agents:(OfficeIdentity&{id:string;description?:string})[]},role:SalesRole,psid?:string){const employee=office.agents.find(a=>salesRoleFor({...a,role:a.description})===role);if(!employee)return false;target=psid?{role,psid}:null;openSalesConversation(office,employee.id);return true;}
