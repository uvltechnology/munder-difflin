import { BROWSER_DESTINATIONS, BROWSER_PROVIDERS, VISIBLE_BROWSER_TOOLS, browserAccount, browserPageUrl, youtubeStudioCompatibilityUrl, providerOwnsUrl, emptyBrowserAccounts, type BrowserProvider, type BrowserStatus } from '../shared/browserSession';
import { McpStdioClient, type McpLaunch, type McpResult, type McpTool } from './mcpStdio';
import { randomUUID } from 'node:crypto';
const textOf = (result: McpResult): string => result.content?.filter(c => c.type === 'text').map(c => c.text ?? '').join('\n') ?? '';
type ModalTool = 'browser_file_upload' | 'browser_handle_dialog';
const MODAL_TOOLS = new Set<string>(['browser_file_upload', 'browser_handle_dialog']);
// Only app-owned adapter metadata can authorize a modal continuation. Page
// text (including raw dialog messages) never identifies its clearing tool.
interface ModalBinding { id: string; tool: ModalTool; url: string }
interface ModalReservation extends ModalBinding { provider: BrowserProvider | null; revision: string }
const reportsAbsentModal = (result: McpResult): boolean => {
  const meta = result._meta as Record<string, unknown> | undefined;
  return meta?.logicaModalVersion === 1 && meta.logicaModalOutcome === 'absent' && meta.logicaModal === null;
};
function modalBinding(result: McpResult, provider: BrowserProvider | null): ModalBinding | null {
  const meta = result._meta as Record<string, unknown> | undefined;
  if (meta?.logicaModalVersion !== 1) {
    if (/^### Modal state\r?\n/m.test(textOf(result))) throw new Error('A guarded browser runtime is required for this chooser/dialog. Reconnect Chrome after updating Logica.');
    return null;
  }
  const modal = meta.logicaModal as Partial<ModalBinding> | null;
  if (modal === null) return null;
  if (!modal || typeof modal.id !== 'string' || !modal.id || modal.id.length > 200 || !MODAL_TOOLS.has(modal.tool ?? '') || typeof modal.url !== 'string') throw new Error('Invalid browser modal binding');
  const url = new URL(modal.url);
  if (url.username || url.password || !['http:', 'https:'].includes(url.protocol) || provider && !providerOwnsUrl(provider, url)) throw new Error('Browser modal belongs to another platform');
  return modal as ModalBinding;
}
export class BrowserSession {
  private client: McpStdioClient | null = null;
  private epoch = 0;
  private queue: Promise<unknown> = Promise.resolve();
  private operations = 0;
  private lifecycle: Promise<unknown> = Promise.resolve();
  private retiring = new Set<McpStdioClient>();
  private disposed = false;
  private disposal: Promise<void> | null = null;
  private catalog: McpTool[] = [];
  private modal: ModalReservation | null = null;
  private value: BrowserStatus = { state: 'not-configured', profile: 'Default', detail: 'Connect Chrome to use your existing login.', accounts: emptyBrowserAccounts() };
  constructor(private deps: { launch: (profile: string) => McpLaunch | null | Promise<McpLaunch | null>; owned?: boolean; now?: () => number; changed?: () => void }) {
    if (deps.owned) this.value.detail = 'Open the Logica browser to use its saved social logins.';
  }
  private now(): number { return this.deps.now?.() ?? Date.now(); }
  private update(patch: Partial<BrowserStatus>): void { this.value = { ...this.value, ...patch }; this.deps.changed?.(); }
  status(): BrowserStatus {
    const status = structuredClone(this.value);
    if (this.deps.owned && this.modal) status.pendingModal = {
      kind: this.modal.tool === 'browser_file_upload' ? 'file-chooser' : 'dialog',
      revision: this.modal.revision,
      ...(this.modal.provider ? { provider: this.modal.provider } : {})
    };
    // Account evidence expires independently. The live transport is changed by
    // probes/close events, not by the age of a cached account check.
    for (const provider of BROWSER_PROVIDERS) {
      const account = status.accounts[provider];
      if (account.state === 'signed-in' && (!account.checkedAt || this.now() - Date.parse(account.checkedAt) > 60000)) {
        status.accounts[provider] = { ...account, state: 'unknown', stale: true, detail: 'Previous account check expired. Check this account again before using it.' };
      }
    }
    return status;
  }
  async cancelPendingModal(expectedRevision: string): Promise<BrowserStatus> {
    if (!this.deps.owned) throw new Error('Only the app-owned Logica browser supports owner modal cancellation.');
    if (typeof expectedRevision !== 'string' || !expectedRevision || this.modal?.revision !== expectedRevision) throw new Error('The browser prompt changed. Refresh its status before canceling.');
    const original = this.modal, epoch = this.epoch;
    if (!original || this.disposed) throw new Error('No pending Logica browser chooser/dialog is available to cancel.');
    // The owner action applies only to the reservation present when requested.
    // A queued employee continuation or a replaced modal cannot inherit it.
    const authorized = () => !this.disposed && epoch === this.epoch && this.modal === original && this.modal.revision === expectedRevision;
    const args = original.tool === 'browser_handle_dialog' ? { accept: false } : {};
    const result = original.provider
      ? await this.callForProvider(original.provider, original.tool, args, authorized)
      : await this.call(original.tool, args, authorized);
    if (result.isError || this.modal) throw new Error('The original browser modal could not be canceled. It may have changed; check the current browser status.');
    this.deps.changed?.();
    return this.status();
  }
  tools(): McpTool[] { return structuredClone(this.catalog); }
  disconnect(): BrowserStatus {
    if (this.disposed) return this.status();
    if (this.deps.owned) {
      // Legacy synchronous callers cannot await teardown. Owned runtimes use
      // shutdown() so a replacement never races the old profile's browser.
      void this.shutdown().catch(() => this.update({ state: 'error', detail: 'Browser shutdown needs attention. Wait for its current action or resolve its chooser/dialog before reconnecting.' }));
      return this.status();
    }
    ++this.epoch; const client = this.client; this.client = null; this.catalog = []; this.modal = null; this.queue = Promise.resolve();
    this.update({ state: 'disconnected', detail: 'Browser disconnected.', checkedAt: undefined, accounts: emptyBrowserAccounts() }); client?.close(); return this.status();
  }
  shutdown(): Promise<void> {
    if (this.disposed) return this.disposal ?? Promise.resolve();
    // Do not implicitly decide, cancel or abandon a reserved chooser/dialog.
    // Its original scoped clearing action must remain usable after refusal.
    if (this.deps.owned && this.operations) return Promise.reject(new Error('A browser operation is still in progress. Wait for its result before changing browser sessions.'));
    if (this.deps.owned && this.modal) return Promise.reject(new Error('Resolve the reserved browser chooser/dialog before changing browser sessions.'));
    ++this.epoch;
    const client = this.client, work = this.queue;
    if (client) this.retiring.add(client);
    this.client = null; this.catalog = []; this.modal = null; this.queue = Promise.resolve();
    this.update({ state: 'disconnected', detail: 'Browser disconnected.', checkedAt: undefined, accounts: emptyBrowserAccounts() });
    const stopped = this.lifecycle.catch(() => {}).then(async () => {
      // Invalidation prevents queued or subsequent writes from starting. An
      // already dispatched action gets one outcome before teardown proceeds.
      await work.catch(() => {});
      for (const old of this.retiring) {
        if (this.deps.owned && old.isOpen()) {
          // Deliberately bypass provider probes: browser_close is a lifecycle
          // operation for this app-owned client, never a worker-visible tool.
          const result = await old.request('tools/call', { name: 'browser_close', arguments: {} }) as McpResult;
          if (result.isError) throw new Error('The owned browser refused to close. Resolve its outstanding action before reconnecting.');
        }
        await old.closeGracefully();
        this.retiring.delete(old);
      }
    });
    // A failed close stays in retiring; a later shutdown must actually close
    // it successfully before connect can launch another persistent profile.
    this.lifecycle = stopped;
    return stopped;
  }
  dispose(): Promise<void> {
    if (this.disposal) return this.disposal;
    this.disposed = true;
    ++this.epoch;
    const client = this.client, work = this.queue, lifecycle = this.lifecycle;
    // Terminal app teardown may stop an unresolved operation, but must never
    // replay it or decide a chooser/dialog. EOF lets the owner MCP context
    // release its browser and profile without a modal-clearing command.
    const idle = !this.operations && !this.modal;
    if (client) this.retiring.add(client);
    this.client = null; this.catalog = []; this.modal = null; this.queue = Promise.resolve();
    this.update({ state: 'disconnected', detail: 'Browser disconnected.', checkedAt: undefined, accounts: emptyBrowserAccounts() });
    this.disposal = (async () => {
      const settled = await this.settledWithin(Promise.allSettled([work, lifecycle]), 1000);
      if (this.deps.owned && client && idle && settled) {
        // At most one best-effort lifecycle close, bounded independently of
        // the MCP request timeout. Refusal/timeout falls through to EOF.
        await this.settledWithin(client.request('tools/call', { name: 'browser_close', arguments: {} }), 1000);
      }
      const results = await Promise.allSettled([...this.retiring].map(async old => {
        await old.closeGracefully();
        this.retiring.delete(old);
      }));
      const failed = results.find(result => result.status === 'rejected');
      if (failed?.status === 'rejected') throw failed.reason;
    })();
    return this.disposal;
  }
  private async settledWithin(work: Promise<unknown>, timeoutMs: number): Promise<boolean> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        work.then(() => true, () => true),
        new Promise<boolean>(resolve => { timer = setTimeout(() => resolve(false), timeoutMs); })
      ]);
    } finally { if (timer) clearTimeout(timer); }
  }
  async connect(profile: string): Promise<BrowserStatus> {
    if (this.disposed) throw new Error('Browser session has been disposed');
    if (this.deps.owned) {
      const stopped = this.shutdown(), epoch = this.epoch;
      const connected = stopped.then(async () => {
        if (epoch === this.epoch) await this.connectClient(profile, epoch);
        return this.status();
      });
      this.lifecycle = connected;
      return connected;
    }
    this.disconnect(); const epoch = this.epoch;
    return this.connectClient(profile, epoch);
  }
  private async connectClient(profile: string, epoch: number): Promise<BrowserStatus> {
    if (!/^(Default|Profile [1-9][0-9]?)$/.test(profile)) { this.update({ state: 'error', detail: 'Choose an existing Chrome profile.' }); return this.status(); }
    this.update({ state: 'connecting', profile, detail: this.deps.owned ? 'Opening the Logica browser…' : 'Connecting to Chrome…' });
    try {
      const spec = await this.deps.launch(profile); if (epoch !== this.epoch) return this.status();
      if (!spec) { this.update({ state: 'not-configured', detail: this.deps.owned ? 'Compatible Microsoft Playwright MCP or Chrome is unavailable. Check the Logica browser setup.' : 'Install compatible Microsoft Playwright MCP and its Chrome extension, then reconnect.' }); return this.status(); }
      const client = this.client = new McpStdioClient(spec, { failed: () => {
        if (epoch === this.epoch && this.client === client) {
          if (this.deps.owned) this.retiring.add(client);
          this.client = null; this.catalog = []; this.modal = null;
          this.update({ state: 'error', detail: this.deps.owned ? 'The Logica browser connection stopped. Reopen its browser connection.' : 'Browser connection stopped. Reconnect and check Chrome approval.', checkedAt: undefined, accounts: emptyBrowserAccounts() });
        }
      } });
      await client.start(); if (epoch !== this.epoch) return this.status();
      const list = await client.request('tools/list');
      if (epoch !== this.epoch || client !== this.client) return this.status();
      if (!Array.isArray(list?.tools) || !list.tools.some((t: McpTool) => t.name === 'browser_tabs')) throw new Error('Compatible browser tools are unavailable.');
      this.catalog = list.tools.filter((t: McpTool) => VISIBLE_BROWSER_TOOLS.has(t.name));
      this.update({ state: 'waiting', detail: this.deps.owned ? 'Checking the Logica browser session…' : 'Approve the Logica Virtual Office connection in Chrome if prompted.' });
      await this.probe(client, epoch);
    } catch (error) {
      if (epoch === this.epoch) {
        const waiting = !this.deps.owned && !!this.client && /approval|extension|waiting/i.test(String(error));
        this.update({ state: waiting ? 'waiting' : 'error', detail: waiting ? 'Chrome approval is needed. Approve the connection, then check again.' : this.deps.owned ? 'The Logica browser could not connect. Check its browser window and reconnect.' : 'Browser connection failed. Reconnect and check Chrome.', checkedAt: undefined, accounts: emptyBrowserAccounts() });
      }
    }
    return this.status();
  }
  private async probe(client: McpStdioClient, epoch: number): Promise<void> {
    const result = await client.request('tools/call', { name: 'browser_tabs', arguments: { action: 'list' } }) as McpResult;
    if (epoch !== this.epoch || client !== this.client) throw new Error('Browser session changed');
    const text = textOf(result);
    if (result.isError || !/\b\d+:\s.*(?:https?:\/\/|about:blank)/.test(text)) throw new Error(/approval|extension|waiting/i.test(text) ? 'Browser extension approval required' : 'Browser probe failed');
    this.update({ state: 'connected', detail: 'Chrome session checked.', checkedAt: new Date(this.now()).toISOString() });
  }
  private serial<T>(action: (client: McpStdioClient, epoch: number) => Promise<T>): Promise<T> {
    const epoch = this.epoch, client = this.client;
    ++this.operations;
    const next = this.queue.then(async () => { if (!client || client !== this.client || epoch !== this.epoch) throw new Error('Browser session is disconnected'); return action(client, epoch); });
    const settled = next.finally(() => { --this.operations; });
    this.queue = settled.catch(() => {}); return settled;
  }
  async check(): Promise<BrowserStatus> {
    const epoch = this.epoch;
    // A chooser is not a failed connection. Even browser_tabs is rejected while
    // it is open; let its owner finish without probing or inventing a new check.
    try { await this.serial((client, epoch) => this.modal ? Promise.resolve() : this.probe(client, epoch)); }
    catch { if (epoch === this.epoch && this.value.state !== 'disconnected') this.update({ state: 'error', detail: 'Browser check failed. Reconnect to Chrome.', checkedAt: undefined, accounts: emptyBrowserAccounts() }); }
    return this.status();
  }
  async call(name: string, args: unknown, authorized: () => boolean = () => true): Promise<McpResult> {
    if (!VISIBLE_BROWSER_TOOLS.has(name) || !this.catalog.some(t => t.name === name)) throw new Error('Browser tool is not allowed');
    if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error('Browser arguments must be an object');
    if (name === 'browser_navigate') { let url: URL; try { url = new URL(String((args as { url?: unknown }).url)); } catch { throw new Error('Use an http or https browser address'); } if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Use an http or https browser address'); }
    return this.serial(async (client, epoch) => {
      if (!authorized()) throw new Error('Browser access was withdrawn');
      this.validateModal(null, name);
      if (!this.modal) await this.probe(client, epoch);
      if (!authorized()) throw new Error('Browser access was withdrawn');
      const read = ['browser_tabs', 'browser_snapshot', 'browser_find', 'browser_take_screenshot'].includes(name);
      if (!read) this.invalidateAccounts(BROWSER_PROVIDERS);
      const result = await this.visible(client, epoch, name, args as object, authorized);
      const nextModal = modalBinding(result, null);
      if (this.modal && result.isError) {
        if (reportsAbsentModal(result) && !nextModal) {
          const after = await this.visible(client, epoch, 'browser_snapshot', {}, authorized);
          if (!after.isError && browserPageUrl(textOf(after))?.origin === new URL(this.modal.url).origin && !modalBinding(after, null)) this.modal = null;
        }
      } else this.modal = nextModal ? this.reserveModal(null, nextModal) : null;
      if (result.isError && /connection|extension|closed/i.test(textOf(result))) this.update({ state: 'error', detail: 'Browser connection needs attention.', checkedAt: undefined, accounts: emptyBrowserAccounts() });
      return result;
    });
  }
  private invalidateAccounts(providers: readonly BrowserProvider[]): void {
    const accounts = { ...this.value.accounts };
    for (const provider of providers) {
      const account = accounts[provider];
      const checked = Date.parse(account.checkedAt ?? '');
      const historical = (account.state === 'signed-in' || account.stale === true)
        && !!account.name && Number.isFinite(checked) && checked <= this.now();
      accounts[provider] = historical
        ? { ...account, state: 'unknown', stale: true, detail: 'Previous account verification is historical only. Check the current account again before using it.' }
        : { state: 'not-checked' };
    }
    this.update({ accounts });
  }
  forgetAccount(provider: BrowserProvider): void {
    this.invalidateAccounts([provider]);
  }
  private async visible(client: McpStdioClient, epoch: number, name: string, args: object, authorized: () => boolean = () => true, retain?: (result: McpResult) => void): Promise<McpResult> {
    if (epoch !== this.epoch || client !== this.client || !authorized()) throw new Error('Browser session or access changed');
    // Internal binding metadata is never accepted from a worker's arguments.
    const clean = { ...args } as Record<string, unknown>;
    delete clean._meta;
    if (MODAL_TOOLS.has(name)) {
      if (!this.modal) throw new Error('No reserved browser modal');
      clean._meta = { logicaModal: { id: this.modal.id, provider: this.modal.provider } };
    }
    const result = await client.request('tools/call', { name, arguments: clean }) as McpResult;
    if (epoch !== this.epoch || client !== this.client) throw new Error('Browser session changed; verify any earlier action before retrying');
    // Preserve trusted owner recovery state even if the caller lost its grant
    // during the read. A retired client/epoch can never supply a reservation.
    retain?.(result);
    if (!authorized()) throw new Error('Browser access changed; verify any earlier action before retrying');
    return result;
  }
  private async focusProvider(client: McpStdioClient, epoch: number, provider: BrowserProvider, authorized?: () => boolean): Promise<void> {
    const listed = await this.visible(client, epoch, 'browser_tabs', { action: 'list' }, authorized);
    if (listed.isError) throw new Error('Browser tabs could not be checked');
    const tabs = [...textOf(listed).matchAll(/^\s*-\s*(\d+):\s*(\(current\)\s*)?[^\n]*?\((https?:\/\/[^\s)]+|about:blank)\)\s*$/gm)]
      .map(m => ({ index: Number(m[1]), current: !!m[2], url: m[3] }));
    const own = tabs.filter(t => providerOwnsUrl(provider, t.url));
    const selected = own.find(t => t.current) ?? own[0];
    if (selected) {
      if (!selected.current && (await this.visible(client, epoch, 'browser_tabs', { action: 'select', index: selected.index }, authorized)).isError) throw new Error('Platform tab could not be selected');
    } else {
      if ((await this.visible(client, epoch, 'browser_tabs', { action: 'new' }, authorized)).isError) throw new Error('Platform tab could not be opened');
      if ((await this.visible(client, epoch, 'browser_navigate', { url: BROWSER_DESTINATIONS[provider] }, authorized)).isError) throw new Error('Platform page could not open');
    }
  }
  private validateModal(provider: BrowserProvider | null, name: string): void {
    if (this.modal) {
      if (this.modal.provider !== provider || this.modal.tool !== name) throw new Error('A browser modal is reserved for its original platform and matching clearing tool. Resolve its chooser/dialog before other actions.');
    } else if (MODAL_TOOLS.has(name)) throw new Error('No verified chooser/dialog modal is reserved for this action. Open it on the selected platform first.');
  }
  private reserveModal(provider: BrowserProvider | null, binding: ModalBinding): ModalReservation {
    const current = this.modal;
    // Reobserving one trusted reservation retains the owner's displayed token.
    // A different binding gets an independent app-generated revision; upstream
    // IDs, URLs and profile information never become an owner cancellation key.
    if (current && current.provider === provider && current.id === binding.id && current.tool === binding.tool
        && new URL(current.url).origin === new URL(binding.url).origin) return current;
    return { ...binding, provider, revision: randomUUID() };
  }
  private async scopedResult(client: McpStdioClient, epoch: number, provider: BrowserProvider, result: McpResult, authorized: () => boolean): Promise<McpResult> {
    const afterUrl = browserPageUrl(textOf(result));
    if (afterUrl && !providerOwnsUrl(provider, afterUrl)) throw new Error('The page left this platform. Check Chrome before continuing.');
    const nextModal = modalBinding(result, provider);
    if (this.modal && result.isError) {
      // Only the adapter can attest that the exact original modal is absent.
      // Do not adopt a replacement tab/modal, nor retry the failed write.
      if (reportsAbsentModal(result) && !nextModal) {
        const after = await this.visible(client, epoch, 'browser_snapshot', {}, authorized);
        const current = browserPageUrl(textOf(after));
        if (!after.isError && current && providerOwnsUrl(provider, current) && !modalBinding(after, provider)) this.modal = null;
      }
      return result;
    }
    if (nextModal) {
      this.modal = this.reserveModal(provider, nextModal);
      return result;
    }
    if (!afterUrl) {
      const after = await this.visible(client, epoch, 'browser_snapshot', {}, authorized);
      const checked = browserPageUrl(textOf(after));
      if (after.isError || !checked || !providerOwnsUrl(provider, checked)) throw new Error('The selected platform changed during the action. Check Chrome before continuing.');
      const pending = modalBinding(after, provider);
      if (pending) { this.modal = this.reserveModal(provider, pending); return result; }
    }
    this.modal = null;
    return result;
  }
  async callForProvider(provider: BrowserProvider, name: string, args: unknown, authorized: () => boolean = () => true): Promise<McpResult> {
    if (!BROWSER_PROVIDERS.includes(provider)) throw new Error('Unknown platform');
    if (!VISIBLE_BROWSER_TOOLS.has(name) || !this.catalog.some(t => t.name === name)) throw new Error('Browser tool is not allowed');
    if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error('Browser arguments must be an object');
    if (name === 'browser_navigate' && !providerOwnsUrl(provider, String((args as { url?: unknown }).url))) throw new Error('Use an address belonging to this platform: ' + provider);
    if (name === 'browser_tabs' && (args as { action?: unknown }).action !== 'list') throw new Error('Platform tabs are managed by Logica; only list is available');
    return this.serial(async (client, epoch) => {
      if (!authorized()) throw new Error('Browser access was withdrawn');
      this.validateModal(provider, name);
      if (this.modal) {
        this.forgetAccount(provider);
        return this.scopedResult(client, epoch, provider, await this.visible(client, epoch, name, args as object, authorized), authorized);
      }
      await this.probe(client, epoch);
      await this.focusProvider(client, epoch, provider, authorized);
      const before = await this.visible(client, epoch, 'browser_snapshot', {}, authorized);
      const url = browserPageUrl(textOf(before));
      if (before.isError || !url || !providerOwnsUrl(provider, url)) throw new Error('This platform needs attention in Chrome');
      if (name === 'browser_tabs') return { content: [{ type: 'text', text: `### Platform tab\n- 0: (current) ${provider} (${url.href})` }] };
      if (!['browser_snapshot', 'browser_find', 'browser_take_screenshot'].includes(name)) this.forgetAccount(provider);
      const result = name === 'browser_snapshot' ? before : await this.visible(client, epoch, name, args, authorized);
      return this.scopedResult(client, epoch, provider, result, authorized);
    });
  }
  async checkAccount(provider: BrowserProvider, authorized: () => boolean = () => true): Promise<BrowserStatus> {
    if (!BROWSER_PROVIDERS.includes(provider)) throw new Error('Unknown account');
    const started = this.epoch;
    let pausedDetail: string | undefined;
    try {
      await this.serial(async (client, epoch) => {
        const pauseForModal = () => {
          pausedDetail = 'A browser chooser/dialog is open. Resolve it with its matching browser tool before checking accounts; do not navigate or repeat a post.';
          throw new Error(pausedDetail);
        };
        if (this.modal) pauseForModal();
        const read = async (name: string, args: object): Promise<McpResult> => {
          const result = await this.visible(client, epoch, name, args, authorized, observed => {
            const binding = modalBinding(observed, provider);
            if (binding) this.modal = this.reserveModal(provider, binding);
          });
          if (this.modal) pauseForModal();
          return result;
        };
        await this.probe(client, epoch);
        if (!authorized()) throw new Error('Platform access was withdrawn');
        this.forgetAccount(provider);
        await this.focusProvider(client, epoch, provider, authorized);
        let snapshot = await read('browser_snapshot', {});
        if (snapshot.isError) throw new Error('Account page could not be read');
        let account = browserAccount(provider, textOf(snapshot));
        const current = browserPageUrl(textOf(snapshot));
        // Keep a currently managed Facebook Page. Only fall back to the own
        // dashboard when the existing page provides no authenticated identity.
        if (account.state === 'unknown' && /^\s*-\s*dialog\b/m.test(textOf(snapshot))) {
          pausedDetail = 'The composer/dialog is still open and its current account could not be identified. The draft was preserved. Use its normal Back control to inspect the author; do not navigate away or repeat a post.';
          throw new Error(pausedDetail);
        }
        if (account.state === 'unknown' && current?.href !== BROWSER_DESTINATIONS[provider]) {
          const moved = await read('browser_navigate', { url: BROWSER_DESTINATIONS[provider] });
          if (moved.isError) throw new Error('Account page could not open');
          snapshot = await read('browser_snapshot', {});
          account = browserAccount(provider, textOf(snapshot));
        }
        const studioContinuation = provider === 'youtube' && account.state === 'unknown' ? youtubeStudioCompatibilityUrl(textOf(snapshot)) : undefined;
        if (studioContinuation) {
          // Follow only the exact ordinary link observed on YouTube's browser
          // compatibility page, once. Identity still comes from the dashboard.
          const moved = await read('browser_navigate', { url: studioContinuation });
          if (moved.isError) throw new Error('YouTube Studio could not open');
          snapshot = await read('browser_snapshot', {});
          if (snapshot.isError) throw new Error('YouTube Studio could not be read');
          account = browserAccount(provider, textOf(snapshot));
        }
        for (let retry = 0; account.state === 'unknown' && retry < 2; retry++) {
          await new Promise(resolve => setTimeout(resolve, 600));
          snapshot = await read('browser_snapshot', {});
          if (snapshot.isError) break;
          account = browserAccount(provider, textOf(snapshot));
        }
        this.update({ accounts: { ...this.value.accounts, [provider]: { ...account, checkedAt: new Date(this.now()).toISOString() } } });
      });
    } catch {
      if (started === this.epoch) this.update({ accounts: { ...this.value.accounts, [provider]: { state: 'unknown', detail: pausedDetail ?? 'This account check could not finish. Check its page in Chrome, then try again.', checkedAt: new Date(this.now()).toISOString() } } });
    }
    return this.status();
  }
}
