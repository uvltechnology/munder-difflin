import {useSyncExternalStore} from 'react';
import type {TikTokMarketingStatus} from '@shared/marketingJobs';
let state:{status:TikTokMarketingStatus|null;connected:boolean;error:string}={status:null,connected:false,error:''};
const listeners=new Set<()=>void>();let pending:Promise<void>|null=null,timer:ReturnType<typeof setInterval>|undefined;
const snapshot=()=>state;
export function refreshTikTokStatus(){
 if(pending)return pending;
 pending=(async()=>{try{const result=await window.cth.marketingStatus();state={status:result.tiktok??null,connected:true,error:''};}catch{state={...state,connected:false,error:'Desktop Marketing access is unavailable. Check the protected server connection.'};}finally{pending=null;for(const listener of listeners)listener();}})();
 return pending;
}
function subscribe(listener:()=>void){listeners.add(listener);if(listeners.size===1){void refreshTikTokStatus();timer=setInterval(()=>{if(!document.hidden)void refreshTikTokStatus();},30000);}return ()=>{listeners.delete(listener);if(!listeners.size){clearInterval(timer);timer=undefined;}};}
export function useTikTokStatus(){return useSyncExternalStore(subscribe,snapshot,snapshot);}
