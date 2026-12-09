import type { Agent } from '../store/store';
import type { RespawnRecipe,RespawnResult } from './respawnAgent';
const restarting=new Set<string>();
interface Deps{recipe:(agent:Agent)=>Promise<RespawnRecipe>;respawn:(agent:Agent,recipe:RespawnRecipe,options:{resume:boolean})=>Promise<RespawnResult>;update:(id:string,patch:Partial<Agent>)=>void}
export async function restartCrashedAgent(agent:Agent,deps:Deps){
  if(agent.exit?.verdict!=='crashed')throw new Error('This session is not marked crashed. Refresh its current status.');
  if(restarting.has(agent.id))throw new Error('This session is already restarting.');restarting.add(agent.id);
  try{const recipe=await deps.recipe(agent),result=await deps.respawn(agent,recipe,{resume:true});if(result.outcome==='failed')throw new Error(result.error);if(result.outcome!=='respawned')throw new Error('A session is already running. Refresh its status before trying again.');
    deps.update(agent.id,{ptyId:result.ptyId,provider:recipe.provider,exit:undefined,status:'idle',action:result.resumeNotFound?'Started fresh · previous session not found':'Resuming previous session',seedPrompt:result.seedPrompt,terminalGeneration:(agent.terminalGeneration??0)+1,recentTextTs:Date.now(),...(result.worktreeGone?{worktreePath:undefined}:{})});return result;
  }finally{restarting.delete(agent.id);}
}
