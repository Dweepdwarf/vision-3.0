import dns from 'node:dns/promises';
import { isBlockedHostname, validateExternalHttpUrl } from '../src/utils/urlSecurity';

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 12_000;

async function ensureHostResolvesPublicly(url: URL): Promise<void> {
  if (isBlockedHostname(url.hostname)) {
    throw new Error('Access to local or private network addresses is blocked.');
  }
  try {
    const results = await dns.lookup(url.hostname, { all: true });
    for (const entry of results) {
      if (isBlockedHostname(entry.address)) {
        throw new Error('Target domain resolves to a restricted network address.');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('restricted network')) {
      throw err;
    }
    // Let fetch handle NXDOMAIN errors cleanly
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code) => {
      const n = parseInt(code, 10);
      return Number.isFinite(n) ? String.fromCharCode(n) : '';
    });
}

function extractTitle(html: string, fallback: string): string {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!m) return fallback;
  return decodeHtmlEntities(m[1].replace(/\s+/g, ' ').trim()) || fallback;
}

function extractMetaDescription(html: string): string {
  const m =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
  return m ? decodeHtmlEntities(m[1].trim()) : '';
}

function extractReadableText(html: string): string {
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(p|div|li|h1|h2|h3|h4|tr|br|section|article)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  return decodeHtmlEntities(cleaned)
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0)
    .join('\n')
    .slice(0, 12_000);
}

function extractLinks(html: string, baseUrl: string): Array<{ text: string; url: string }> {
  const links: Array<{ text: string; url: string }> = [];
  const seen = new Set<string>();
  const rx = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = rx.exec(html)) && links.length < 24) {
    try {
      const resolved = new URL(decodeHtmlEntities(match[1]), baseUrl);
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') continue;
      if (seen.has(resolved.toString())) continue;
      const text = decodeHtmlEntities(match[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
      if (!text || text.length < 2) continue;
      seen.add(resolved.toString());
      links.push({ text: text.slice(0, 100), url: resolved.toString() });
    } catch {
      // skip invalid href
    }
  }
  return links;
}

function extractFavicon(html: string, baseUrl: string): string | undefined {
  const rx = /<link\b[^>]*rel=["'][^"']*\bicon\b[^"']*["'][^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = rx.exec(html))) {
    const hrefMatch = match[0].match(/href=["']([^"']+)["']/i);
    if (!hrefMatch) continue;
    try {
      const resolved = new URL(decodeHtmlEntities(hrefMatch[1].trim()), baseUrl);
      if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
        return resolved.toString();
      }
    } catch {
      // skip invalid favicon URL
    }
  }
  try {
    const parsed = new URL(baseUrl);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return `${parsed.origin}/favicon.ico`;
    }
  } catch {
    // ignore
  }
  return undefined;
}

function detectIframeBlocked(headers: Headers): boolean {
  const xfo = (headers.get('x-frame-options') || '').trim().toLowerCase();
  if (xfo && (xfo.includes('deny') || xfo.includes('sameorigin'))) {
    return true;
  }
  const csp = (headers.get('content-security-policy') || '').toLowerCase();
  if (csp) {
    const faMatch = csp.match(/frame-ancestors\s+([^;]+)/i);
    if (faMatch) {
      const policy = faMatch[1].trim();
      if (policy !== '*') {
        return true;
      }
    }
  }
  return false;
}

export interface FetchedPageResult {
  finalUrl: string;
  title: string;
  description: string;
  excerpt: string;
  textContent: string;
  links: Array<{ text: string; url: string }>;
  contentType: string;
  status: number;
  favicon?: string;
  iframeBlocked: boolean;
}

export async function fetchAndExtractPage(rawUrl: string): Promise<FetchedPageResult> {
  const validated = validateExternalHttpUrl(rawUrl);
  if (!validated.ok) {
    throw new Error(validated.error);
  }
  await ensureHostResolvesPublicly(validated.url);

  let currentUrl = validated.url;
  let response: Response | null = null;

  for (let hop = 0; hop < 4; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      response = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; VISIONDesktop/2.0; +https://vision.local)',
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9,hi;q=0.8',
        },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) break;
      const next = validateExternalHttpUrl(new URL(location, currentUrl).toString());
      if (!next.ok) throw new Error('Redirect blocked for security reasons.');
      await ensureHostResolvesPublicly(next.url);
      currentUrl = next.url;
      continue;
    }
    break;
  }

  if (!response) {
    throw new Error('No response received from target site.');
  }

  const contentType = response.headers.get('content-type') || 'text/plain';
  const iframeBlocked = detectIframeBlocked(response.headers);
  const rawBuf = Buffer.from(await response.arrayBuffer());
  const clipped = rawBuf.length > MAX_RESPONSE_BYTES ? rawBuf.subarray(0, MAX_RESPONSE_BYTES) : rawBuf;
  const bodyText = clipped.toString('utf8');

  const isHtml = contentType.includes('text/html') || contentType.includes('application/xhtml');
  const title = isHtml ? extractTitle(bodyText, currentUrl.hostname) : currentUrl.hostname;
  const description = isHtml ? extractMetaDescription(bodyText) : '';
  const textContent = isHtml ? extractReadableText(bodyText) : bodyText.slice(0, 12_000);
  const links = isHtml ? extractLinks(bodyText, currentUrl.toString()) : [];
  const favicon = isHtml ? extractFavicon(bodyText, currentUrl.toString()) : undefined;

  return {
    finalUrl: currentUrl.toString(),
    title,
    description,
    excerpt: textContent.slice(0, 1600),
    textContent,
    links,
    contentType,
    status: response.status,
    favicon,
    iframeBlocked,
  };
}

export async function searchWebDuckDuckGo(query: string): Promise<
  Array<{ title: string; url: string; snippet: string }>
> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return [];

  const target = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(cleanQuery)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(target, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html',
      },
      signal: controller.signal,
    });
    if (res.ok) {
      const html = await res.text();
      const results: Array<{ title: string; url: string; snippet: string }> = [];
      const blockRx =
        /<a[^>]+class=["'][^"']*result__a[^"']*["'][^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:<a[^>]+class=["'][^"']*result__snippet[^"']*["'][^>]*>([\s\S]*?)<\/a>)?/gi;

      let match: RegExpExecArray | null;
      while ((match = blockRx.exec(html)) && results.length < 10) {
        let href = decodeHtmlEntities(match[1]);
        if (href.startsWith('//')) href = `https:${href}`;
        try {
          const parsed = new URL(href);
          const uddg = parsed.searchParams.get('uddg');
          if (uddg) href = uddg;
        } catch {
          continue;
        }
        const validated = validateExternalHttpUrl(href);
        if (!validated.ok) continue;

        const title = decodeHtmlEntities(match[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
        const snippet = match[3]
          ? decodeHtmlEntities(match[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
          : '';
        if (title) {
          results.push({ title, url: validated.url.toString(), snippet });
        }
      }
      if (results.length > 0) return results;
    }
  } catch {
    // Fall through to public search APIs below
  } finally {
    clearTimeout(timer);
  }

  // Fallback 1: Wikipedia OpenSearch + Query extracts API (real, public, rate-friendly)
  const fallbackResults: Array<{ title: string; url: string; snippet: string }> = [];
  try {
    const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanQuery)}&srlimit=8&format=json&utf8=1`;
    const wikiRes = await fetch(wikiUrl, {
      headers: { 'User-Agent': 'VISIONDesktop/2.0 (https://vision.local)' },
    });
    if (wikiRes.ok) {
      const data = (await wikiRes.json()) as {
        query?: { search?: Array<{ title: string; snippet?: string }> };
      };
      for (const item of data.query?.search ?? []) {
        const url = `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`;
        const snippet = decodeHtmlEntities((item.snippet ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim());
        fallbackResults.push({ title: item.title, url, snippet });
      }
    }
  } catch {
    // ignore fallback failure
  }

  return fallbackResults;
}
