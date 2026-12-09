/** A wake only starts the process. Keep its first task queued so the spawned
 * card and startup-seed/boot-grace gates are observed on the next drain pass. */
export async function queueWakeReady(
  agent: { id: string; sleeping?: boolean; waking?: boolean; seedPrompt?: string },
  wake: (id: string) => Promise<{ ok: boolean }>
): Promise<boolean> {
  if (agent.waking || agent.seedPrompt) return false;
  if (!agent.sleeping) return true;
  try { await wake(agent.id); } catch { /* The existing queued task must survive a failed launch. */ }
  return false;
}
