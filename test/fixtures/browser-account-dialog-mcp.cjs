const fs = require('node:fs');
const mode = process.env.ACCOUNT_DIALOG_MODE;
const url = 'https://www.facebook.com/profile.php?id=123456789';
let pending = false, cleared = false;
require('node:readline').createInterface({ input: process.stdin }).on('line', line => {
  const m = JSON.parse(line); if (m.id === undefined) return;
  const send = result => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }) + '\n');
  if (m.method === 'initialize') return send({ protocolVersion: '2024-11-05', capabilities: {} });
  if (m.method === 'tools/list') return send({ tools: ['browser_tabs', 'browser_snapshot', 'browser_navigate', 'browser_handle_dialog'].map(name => ({ name, inputSchema: { type: 'object' } })) });
  const { name, arguments: args } = m.params;
  fs.appendFileSync(process.env.ACCOUNT_DIALOG_TRACE, JSON.stringify({ name, args }) + '\n');
  if (name === 'browser_snapshot' && mode === 'existing-modal' && !cleared) pending = true;
  if (name === 'browser_navigate') pending = true;
  const result = text => send({ content: [{ type: 'text', text }], _meta: { logicaModalVersion: 1, logicaModal: pending ? { id: 'dialog-1', tool: 'browser_handle_dialog', url } : null } });
  if (pending) {
    if (name === 'browser_handle_dialog' && args._meta?.logicaModal?.id === 'dialog-1') {
      pending = false; cleared = true; return result('### Page URL: ' + url);
    }
    return result('### Page URL: ' + url + '\n### Modal state\n- [confirm dialog with message "Leave site?"]: can be handled by browser_handle_dialog');
  }
  if (name === 'browser_tabs') return result('- 0: (current) Facebook (' + url + ')');
  result('### Page URL: ' + url + (mode === 'composer' ? '\n- dialog "Create post":\n  - dialog "Post settings":\n    - button "Back"\n  - generic: Approved draft\n  - button "Post"' : '\n- main:\n  - heading "Public profile"'));
});
