import { MCP_CATALOG } from '../shared/mcpCatalog';
import { cleanCustomMcp, customMcpKey, customMcpSpec, type AgentCustomMcpServer, type McpConsentMap } from '../shared/agentMcp';
import { BROWSER_MCP_ID, socialProviderForMcp, employeeBrowserProvider } from '../shared/browserSession';
export interface WorkerMcpSpec { command: string; args: string[]; env?: Record<string, string> }
export function workerMcpServers(cwd: string, cfg: McpConsentMap, custom?: AgentCustomMcpServer[], browserFacade?: WorkerMcpSpec): Record<string, WorkerMcpSpec> {
  const out: Record<string, WorkerMcpSpec> = {};
  for (const entry of MCP_CATALOG) {
    const provider = socialProviderForMcp(entry.id);
    if (provider && !employeeBrowserProvider(provider)) continue;
    const consent = cfg?.[entry.id]?.enabled ?? (provider ? cfg?.[BROWSER_MCP_ID]?.enabled : undefined);
    if (!(consent ?? entry.defaultEnabled) || (entry.tier !== 'safe-readonly' && consent !== true)) continue;
    if (provider) { if (browserFacade) out['munder-' + entry.id] = { ...browserFacade, args: [...browserFacade.args, '--provider', provider] }; continue; }
    out['munder-' + entry.id] = { command: entry.spec.command, args: entry.spec.args.map(a => a === '<cwd>' ? cwd : a) };
  }
  for (const raw of custom ?? []) { const server = cleanCustomMcp(raw); if (server?.enabled === true) out[customMcpKey(server.name)] = customMcpSpec(server, cwd); }
  return out;
}
export function geminiMcpSettings<T extends Record<string, unknown>>(settings: T, servers: Record<string, WorkerMcpSpec>): T & { mcpServers: Record<string, unknown> } {
  return { ...settings, mcpServers: { ...(settings.mcpServers && typeof settings.mcpServers === 'object' ? settings.mcpServers : {}), ...servers } };
}
