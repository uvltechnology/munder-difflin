/** Read-only discovery helper. Uses each worker's current capability, never a provider secret. */
export const MD_SOCIAL_SCRIPT = String.raw`#!/usr/bin/env node
'use strict';
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
function fail(message) { process.stderr.write('md-social: ' + message + '\n'); process.exitCode = 1; }
function capability() {
  let c;
  try { if (process.env.AGENT_DIR) c = JSON.parse(fs.readFileSync(path.join(process.env.AGENT_DIR, '.broker'), 'utf8')); } catch {}
  c = c || { url: process.env.MD_BROKER_URL, token: process.env.MD_BROKER_TOKEN };
  const u = new URL(c.url);
  if (u.protocol !== 'http:' || !['127.0.0.1','localhost','[::1]'].includes(u.hostname) || !u.port || u.username || u.password || u.pathname !== '/' || u.search || u.hash || typeof c.token !== 'string' || !c.token) throw Error();
  return { url: u, token: c.token };
}
const args = process.argv.slice(2).filter(a => a !== '--json');
if (args.includes('--help')) {
  process.stdout.write('md-social [--json] [--destination all|fb|ig|tiktok|yt|"fb,ig"]\nRead-only social MCP directory. No publication, upload, login or grant changes.\n');
} else if (args.length && (args.length !== 2 || args[0] !== '--destination' || !args[1])) {
  fail('Use --destination followed by explicit platforms, or omit it to discover status.');
} else {
  let cap;
  try { cap = capability(); } catch { fail('Current office broker unavailable. Open Logica; never print .broker or its token.'); }
  if (cap) {
    const route = '/social/status' + (args.length ? '?destination=' + encodeURIComponent(args[1]) : '');
    let opts = { method: 'GET', host: cap.url.hostname.replace(/^\[|\]$/g, ''), port: Number(cap.url.port), path: route, headers: { 'x-md-broker-token': cap.token }, timeout: 15000 };
    const raw = process.env.HTTP_PROXY || process.env.http_proxy;
    if (process.platform === 'linux' && process.env.SANDBOX_RUNTIME === '1' && raw) {
      try {
        const proxy = new URL(raw), target = cap.url.host;
        opts = { ...opts, host: proxy.hostname, port: Number(proxy.port) || 80, path: 'http://' + target + route, headers: { ...opts.headers, host: target } };
        if (proxy.username) opts.headers['proxy-authorization'] = 'Basic ' + Buffer.from(decodeURIComponent(proxy.username) + ':' + decodeURIComponent(proxy.password)).toString('base64');
      } catch { fail('Invalid sandbox proxy.'); cap = null; }
    }
    if (cap) {
      const req = http.request(opts, res => {
        const chunks = []; let size = 0;
        res.on('data', chunk => { size += chunk.length; if (size > 256 * 1024) res.destroy(); else chunks.push(chunk); });
        res.on('error', () => fail('Social directory response interrupted.'));
        res.on('end', () => {
          if (res.statusCode !== 200) return fail('Social directory unavailable (HTTP ' + res.statusCode + '). No account or posting conclusion can be drawn.');
          try { const result = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            const apiOpts={...opts,path:opts.path.startsWith('http:')?'http://'+cap.url.host+'/marketing/status':'/marketing/status',timeout:25000};
            const serverReq=http.request(apiOpts,serverRes=>{const parts=[];let total=0;serverRes.on('data',c=>{total+=c.length;if(total>262144)serverRes.destroy();else parts.push(c);});serverRes.on('error',()=>{result.metaApi={state:'unavailable',reason:'Server status interrupted; no disconnected conclusion can be drawn'};process.stdout.write(JSON.stringify(result,null,2)+'\n');});serverRes.on('end',()=>{try{result.metaApi=serverRes.statusCode===200?JSON.parse(Buffer.concat(parts).toString('utf8')):{state:'unavailable',reason:'Server status unavailable; use md-marketing status'};}catch{result.metaApi={state:'unavailable'};}process.stdout.write(JSON.stringify(result,null,2)+'\n');});});
            serverReq.on('error',()=>{result.metaApi={state:'unavailable',reason:'Open Logica and run md-marketing status'};process.stdout.write(JSON.stringify(result,null,2)+'\n');});serverReq.on('timeout',()=>serverReq.destroy());serverReq.end();
          }
          catch { fail('Invalid social directory response.'); }
        });
      });
      req.on('error', () => fail('Social directory connection failed. Open Logica and retry this read-only check.'));
      req.on('timeout', () => req.destroy()); req.end();
    }
  }
}
`;
