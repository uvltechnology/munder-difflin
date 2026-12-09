import { useState } from 'react';
import { useStore,type Agent } from '../store/store';
import { restartCrashedAgent } from '../hooks/restartCrashedAgent';
import { recipeFor } from '../hooks/useReopenAgent';
import { respawnAgent,rendererRespawnDeps } from '../hooks/respawnAgent';
export function AgentCrashNotice({agent}:{agent:Agent}){
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  async function restart(){setBusy(true);setError('');try{await restartCrashedAgent(agent,{recipe:recipeFor,respawn:(a,r,o)=>respawnAgent(a,r,rendererRespawnDeps,o),update:useStore.getState().updateAgent});}catch(e){setError(e instanceof Error?e.message:'Could not restart this session');}finally{setBusy(false);}}
  return <section role="alert" style={{padding:20,margin:12,border:'1px solid var(--cth-coral)',borderRadius:9,lineHeight:1.7,alignSelf:'start'}}><h3 style={{marginTop:0}}>{agent.name}’s AI session crashed</h3><p>Exit code: <code>{agent.exit?.exitCode??'unknown'}</code>. The session has stopped; it is not still loading.</p><p>Restart this employee and try to resume the previous conversation. Tasks and reports stay in the office.</p><button type="button" disabled={busy} onClick={()=>void restart()} style={{padding:'8px 12px',cursor:'pointer'}}>{busy?'Restarting…':'Restart & resume session'}</button>{error&&<p role="status">{error}</p>}</section>;
}
