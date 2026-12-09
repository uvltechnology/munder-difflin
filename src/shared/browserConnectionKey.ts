/** Only the extension's documented token or copied environment assignment. */
export function browserConnectionKey(text: string): string | null {
  const raw=text.trim().replace(/^PLAYWRIGHT_MCP_EXTENSION_TOKEN\s*=\s*/,'').replace(/^(['"])(.*)\1$/,'$2');
  return /^[A-Za-z0-9_-]{24,512}$/.test(raw)?raw:null;
}
