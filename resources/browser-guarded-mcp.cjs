#!/usr/bin/env node
'use strict';
const { AsyncLocalStorage } = require('node:async_hooks');
const { randomUUID } = require('node:crypto');
const { createRequire } = require('node:module');
const path = require('node:path');
const INSTALLED = Symbol.for('logica.guardedModalAdapter');
const TYPES = { browser_file_upload: 'fileChooser', browser_handle_dialog: 'dialog' };
const PROVIDERS = new Set(['facebook', 'instagram', 'tiktok', 'youtube']);

function installGuardedModalAdapter(tools) {
  const prototype = tools?.BrowserBackend?.prototype;
  if (!prototype || !Array.isArray(tools.browserTools)) throw new Error('Unsupported browser MCP adapter contract');
  if (prototype[INSTALLED]) return;
  const entries = Object.entries(TYPES).map(([name, type]) => {
    const entry = tools.browserTools.find(tool => tool.schema?.name === name);
    if (!entry || entry.clearsModalState !== type) throw new Error('Unsupported browser MCP modal tools');
    return [name, entry];
  });
  const storage = new AsyncLocalStorage(), bindings = new WeakMap();
  const original = prototype.callTool;
  const origin = value => { try { return new URL(value).origin; } catch { return null; } };
  const samePage = (context, binding) => binding && context.currentTab() === binding.tab
    && binding.tab.page === binding.page && !binding.page.isClosed();
  function owns(provider, url, binding) {
    try {
      const current = new URL(url);
      if (current.username || current.password || current.origin !== origin(binding.url)) return false;
      if (provider === null) return ['http:', 'https:'].includes(current.protocol);
      return PROVIDERS.has(provider) && current.protocol === 'https:'
        && (current.hostname === provider + '.com' || current.hostname.endsWith('.' + provider + '.com'));
    } catch { return false; }
  }
  function describe(backend) {
    const tab = backend._context?.currentTab();
    if (!tab || tab.page.isClosed()) { bindings.delete(backend); return null; }
    const state = tab.modalStates().find(state => state.type === 'fileChooser' || state.type === 'dialog');
    if (!state) {
      // Retain at most this one last binding so a later explicit continuation
      // can attest absence after a failed dialog decision without repeating it.
      if (!samePage(backend._context, bindings.get(backend))) bindings.delete(backend);
      return null;
    }
    let binding = bindings.get(backend);
    if (!binding || binding.tab !== tab || binding.page !== tab.page || binding.state !== state) {
      binding = { id: randomUUID(), tab, page: tab.page, state, url: tab.page.url(), tool: state.type === 'fileChooser' ? 'browser_file_upload' : 'browser_handle_dialog' };
      bindings.set(backend, binding);
    }
    return { id: binding.id, tool: binding.tool, url: tab.page.url() };
  }
  function guard(frame, context, name, removed = false) {
    const binding = frame?.binding, expected = frame?.expected;
    const live = samePage(context, binding);
    const allowed = live && expected && expected.id === binding.id && binding.tool === name
      && owns(expected.provider, binding.page.url(), binding);
    const states = live ? binding.tab.modalStates() : [];
    if (!allowed || (removed ? states.length !== 0 : !states.includes(binding.state))) {
      if (frame) frame.outcome = allowed && !states.length ? 'absent' : 'changed';
      throw new Error('Reserved browser modal changed; no clearing action was sent');
    }
    return binding;
  }
  function restore(binding) {
    if (binding.tab.page === binding.page && !binding.page.isClosed()
        && !binding.tab.modalStates().some(state => state.type === binding.state.type)) binding.tab.setModalState(binding.state);
  }
  for (const [name, entry] of entries) {
    // Keep upstream schemas/file-root resolution. Replace only the two clearing
    // handles, retaining the exact Tab/state instead of resolving a new current tab.
    entry.handle = async (context, params, response) => {
      const frame = storage.getStore();
      if (frame?.backend._context !== context || frame.name !== name) throw new Error('A verified browser modal binding is required');
      const binding = guard(frame, context, name), tab = binding.tab;
      const upload = name === 'browser_file_upload';
      if (upload) response.setIncludeSnapshot();
      const paths = upload && params.paths ? await Promise.all(params.paths.map(file => response.resolveClientFilename(file))) : undefined;
      guard(frame, context, name); // Filename resolution can yield to page changes.
      if (upload) response.addCode(`await fileChooser.setFiles(${JSON.stringify(paths)})`);
      tab.clearModalState(binding.state);
      let invoked = false;
      try {
        await tab.waitForCompletion(async () => {
          guard(frame, context, name, true); // Immediately before the actual write.
          invoked = true;
          if (upload) { if (paths) await binding.state.fileChooser.setFiles(paths); }
          else if (params.accept) await binding.state.dialog.accept(params.promptText);
          else await binding.state.dialog.dismiss();
        });
        if (!invoked) { frame.outcome = 'changed'; throw new Error('Reserved browser modal changed before clearing'); }
      } catch (error) {
        // Upstream restores a failed chooser but not a failed dialog decision.
        // A guard rejection has made no decision, so retain its original state.
        if (upload || !invoked) restore(binding);
        if (upload) { response.addError(error instanceof Error ? error.message : String(error)); return; }
        throw error;
      }
    };
  }
  prototype.callTool = async function (name, args = {}, signal) {
    const frame = { backend: this, name, expected: args?._meta?.logicaModal, binding: bindings.get(this), outcome: undefined };
    return storage.run(frame, async () => {
      let result;
      if (name === 'logica_modal_status') result = { content: [{ type: 'text', text: 'Browser modal binding checked.' }] };
      else result = await original.call(this, name, args, signal);
      const modal = describe(this);
      return { ...result, _meta: { ...result?._meta, logicaModalVersion: 1, logicaModal: modal,
        ...(frame.outcome ? { logicaModalOutcome: frame.outcome } : {}) } };
    });
  };
  Object.defineProperty(prototype, INSTALLED, { value: true });
}

module.exports = { installGuardedModalAdapter };
if (require.main === module) {
  try {
    const cli = path.resolve(process.argv[2] || '');
    const upstreamRequire = createRequire(cli);
    const pkg = upstreamRequire('./package.json');
    if (pkg.name !== '@playwright/mcp' || pkg.version !== '0.0.84') throw new Error('Unsupported browser MCP version');
    const coreVersion = pkg.dependencies?.['playwright-core'];
    if (coreVersion !== '1.65.0-alpha-2026-10-30' || upstreamRequire('playwright-core/package.json').version !== coreVersion) throw new Error('Unsupported browser MCP dependency');
    installGuardedModalAdapter(upstreamRequire('playwright-core/lib/coreBundle').tools);
    process.argv = [process.argv[0], cli, ...process.argv.slice(3)];
    upstreamRequire(cli);
  } catch {
    process.stderr.write('Guarded browser MCP requires the compatible installed @playwright/mcp 0.0.84 package.\n');
    process.exitCode = 1;
  }
}
