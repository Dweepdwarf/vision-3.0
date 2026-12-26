export type SearchEngineId = 'duckduckgo' | 'google' | 'bing' | 'brave';

export function buildSearchUrl(query: string, engine: SearchEngineId = 'google'): string {
  const encoded = encodeURIComponent(query.trim());
  switch (engine) {
    case 'duckduckgo':
      return `https://duckduckgo.com/?q=${encoded}`;
    case 'bing':
      return `https://www.bing.com/search?q=${encoded}`;
    case 'brave':
      return `https://search.brave.com/search?q=${encoded}`;
    case 'google':
    default:
      return `https://www.google.com/search?q=${encoded}`;
  }
}

export function normalizeBrowserInput(raw: string, engine: SearchEngineId = 'google'): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'about:vision';
  if (trimmed === 'about:vision') return 'about:vision';

  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
      return buildSearchUrl(trimmed, engine);
    } catch {
      return buildSearchUrl(trimmed, engine);
    }
  }

  // Domain-like input without scheme (e.g., wikipedia.org, github.com/foo)
  if (!/\s/.test(trimmed) && /^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(\/.*)?$/.test(trimmed)) {
    return `https://${trimmed}`;
  }

  return buildSearchUrl(trimmed, engine);
}

export function isBlockedHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::' ||
    host === 'metadata.google.internal'
  ) {
    return true;
  }

  // IPv4 checks
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map((n) => parseInt(n, 10));
    if (octets.some((o) => Number.isNaN(o) || o < 0 || o > 255)) return true;
    const [a, b] = octets;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  // IPv6 private / link-local / mapped loopback
  if (
    host.startsWith('fe80:') ||
    host.startsWith('fc00:') ||
    host.startsWith('fd') ||
    host.startsWith('::ffff:127.') ||
    host.startsWith('::ffff:10.') ||
    host.startsWith('::ffff:169.254.') ||
    host.startsWith('::ffff:192.168.')
  ) {
    return true;
  }

  return false;
}

export function validateExternalHttpUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; error: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: 'Invalid URL format.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// URLs are allowed.' };
  }
  if (isBlockedHostname(parsed.hostname)) {
    return { ok: false, error: 'Access to local or private network addresses is blocked.' };
  }
  return { ok: true, url: parsed };
}

export function maskSecret(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) {
    return '•'.repeat(Math.max(4, trimmed.length));
  }
  // For connection strings, keep protocol prefix and last 4 chars only
  const protoMatch = trimmed.match(/^(postgres(?:ql)?:\/\/)/i);
  if (protoMatch) {
    const tail = trimmed.slice(-6);
    return `${protoMatch[1]}••••••••••••${tail}`;
  }
  const head = trimmed.slice(0, 4);
  const tail = trimmed.slice(-4);
  return `${head}••••••••••••${tail}`;
}
