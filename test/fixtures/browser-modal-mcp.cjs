// Reproduces the installed Playwright MCP 0.0.84 modal contract without a browser.
const readline = require('node:readline');
let modal = null;
let bindingId = 0;
let trace = [];
const url = 'https://www.facebook.com/profile.php?id=123456789';
const page = () => '### Page URL: ' + url + '\n- heading "Manage Page"\n- heading "Sample Brand"\n- button "Edit Page"';
const modalText = () => '### Modal state\n- [' + (modal === 'browser_file_upload' ? 'File chooser' : 'confirm dialog with message "Continue?"') + ']: can be handled by ' + modal;
const tools = ['browser_tabs', 'browser_snapshot', 'browser_click', 'browser_file_upload', 'browser_handle_dialog', 'browser_navigate'];
readline.createInterface({ input: process.stdin }).on('line', line => {
 const m = JSON.parse(line);
 if (m.id === undefined) return;
 const send = result => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }) + '\n');
 if (m.method === 'initialize') return send({ protocolVersion: '2024-11-05', capabilities: {}, serverInfo: { name: 'modal-fixture', version: '1' } });
 if (m.method === 'tools/list') return send({ tools: tools.map(name => ({ name, inputSchema: { type: 'object' } })) });
 const { name, arguments: args } = m.params;
 trace.push(name);
 const result = (text, isError = false, outcome) => send({ isError, content: [{ type: 'text', text }], trace: [...trace], _meta: { logicaModalVersion: 1, logicaModal: modal ? { id: String(bindingId), tool: modal, url } : null, ...(outcome ? { logicaModalOutcome: outcome } : {}) } });
 if (modal) {
  if (name !== modal) return result('Error: Tool "' + name + '" does not handle the modal state.\n' + modalText(), true);
  if (args._meta?.logicaModal?.id !== String(bindingId) || args._meta.logicaModal.provider !== 'facebook') return result('Binding mismatch', true, 'changed');
  if (args.fail) return result('Upload failed\n' + modalText(), true);
  if (args.dismissed) { modal = null; return result('### Error\nNo related modal state', true, 'absent'); }
  modal = null;
  return result(page());
 }
 if (name === 'browser_tabs') return result('- 0: (current) Fixture (' + url + ')');
 if (name === 'browser_file_upload' || name === 'browser_handle_dialog') return result('No related modal state', true);
 if (name === 'browser_click') {
  bindingId++;
  modal = args.target === 'dialog' ? 'browser_handle_dialog' : 'browser_file_upload';
  return result(modalText());
 }
 result(page());
});
