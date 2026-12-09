import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { BrowserSession } from './browserSession';
import { BROWSER_DESTINATIONS, type BrowserProvider, type BrowserStatus } from '../shared/browserSession';
import type { McpLaunch } from './mcpStdio';
/** One explicit app-owned profile; never attach to or copy the owner's personal Chrome. */
export function installedBrowserLaunch(deps: { appPath: string; node: string; root: string; output: string; visible?: boolean; token?: string }, _profile: string): McpLaunch | null {
  const packaged = deps.appPath.endsWith('.asar');
  const adapter = join(packaged ? dirname(deps.appPath) : join(deps.appPath, 'resources'), 'browser-guarded-mcp.cjs');
  if (!existsSync(adapter)) return null;
  const candidates = [join(packaged ? deps.appPath + '.unpacked' : deps.appPath, 'node_modules', '@playwright', 'mcp')];
  // Older development checkouts may use the known local tool installation.
  // Installed apps must use their shipped dependency, never a developer folder.
  if (!packaged) candidates.push(join(homedir(), '.codex', 'tools', 'browser-tabs', 'node_modules', '@playwright', 'mcp'));
  for (const folder of candidates) {
    try {
      const pkg = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
      const cli = join(folder, 'cli.js');
      if (pkg.name !== '@playwright/mcp' || pkg.version !== '0.0.84' || !existsSync(cli)) continue;
      const env: NodeJS.ProcessEnv = { ELECTRON_RUN_AS_NODE: '1' };
      for (const [key, value] of Object.entries(process.env)) if (/^(PATH|HOME|USERPROFILE|HOMEDRIVE|HOMEPATH|APPDATA|LOCALAPPDATA|TEMP|TMP|SYSTEMROOT|WINDIR|COMSPEC|LANG|DISPLAY|WAYLAND_DISPLAY|XDG_RUNTIME_DIR)$/i.test(key)) env[key] = value;
      return { command: deps.node, args: [adapter, cli, '--browser', 'chrome', '--user-data-dir', join(dirname(deps.output), 'social-browser'),
        ...(deps.visible ? [] : ['--headless']), '--idle-timeout', '0', '--output-dir', deps.output, '--codegen', 'none'], cwd: deps.root, env };
    } catch { /* missing prerequisite */ }
  }
  return null;
}
export function createBrowserRuntime(deps: { dataDir: string; appPath: string; node: () => string; root: () => string | null }) {
  const file = join(deps.dataDir, 'browser-session.json');
  let preferences = { enabled: false, profile: 'Default' };
  try { const raw = JSON.parse(readFileSync(file, 'utf8')); preferences = { enabled: raw.enabled === true, profile: /^(Default|Profile [1-9][0-9]?)$/.test(raw.profile) ? raw.profile : 'Default' }; } catch { /* first setup */ }
  const save = () => { mkdirSync(dirname(file), { recursive: true }); const tmp = file + '.tmp'; writeFileSync(tmp, JSON.stringify(preferences), { mode: 0o600 }); renameSync(tmp, file); };
  let visible = false, transitioning = false, disposed = false, suspended = false;
  let transitions: Promise<unknown> = Promise.resolve();
  const session = new BrowserSession({ owned: true, launch: profile => {
    const root = deps.root(); if (!root) return null;
    return installedBrowserLaunch({ appPath: deps.appPath, node: deps.node(), root, output: join(deps.dataDir, 'browser-output'), visible }, profile);
  } });
  const status = (): BrowserStatus => ({ ...session.status(), mode: 'managed', visible,
    ...(transitioning ? { state: 'connecting', detail: 'Changing Logica browser mode. Employee actions are paused.' } : {}),
    ...(!transitioning && session.status().state === 'connected' ? { detail: visible ? 'Owner sign-in window open. Choose Use in background when finished; employee actions are paused.' : 'Logica browser connected in the background. Check the selected account before posting.' } : {}) });
  const transition = <T>(action: () => Promise<T>): Promise<T> => {
    const next = transitions.then(async () => {
      if (disposed) throw new Error('Logica browser is closed');
      transitioning = true;
      try { return await action(); } finally { transitioning = false; }
    });
    transitions = next.catch(() => {});
    return next;
  };
  const switchMode = async (show: boolean) => {
    await session.shutdown();
    visible = show;
    suspended = false;
    preferences = { enabled: true, profile: 'Default' }; save();
    await session.connect('Default');
  };
  const connect = (profile = 'Default', show = false) => transition(async () => {
    if (profile !== 'Default') throw new Error('Logica uses its own saved browser profile.');
    await switchMode(show);
  }).then(status);
  let checking = false, retryAt = 0;
  const timer = setInterval(() => {
    if (checking || transitioning || disposed || suspended) return;
    if (session.status().state === 'connected') { checking = true; void session.check().finally(() => { checking = false; }); }
    else if (preferences.enabled && !visible && ['disconnected','error'].includes(session.status().state) && Date.now() >= retryAt) { checking=true;retryAt=Date.now()+60000;void connect().catch(()=>{}).finally(()=>{checking=false;}); }
  }, 15000); timer.unref();
  return {
    session,
    status,
    automatic: () => preferences.enabled,
    connect: (profile = 'Default') => connect(profile),
    open: (provider?: BrowserProvider) => transition(async () => {
      if (!visible || session.status().state !== 'connected') await switchMode(true);
      if (session.status().state === 'connected' && provider) await session.callForProvider(provider, 'browser_navigate', { url: BROWSER_DESTINATIONS[provider] });
    }).then(status),
    background: () => connect(),
    cancelPending: (revision: string) => transition(async () => { await session.cancelPendingModal(revision); }).then(status),
    disconnect: () => transition(async () => { await session.shutdown(); preferences.enabled = false; save(); }).then(status),
    reconnect: async () => preferences.enabled ? connect() : status(),
    close: () => transition(async () => { await session.shutdown(); suspended = true; }),
    dispose: () => { disposed = true; clearInterval(timer); return session.dispose(); }
  };
}
