import { VISIBLE_BROWSER_TOOLS, SOCIAL_MCP, isBrowserProvider, employeeBrowserProvider, type BrowserProvider } from '../shared/browserSession';
import type { BrowserSession } from './browserSession';
const REFERENCE_TOOLS = new Set(['browser_click', 'browser_drag', 'browser_hover', 'browser_type', 'browser_press_key', 'browser_select_option', 'browser_fill_form']);
const ownerUsingBrowser = (session: Pick<BrowserSession, 'status'>) => {
  const status = session.status();
  return status.mode === 'managed' && (status.visible === true || status.state !== 'connected');
};
function scopedBrowserTools(session: Pick<BrowserSession, 'status' | 'tools'>) {
  if (session.status().state !== 'connected' || ownerUsingBrowser(session)) return [];
  return session.tools()
    .filter(tool => VISIBLE_BROWSER_TOOLS.has(tool.name) && tool.inputSchema && typeof tool.inputSchema === 'object' && !Array.isArray(tool.inputSchema))
    .map(tool => tool.name === 'browser_tabs'
      ? { ...tool, description: 'List this platform tab only. Logica manages tab selection.', inputSchema: { type: 'object', properties: { action: { const: 'list' } }, required: ['action'], additionalProperties: false } }
      : REFERENCE_TOOLS.has(tool.name)
        ? { ...tool, description: `${tool.description ?? ''} Use bare target references from a fresh browser_snapshot (for example "e83", never "ref=e83"). Follow this tool\'s exact input schema; do not guess selectors or argument names.`.trim() }
        : tool);
}
const TOOLS = [
  { name: 'browser_session_status', description: 'Check the app-owned Chrome MCP session and list its available visible browser tools and their argument schemas. A Connected browser does not prove a social account is signed in.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'social_account_check', description: 'Read the active account or managed Page before opening a post composer. Does not upload or publish. An open composer/dialog is preserved: use its visible author and normal Back control for inspection, never navigate away from a draft to recheck.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'browser_action', description: 'Compatibility wrapper; prefer the directly listed browser tools with their exact schemas. Use one visible browser tool in the SAME Chrome session shown in Logica MCP settings. First read browser_session_status for availableTools and schemas. Use references from a fresh snapshot: [ref=e83] means target: "e83" (a bare reference). Do not pass "ref=e83" or guess an HTML tag/aria-label from its accessible name. Verify the active account. Upload/publish only exact owner-approved media/copy/destination/time; stop for login, changed content, or uncertain submission. No hidden credentials, scripts, private API or automatic retries.', inputSchema: { type: 'object', properties: { name: { type: 'string', enum: [...VISIBLE_BROWSER_TOOLS] }, arguments: { type: 'object' } }, required: ['name', 'arguments'], additionalProperties: false } }
];
export async function browserWorkerRequest(workerId: string, body: unknown, deps: { session: Pick<BrowserSession, 'status' | 'tools' | 'callForProvider' | 'checkAccount'>; allowed: (id: string, provider: BrowserProvider) => boolean; checked: (id: string, provider: BrowserProvider) => void }): Promise<{ status: number; body: unknown }> {
  const m = body && typeof body === 'object' && !Array.isArray(body) ? body as Record<string, any> : {};
  if (!isBrowserProvider(m.provider)) return { status: 400, body: { error: 'A platform-specific MCP server is required. Restart this worker to load the separate social servers.' } };
  const provider = m.provider;
  if (!employeeBrowserProvider(provider)) return {status:403,body:{error:'Facebook/Instagram/TikTok use server APIs only. Use md-marketing status/draft/execute; owner approval is required for the exact saved package.'}};
  const granted = () => deps.allowed(workerId, provider);
  const allowed = () => granted() && !ownerUsingBrowser(deps.session);
  if (!granted()) return { status: 403, body: { error: 'This platform is not granted to this worker' } };
  const id = typeof m.id === 'number' || typeof m.id === 'string' ? m.id : null;
  const answer = (result: unknown) => ({ status: 200, body: { jsonrpc: '2.0', id, result } });
  const error = (code: number, message: string) => ({ status: 200, body: { jsonrpc: '2.0', id, error: { code, message } } });
  if (m.method === 'initialize') return answer({ protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'logica-' + provider, version: '2.2' }, instructions: `${SOCIAL_MCP[provider].label} only. Chrome is owned by Logica; this MCP is independent of the legacy API integrations list. Prefer the directly listed visible browser tools and follow their exact input schemas; browser_action is only a compatibility fallback. Use browser_session_status and social_account_check before opening the composer; stale/unknown is not proof of logout. With a composer open, inspect its visible author and normal Back control instead of navigating away to recheck. A pendingModal needs only its matching clearing tool. Read pages directly with browser_snapshot or browser_find and view screenshots returned by browser_take_screenshot. Do not list or inspect the external browser-output directory with Shell or native file tools; fresh MCP results contain the needed page evidence. If a browser tool fails, report its exact error and current state; do not inspect processes, debug app code or repeat writes. All staff can discover grants with md-social. If the owner says post without a destination, ask where. all/lahat means Facebook, Instagram, TikTok and YouTube. Facebook/Instagram/TikTok must use md-marketing and the exact owner-approved server package, never browser tools; this browser MCP is for YouTube only; FB or an explicit list selects only those platforms. Only exact owner-approved media/copy/account/time may be posted; check compatibility and retain actual provider evidence per destination. Report unavailable targets without silently omitting them. Never auto-retry an uncertain publication.` });
  if (m.method === 'ping') return answer({});
  if (m.method === 'tools/list') return answer({ tools: [...TOOLS, ...scopedBrowserTools(deps.session)] });
  if (m.method !== 'tools/call') return error(-32601, 'Method not supported');
  const statusResult = () => {
    const status = deps.session.status();
    const pendingModal = status.pendingModal?.provider === provider ? { kind: status.pendingModal.kind, provider } : undefined;
    return { content: [{ type: 'text', text: JSON.stringify({ provider, state: status.state, profile: status.profile, mode: status.mode, visible: status.visible, detail: status.detail, checkedAt: status.checkedAt, account: status.accounts[provider], pendingModal, availableTools: scopedBrowserTools(deps.session) }) }] };
  };
  if (m.params?.name === 'browser_session_status') return answer(statusResult());
  if (ownerUsingBrowser(deps.session)) return answer({ isError: true, content: [{ type: 'text', text: 'Employee browser actions are paused for owner sign-in or a mode change. The owner must finish in the Logica browser and choose Use in background, then check the selected account. Do not use personal Chrome or retry a publication.' }] });
  if (m.params?.name === 'social_account_check') {
    await deps.session.checkAccount(provider, allowed);
    if (!allowed()) return { status: 403, body: { error: 'Platform access was withdrawn' } };
    if (deps.session.status().accounts[provider].state === 'signed-in') deps.checked(workerId, provider);
    return answer(statusResult());
  }
  // The compatibility wrapper and direct tools share the same current catalog,
  // provider isolation, argument payload and authorization checks.
  const action = m.params?.name === 'browser_action' ? m.params.arguments : m.params;
  if (!action || typeof action !== 'object' || Array.isArray(action) || !scopedBrowserTools(deps.session).some(tool => tool.name === action.name)) return error(-32602, 'A currently available visible browser tool is required');
  const args = action.arguments;
  if (!args || typeof args !== 'object' || Array.isArray(args)) return error(-32602, 'Browser tool arguments must be an object');
  if (action.name === 'browser_tabs' && (args.action !== 'list' || Object.keys(args).length !== 1)) return error(-32602, 'Only this platform tab list is available');
  try {
    const result = await deps.session.callForProvider(provider, action.name, args, allowed);
    if (!allowed()) return { status: 403, body: { error: 'Platform access was withdrawn' } };
    if (!result.isError && deps.session.status().state === 'connected') deps.checked(workerId, provider);
    return answer(result);
  } catch { return answer({ isError: true, content: [{ type: 'text', text: 'Browser action could not be completed. Check Logica MCP settings and Chrome. Verify any earlier action before retrying; do not repeat an uncertain publication.' }] }); }
}
