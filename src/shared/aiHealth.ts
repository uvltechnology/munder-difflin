export interface AIHealth { state: 'ready' | 'error' | 'unknown'; detail: string; checkedAt: number }
export function aiExitHealth(exitCode:number|undefined,live:boolean,now=Date.now()):AIHealth|null {
  return !live&&exitCode!==undefined&&exitCode!==0?{state:'error',detail:'The AI process exited with an error. Open its terminal.',checkedAt:now}:null;
}
export function aiHealthView(health: AIHealth | undefined, crashed=false, now=Date.now()): AIHealth {
  if(crashed)return {state:'error',detail:'The AI process crashed. Open its terminal for the error and restart.',checkedAt:now};
  if(!health||now-health.checkedAt>90000)return {state:'unknown',detail:'AI connection has not been checked recently.',checkedAt:health?.checkedAt??0};
  return health;
}
