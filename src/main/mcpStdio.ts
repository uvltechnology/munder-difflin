import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { pathToFileURL } from 'node:url';
export interface McpLaunch { command: string; args: string[]; env?: NodeJS.ProcessEnv; cwd?: string }
export interface McpTool { name: string; description?: string; inputSchema: Record<string, unknown> }
export interface McpResult { content?: Array<{ type: string; text?: string; [key: string]: unknown }>; isError?: boolean; [key: string]: unknown }
export class McpStdioClient {
  private child: ChildProcessWithoutNullStreams | null = null;
  private buffer = '';
  private next = 0;
  private pending = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  private ended = false;
  private gracefulClose: Promise<void> | null = null;
  constructor(private spec: McpLaunch, private options: { timeoutMs?: number; maxBytes?: number; failed?: (error: Error) => void } = {}) {}
  isOpen(): boolean { return !!this.child && !this.ended; }
  async start(): Promise<void> {
    if (this.child || this.ended) throw new Error('MCP session already started or closed');
    const child = this.child = spawn(this.spec.command, this.spec.args, { cwd: this.spec.cwd, env: this.spec.env, windowsHide: true, shell: false, stdio: 'pipe' });
    child.stdout.setEncoding('utf8');
    child.stdin.on('error', () => this.fail(new Error('MCP session write failed')));
    child.stdout.on('data', (chunk: string) => this.data(chunk));
    // Never expose stderr: extension approval URLs can contain credentials.
    child.stderr.resume();
    child.once('error', () => this.fail(new Error('MCP process could not start')));
    child.once('exit', () => this.fail(new Error('MCP process ended; reconnect the browser')));
    const result = await this.request('initialize', { protocolVersion: '2024-11-05', capabilities: { roots: { listChanged: false } }, clientInfo: { name: 'Logica Virtual Office', version: '1.0' } });
    if (!result?.protocolVersion || !result?.capabilities) { this.fail(new Error('Invalid MCP initialization')); throw new Error('Invalid MCP initialization'); }
    this.notify('notifications/initialized');
  }
  notify(method: string, params?: unknown): void { this.send({ jsonrpc: '2.0', method, ...(params === undefined ? {} : { params }) }); }
  request(method: string, params?: unknown): Promise<any> {
    if (!this.child || this.ended) return Promise.reject(new Error('MCP session is closed'));
    const id = ++this.next;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.fail(new Error('MCP timed out; check Chrome approval before reconnecting')), this.options.timeoutMs ?? 60000);
      this.pending.set(id, { resolve, reject, timer });
      try { this.send({ jsonrpc: '2.0', id, method, ...(params === undefined ? {} : { params }) }); }
      catch { this.fail(new Error('MCP session is closed')); }
    });
  }
  private send(value: unknown): void {
    if (!this.child || this.ended || !this.child.stdin.writable) throw new Error('MCP session is closed');
    this.child.stdin.write(JSON.stringify(value) + '\n', error => { if (error) this.fail(new Error('MCP session write failed')); });
  }
  private data(chunk: string): void {
    this.buffer += chunk;
    if (Buffer.byteLength(this.buffer) > (this.options.maxBytes ?? 8 * 1024 * 1024)) return this.fail(new Error('MCP response exceeded the allowed size'));
    let at: number;
    while ((at = this.buffer.indexOf('\n')) >= 0 && !this.ended) {
      const line = this.buffer.slice(0, at).trim(); this.buffer = this.buffer.slice(at + 1);
      if (!line) continue;
      let m: any;
      try { m = JSON.parse(line); } catch { return this.fail(new Error('Invalid MCP response')); }
      if (!m || m.jsonrpc !== '2.0') return this.fail(new Error('Invalid MCP response'));
      if (typeof m.method === 'string') {
        if (m.id !== undefined) {
          if (m.method === 'roots/list') this.send({ jsonrpc: '2.0', id: m.id, result: { roots: this.spec.cwd ? [{ uri: pathToFileURL(this.spec.cwd).href, name: 'Office workspace' }] : [] } });
          else if (m.method === 'ping') this.send({ jsonrpc: '2.0', id: m.id, result: {} });
          else this.send({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Method not supported' } });
        }
        continue;
      }
      const pending = this.pending.get(m.id); if (!pending) continue;
      this.pending.delete(m.id); clearTimeout(pending.timer);
      if (m.error) pending.reject(new Error('MCP request failed'));
      else if (!('result' in m)) { pending.reject(new Error('Invalid MCP response')); this.fail(new Error('Invalid MCP response')); }
      else pending.resolve(m.result);
    }
  }
  private fail(error: Error): void {
    if (this.ended) return; this.ended = true;
    for (const p of this.pending.values()) { clearTimeout(p.timer); p.reject(error); } this.pending.clear();
    // Reject callers immediately, but allow the server's EOF handler to close
    // its browser context before resorting to a bounded child-only kill.
    void this.closeGracefully().catch(() => {});
    this.options.failed?.(error);
  }
  closeGracefully(timeoutMs = 5000): Promise<void> {
    if (this.gracefulClose) return this.gracefulClose;
    const child = this.child;
    if (!child || !child.pid) { this.child = null; return Promise.resolve(); }
    this.ended = true;
    for (const pending of this.pending.values()) { clearTimeout(pending.timer); pending.reject(new Error('MCP session is closed')); }
    this.pending.clear();
    this.gracefulClose = new Promise<void>((resolve, reject) => {
      let timedOut = false;
      const timeout = Math.max(1, Math.min(timeoutMs, 8000));
      let killTimer: ReturnType<typeof setTimeout> | undefined;
      const finish = () => {
        clearTimeout(timer); if (killTimer) clearTimeout(killTimer);
        this.child = null;
        if (timedOut) reject(new Error('MCP process did not exit after graceful shutdown'));
        else resolve();
      };
      const timer = setTimeout(() => {
        timedOut = true;
        // Only our stdio child is terminated, never a Chrome process tree.
        // BrowserSession closes its owned browser before reaching this stage.
        try { child.kill(); } catch { /* already exited */ }
        killTimer = setTimeout(() => { child.removeListener('exit', finish); reject(new Error('MCP process could not finish shutdown')); }, 1000);
      }, timeout);
      child.once('exit', finish);
      if (child.exitCode !== null || child.signalCode !== null) finish();
      else child.stdin.end();
    });
    return this.gracefulClose;
  }
  close(): void { this.fail(new Error('MCP session is closed')); }
}
