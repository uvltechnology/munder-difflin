import { useEffect,useSyncExternalStore } from 'react';
import {salesInboxAlerts,SALES_NAMES,type SalesStatus} from '@shared/salesInbox';
import {showToast} from '../components/toast';
import {useStore} from '../store/store';
import {openSalesRole} from '../components/sales/salesNavigation';
interface Snapshot{status:SalesStatus|null;verifiedAt:number|null;error:string;connected:boolean}
let snapshot:Snapshot={status:null,verifiedAt:null,error:'',connected:false};
const listeners=new Set<()=>void>();let timer:ReturnType<typeof setInterval>|undefined,pending=false,epoch=0;
const publish=(value:Snapshot)=>{snapshot=value;listeners.forEach(fn=>fn());};
export function resetSalesInbox(){epoch++;publish({status:null,verifiedAt:null,error:'',connected:false});void refreshSalesInbox();}
export async function refreshSalesInbox(){if(pending)return;pending=true;const run=epoch;try{if(typeof window.cth.salesStatus!=='function')throw new Error('Restart Logica to load the new Sales inbox connection.');const status=await window.cth.salesStatus();if(run===epoch){const alerts=salesInboxAlerts(snapshot.status,status);publish({status,verifiedAt:Date.now(),error:'',connected:true});for(const role of alerts){const unread=status.unread[role]??0,needs=status.needsAnswer?.[role]??0;showToast(`${SALES_NAMES[role]}: ${unread?`${unread} unread message${unread===1?'':'s'}`:'May chat update'}${needs?` · ${needs} needs your answer`:''}`,{ms:12000,wrap:true,action:{label:'Open '+SALES_NAMES[role],run:()=>{openSalesRole(useStore.getState(),role);}}});}}}catch(e){if(run===epoch)publish({...snapshot,connected:false,error:e instanceof Error?e.message:'Sales inbox is unavailable'});}finally{pending=false;if(run!==epoch)void refreshSalesInbox();}}
const subscribe=(fn:()=>void)=>{listeners.add(fn);if(listeners.size===1){void refreshSalesInbox();timer=setInterval(()=>{if(!document.hidden)void refreshSalesInbox();},10000);}return ()=>{listeners.delete(fn);if(!listeners.size&&timer){clearInterval(timer);timer=undefined;}};};
export function useSalesInbox(){const value=useSyncExternalStore(subscribe,()=>snapshot);useEffect(()=>{const resume=()=>{if(!document.hidden)void refreshSalesInbox();};document.addEventListener('visibilitychange',resume);return()=>document.removeEventListener('visibilitychange',resume);},[]);return {...value,connected:value.connected&&!!value.verifiedAt&&Date.now()-value.verifiedAt<30000};}
