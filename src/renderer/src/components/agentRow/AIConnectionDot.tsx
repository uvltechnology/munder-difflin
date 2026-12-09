import { useEffect } from 'react';
import { create } from 'zustand';
import { aiHealthView, type AIHealth } from '@shared/aiHealth';
const useHealth=create<{agents:Record<string,AIHealth>}>()(()=>({agents:{}}));
let subscribers=0,timer:ReturnType<typeof setTimeout>|undefined,running=false;
async function check(){if(running)return;running=true;try{if(typeof window.cth.agentAIHealth!=='function'){useHealth.setState({agents:{}});return;}const next=await window.cth.agentAIHealth();if(subscribers)useHealth.setState({agents:next.agents});}catch{useHealth.setState({agents:{}});}finally{running=false;if(subscribers)timer=setTimeout(()=>{void check();},30000);}}
export function AIConnectionDot({agentId,crashed=false,paused=false}:{agentId?:string;crashed?:boolean;paused?:boolean}){
  const value=useHealth(s=>agentId?s.agents[agentId]:undefined);
  useEffect(()=>{if(++subscribers===1)void check();return()=>{if(--subscribers===0)clearTimeout(timer);};},[]);
  const health=aiHealthView(value,crashed),label=health.state==='ready'?'AI ready':health.state==='error'?'AI problem':'AI not verified';
  const detail=label+' · '+health.detail+(paused?' The AI is paused to save resources.':'')+(health.checkedAt?' Checked '+new Date(health.checkedAt).toLocaleTimeString(): '');
  return <span role="img" aria-label={detail} title={detail} data-ai-health={health.state} style={{display:'inline-block',width:8,height:8,minWidth:8,borderRadius:'50%',background:health.state==='ready'?'#16844a':health.state==='error'?'#c72e42':'#908b9e',boxShadow:'0 0 0 1px rgba(0,0,0,.13)',marginInlineEnd:2}}/>;
}
