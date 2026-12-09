import type { AgentProvider } from './agentProvider';

/** Read the owner's Google key only for a Gemini start. The secret remains in
 * the main process until passed directly to that worker's environment. */
export function geminiStartEnv(provider: AgentProvider, googleKey: () => string | undefined): Record<string, string> {
  if (provider !== 'gemini') return {};
  const key = googleKey();
  // Gemini CLI consumes this process-only override without changing the user's
  // global login, so an existing Google-account login cannot mask the saved key.
  return key ? { GEMINI_API_KEY: key, GEMINI_CLI_AUTH_OVERRIDE: 'gemini-api-key' } : {};
}
