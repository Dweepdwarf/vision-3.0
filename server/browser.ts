import dns from 'node:dns/promises';
import { getDecryptedSecret } from './secrets';
import {
  buildGoogleVerticalUrl,
  isBlockedHostname,
  validateExternalHttpUrl,
} from '../src/utils/urlSecurity';
import type {
  BrowserSearchPayload,
  SearchSourceItem,
  SearchVertical,
} from '../src/types/vision';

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

function extractPublishedDate(html: string): string | undefined {
  const patterns = [
    /<meta[^>]+property=["']article:published_time["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']article:published_time["']/i,
    /<meta[^>]+name=["'](?:pubdate|publishdate|date|dc\.date|citation_publication_date)["'][^>]+content=["']([^"']+)["']/i,
    /"datePublished"\s*:\s*"([^"]{4,40})"/i,
    /<time[^>]+datetime=["']([^"']+)["']/i,
  ];
  for (const rx of patterns) {
    const m = html.match(rx);
    if (m?.[1]) {
      const cleaned = decodeHtmlEntities(m[1].trim()).slice(0, 40);
      if (/\d{4}/.test(cleaned)) return cleaned;
    }
  }
  return undefined;
}

function extractSiteName(html: string, fallbackHost: string): string {
  const m =
    html.match(/<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']*)["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+property=["']og:site_name["']/i);
  return (m ? decodeHtmlEntities(m[1].trim()) : '') || fallbackHost.replace(/^www\./, '');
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

function extractHeadings(html: string): Array<{ level: number; text: string }> {
  const headings: Array<{ level: number; text: string }> = [];
  const rx = /<(h[1-4])\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(html)) && headings.length < 20) {
    const text = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
    if (text) headings.push({ level: Number(m[1].slice(1)) || 2, text: text.slice(0, 140) });
  }
  return headings;
}

function extractButtons(html: string): Array<{ ref: string; tag: string; role: string; label: string; text: string; consequential: boolean }> {
  const out: Array<{ ref: string; tag: string; role: string; label: string; text: string; consequential: boolean }> = [];
  const rx = /<button\b[^>]*>([\s\S]*?)<\/button>/gi;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(html)) && out.length < 20) {
    const label = decodeHtmlEntities(m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 100);
    if (!label) continue;
    const consequential = /\b(send|post|publish|delete|remove|buy|pay|checkout|submit|confirm|log\s?out|sign\s?out)\b/i.test(label);
    out.push({ ref: `b${out.length + 1}`, tag: 'button', role: 'button', label, text: label, consequential });
  }
  return out;
}

function extractFormFields(html: string): Array<{ ref: string; tag: string; role: string; type?: string; label: string; text: string; name?: string; sensitive: boolean }> {
  const out: Array<{ ref: string; tag: string; role: string; type?: string; label: string; text: string; name?: string; sensitive: boolean }> = [];
  const rx = /<(input|textarea|select)\b([^>]*)>/gi;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(html)) && out.length < 18) {
    const tag = m[1].toLowerCase();
    const attrs = m[2] || '';
    const type = (attrs.match(/\btype=["']([^"']+)["']/i)?.[1] || '').toLowerCase();
    if (type === 'hidden' || type === 'submit' || type === 'button') continue;
    const name = attrs.match(/\bname=["']([^"']+)["']/i)?.[1];
    const placeholder = attrs.match(/\bplaceholder=["']([^"']+)["']/i)?.[1];
    const aria = attrs.match(/\baria-label=["']([^"']+)["']/i)?.[1];
    const combined = `${type} ${name || ''} ${placeholder || ''} ${aria || ''}`;
    const sensitive = type === 'password' || /password|passwd|secret|token|cvv|card|otp|pin/i.test(combined);
    const label = decodeHtmlEntities((aria || placeholder || name || tag).trim()).slice(0, 100);
    out.push({
      ref: `f${out.length + 1}`,
      tag,
      role: tag === 'select' ? 'combobox' : 'textbox',
      type: type || undefined,
      label,
      text: sensitive ? '[REDACTED SENSITIVE FIELD]' : '',
      name,
      sensitive,
    });
  }
  return out;
}

export interface FetchedPageResult {
  finalUrl: string;
  title: string;
  description: string;
  excerpt: string;
  textContent: string;
  headings: Array<{ level: number; text: string }>;
  links: Array<{ text: string; url: string }>;
  buttons: Array<{ ref: string; tag: string; role: string; label: string; text: string; consequential: boolean }>;
  formFields: Array<{ ref: string; tag: string; role: string; type?: string; label: string; text: string; name?: string; sensitive: boolean }>;
  contentType: string;
  status: number;
  favicon?: string;
  iframeBlocked: boolean;
  publishedDate?: string;
  sourceName?: string;
}

export async function fetchAndExtractPage(
  rawUrl: string,
  externalSignal?: AbortSignal,
): Promise<FetchedPageResult> {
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
    const onAbort = () => controller.abort();
    externalSignal?.addEventListener('abort', onAbort, { once: true });
    try {
      response = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; VISIONDesktop/3.0; +https://vision.local)',
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9,hi;q=0.8',
        },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onAbort);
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
  const headings = isHtml ? extractHeadings(bodyText) : [];
  const links = isHtml ? extractLinks(bodyText, currentUrl.toString()) : [];
  const buttons = isHtml ? extractButtons(bodyText) : [];
  const formFields = isHtml ? extractFormFields(bodyText) : [];
  const favicon = isHtml ? extractFavicon(bodyText, currentUrl.toString()) : undefined;
  const publishedDate = isHtml ? extractPublishedDate(bodyText) : undefined;
  const sourceName = isHtml
    ? extractSiteName(bodyText, currentUrl.hostname)
    : currentUrl.hostname.replace(/^www\./, '');

  return {
    finalUrl: currentUrl.toString(),
    title,
    description,
    excerpt: textContent.slice(0, 1600),
    textContent,
    headings,
    links,
    buttons,
    formFields,
    contentType,
    status: response.status,
    favicon,
    iframeBlocked,
    publishedDate,
    sourceName,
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

function getHostnameLabel(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function safeImageUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  const check = validateExternalHttpUrl(raw);
  return check.ok ? check.url.toString() : undefined;
}

export async function testSerperConnection(): Promise<{
  ok: boolean;
  resultCount?: number;
  error?: string;
}> {
  const apiKey = getDecryptedSecret('serper');
  if (!apiKey) {
    return { ok: false, error: 'Serper API key is not configured.' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: {
        'X-API-KEY': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ q: 'OpenAI', num: 3 }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { ok: false, error: `HTTP ${res.status}: ${text.slice(0, 180) || res.statusText}` };
    }
    const json = (await res.json()) as { organic?: unknown[] };
    return { ok: true, resultCount: Array.isArray(json.organic) ? json.organic.length : 0 };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message.slice(0, 180) : 'Serper test failed.' };
  } finally {
    clearTimeout(timer);
  }
}

export async function testBraveSearchConnection(): Promise<{
  ok: boolean;
  resultCount?: number;
  error?: string;
}> {
  const apiKey = getDecryptedSecret('brave_search');
  if (!apiKey) {
    return { ok: false, error: 'Brave Search API key is not configured.' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch('https://api.search.brave.com/res/v1/web/search?q=science&count=3', {
      headers: {
        Accept: 'application/json',
        'X-Subscription-Token': apiKey,
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { ok: false, error: `HTTP ${res.status}: ${text.slice(0, 180) || res.statusText}` };
    }
    const json = (await res.json()) as { web?: { results?: unknown[] } };
    return { ok: true, resultCount: Array.isArray(json.web?.results) ? json.web.results.length : 0 };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message.slice(0, 180) : 'Brave Search test failed.' };
  } finally {
    clearTimeout(timer);
  }
}

async function searchWithSerper(
  query: string,
  vertical: SearchVertical,
  apiKey: string,
  signal?: AbortSignal,
): Promise<SearchSourceItem[]> {
  const endpointMap: Record<SearchVertical, string> = {
    all: 'https://google.serper.dev/search',
    images: 'https://google.serper.dev/images',
    news: 'https://google.serper.dev/news',
    videos: 'https://google.serper.dev/videos',
    maps: 'https://google.serper.dev/places',
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const res = await fetch(endpointMap[vertical], {
      method: 'POST',
      headers: {
        'X-API-KEY': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ q: query, num: 10 }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Serper API returned HTTP ${res.status}`);
    }
    const data = (await res.json()) as Record<string, unknown>;
    const items: SearchSourceItem[] = [];

    if (vertical === 'images' && Array.isArray(data.images)) {
      for (const raw of data.images as Array<Record<string, unknown>>) {
        const link = typeof raw.link === 'string' ? raw.link : '';
        const v = validateExternalHttpUrl(link);
        if (!v.ok) continue;
        items.push({
          id: items.length + 1,
          title: typeof raw.title === 'string' ? raw.title : getHostnameLabel(link),
          url: v.url.toString(),
          snippet: typeof raw.source === 'string' ? raw.source : '',
          sourceName: typeof raw.source === 'string' ? raw.source : getHostnameLabel(link),
          imageUrl: safeImageUrl(typeof raw.imageUrl === 'string' ? raw.imageUrl : undefined),
          thumbnailUrl: safeImageUrl(typeof raw.thumbnailUrl === 'string' ? raw.thumbnailUrl : undefined),
        });
        if (items.length >= 12) break;
      }
      return items;
    }

    if (vertical === 'news' && Array.isArray(data.news)) {
      for (const raw of data.news as Array<Record<string, unknown>>) {
        const link = typeof raw.link === 'string' ? raw.link : '';
        const v = validateExternalHttpUrl(link);
        if (!v.ok) continue;
        items.push({
          id: items.length + 1,
          title: typeof raw.title === 'string' ? raw.title : getHostnameLabel(link),
          url: v.url.toString(),
          snippet: typeof raw.snippet === 'string' ? raw.snippet : '',
          publishedDate: typeof raw.date === 'string' ? raw.date : undefined,
          sourceName: typeof raw.source === 'string' ? raw.source : getHostnameLabel(link),
          thumbnailUrl: safeImageUrl(typeof raw.imageUrl === 'string' ? raw.imageUrl : undefined),
        });
        if (items.length >= 10) break;
      }
      return items;
    }

    if (vertical === 'videos' && Array.isArray(data.videos)) {
      for (const raw of data.videos as Array<Record<string, unknown>>) {
        const link = typeof raw.link === 'string' ? raw.link : '';
        const v = validateExternalHttpUrl(link);
        if (!v.ok) continue;
        items.push({
          id: items.length + 1,
          title: typeof raw.title === 'string' ? raw.title : getHostnameLabel(link),
          url: v.url.toString(),
          snippet: typeof raw.snippet === 'string' ? raw.snippet : '',
          publishedDate: typeof raw.date === 'string' ? raw.date : undefined,
          sourceName: typeof raw.channel === 'string' ? raw.channel : getHostnameLabel(link),
          thumbnailUrl: safeImageUrl(typeof raw.imageUrl === 'string' ? raw.imageUrl : undefined),
          duration: typeof raw.duration === 'string' ? raw.duration : undefined,
        });
        if (items.length >= 10) break;
      }
      return items;
    }

    if (vertical === 'maps' && Array.isArray(data.places)) {
      for (const raw of data.places as Array<Record<string, unknown>>) {
        const title = typeof raw.title === 'string' ? raw.title : 'Place';
        const address = typeof raw.address === 'string' ? raw.address : '';
        const rawLink = typeof raw.website === 'string' ? raw.website : '';
        const validSite = rawLink ? validateExternalHttpUrl(rawLink) : null;
        const mapUrl = validSite?.ok
          ? validSite.url.toString()
          : buildGoogleVerticalUrl(`${title} ${address}`.trim(), 'maps');
        items.push({
          id: items.length + 1,
          title,
          url: mapUrl,
          snippet: address || (typeof raw.category === 'string' ? raw.category : ''),
          address,
          rating: typeof raw.rating === 'number' ? raw.rating : undefined,
          sourceName: 'Google Maps',
        });
        if (items.length >= 10) break;
      }
      return items;
    }

    if (Array.isArray(data.organic)) {
      for (const raw of data.organic as Array<Record<string, unknown>>) {
        const link = typeof raw.link === 'string' ? raw.link : '';
        const v = validateExternalHttpUrl(link);
        if (!v.ok) continue;
        items.push({
          id: items.length + 1,
          title: typeof raw.title === 'string' ? raw.title : getHostnameLabel(link),
          url: v.url.toString(),
          snippet: typeof raw.snippet === 'string' ? raw.snippet : '',
          publishedDate: typeof raw.date === 'string' ? raw.date : undefined,
          sourceName: getHostnameLabel(link),
        });
        if (items.length >= 10) break;
      }
    }
    return items;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

async function searchWithBrave(
  query: string,
  vertical: SearchVertical,
  apiKey: string,
  signal?: AbortSignal,
): Promise<SearchSourceItem[]> {
  const pathMap: Record<SearchVertical, string> = {
    all: 'https://api.search.brave.com/res/v1/web/search',
    images: 'https://api.search.brave.com/res/v1/images/search',
    news: 'https://api.search.brave.com/res/v1/news/search',
    videos: 'https://api.search.brave.com/res/v1/videos/search',
    maps: 'https://api.search.brave.com/res/v1/web/search',
  };
  const q = vertical === 'maps' ? `${query} location map` : query;
  const target = `${pathMap[vertical]}?q=${encodeURIComponent(q)}&count=10`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const res = await fetch(target, {
      headers: {
        Accept: 'application/json',
        'X-Subscription-Token': apiKey,
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Brave Search API returned HTTP ${res.status}`);
    }
    const data = (await res.json()) as Record<string, unknown>;
    const items: SearchSourceItem[] = [];

    if (vertical === 'images' && Array.isArray(data.results)) {
      for (const raw of data.results as Array<Record<string, unknown>>) {
        const link = typeof raw.url === 'string' ? raw.url : '';
        const v = validateExternalHttpUrl(link);
        if (!v.ok) continue;
        const props = (raw.properties ?? {}) as Record<string, unknown>;
        const thumb = (raw.thumbnail ?? {}) as Record<string, unknown>;
        items.push({
          id: items.length + 1,
          title: typeof raw.title === 'string' ? raw.title : getHostnameLabel(link),
          url: v.url.toString(),
          snippet: typeof raw.source === 'string' ? raw.source : '',
          sourceName: typeof raw.source === 'string' ? raw.source : getHostnameLabel(link),
          imageUrl: safeImageUrl(typeof props.url === 'string' ? props.url : undefined),
          thumbnailUrl: safeImageUrl(typeof thumb.src === 'string' ? thumb.src : undefined),
        });
        if (items.length >= 12) break;
      }
      return items;
    }

    const rawList =
      vertical === 'news' || vertical === 'videos'
        ? (Array.isArray(data.results) ? data.results : [])
        : Array.isArray((data.web as { results?: unknown[] } | undefined)?.results)
          ? (data.web as { results: unknown[] }).results
          : [];

    for (const rawObj of rawList as Array<Record<string, unknown>>) {
      const link = typeof rawObj.url === 'string' ? rawObj.url : '';
      const v = validateExternalHttpUrl(link);
      if (!v.ok) continue;
      const thumb = (rawObj.thumbnail ?? {}) as Record<string, unknown>;
      items.push({
        id: items.length + 1,
        title: typeof rawObj.title === 'string' ? decodeHtmlEntities(rawObj.title) : getHostnameLabel(link),
        url: v.url.toString(),
        snippet:
          typeof rawObj.description === 'string'
            ? decodeHtmlEntities(rawObj.description.replace(/<[^>]+>/g, ''))
            : '',
        publishedDate: typeof rawObj.age === 'string' ? rawObj.age : undefined,
        sourceName: getHostnameLabel(link),
        thumbnailUrl: safeImageUrl(typeof thumb.src === 'string' ? thumb.src : undefined),
      });
      if (items.length >= 10) break;
    }
    return items;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

export async function searchWebMulti(
  query: string,
  vertical: SearchVertical = 'all',
  signal?: AbortSignal,
): Promise<BrowserSearchPayload> {
  const cleanQuery = query.trim();
  const canonicalGoogleUrl = buildGoogleVerticalUrl(cleanQuery, vertical);
  if (!cleanQuery) {
    return {
      query: '',
      vertical,
      canonicalGoogleUrl,
      searchProvider: 'duckduckgo_wiki',
      providerLabel: 'Live Web Search',
      results: [],
    };
  }

  // 1. Prefer real Google Search API via Serper when configured in Secret Manager / env
  const serperKey = getDecryptedSecret('serper');
  if (serperKey) {
    try {
      const results = await searchWithSerper(cleanQuery, vertical, serperKey, signal);
      return {
        query: cleanQuery,
        vertical,
        canonicalGoogleUrl,
        searchProvider: 'serper',
        providerLabel: 'Google Search (Serper API)',
        results,
      };
    } catch (err) {
      if (signal?.aborted) throw err;
      // Fall through cleanly with note
    }
  }

  // 2. Next prefer Brave Search API when configured
  const braveKey = getDecryptedSecret('brave_search');
  if (braveKey) {
    try {
      const results = await searchWithBrave(cleanQuery, vertical, braveKey, signal);
      return {
        query: cleanQuery,
        vertical,
        canonicalGoogleUrl,
        searchProvider: 'brave_search',
        providerLabel: 'Brave Search API',
        results,
      };
    } catch (err) {
      if (signal?.aborted) throw err;
    }
  }

  // 3. Fallback: Real live DuckDuckGo + Wikipedia web search (zero API key required)
  const verticalQuery =
    vertical === 'news'
      ? `${cleanQuery} news`
      : vertical === 'images'
        ? `${cleanQuery} images`
        : vertical === 'videos'
          ? `${cleanQuery} video`
          : vertical === 'maps'
            ? `${cleanQuery} location map`
            : cleanQuery;

  const rawResults = await searchWebDuckDuckGo(verticalQuery);
  const results: SearchSourceItem[] = rawResults.map((r, idx) => ({
    id: idx + 1,
    title: r.title,
    url: r.url,
    snippet: r.snippet,
    sourceName: getHostnameLabel(r.url),
  }));

  const note =
    vertical !== 'all'
      ? `Showing live web results for Google ${vertical[0].toUpperCase() + vertical.slice(1)}. Add a Serper or Brave Search API key in Settings → Secrets for dedicated ${vertical} results in web preview.`
      : 'Web preview cannot iframe google.com directly. Showing real live web results from DuckDuckGo/Wikipedia while preserving your Google Search URL. Add a Serper API key for direct Google results here, or run npm run desktop for embedded Chromium.';

  return {
    query: cleanQuery,
    vertical,
    canonicalGoogleUrl,
    searchProvider: 'duckduckgo_wiki',
    providerLabel: 'Live Web Index (DuckDuckGo / Wikipedia)',
    results,
    note,
  };
}

export async function getSearchSuggestions(query: string): Promise<string[]> {
  const clean = query.trim();
  if (!clean || clean.length < 2 || clean.length > 160) return [];
  // Skip suggestions when user is clearly typing a full URL
  if (/^https?:\/\//i.test(clean)) return [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const url = `https://suggestqueries.google.com/complete/search?client=firefox&hl=en&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; VISIONDesktop/3.0)',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data = (await res.json()) as unknown;
    if (!Array.isArray(data) || !Array.isArray(data[1])) return [];
    return data[1]
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, 7)
      .map((item) => item.trim());
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchMultiplePages(
  urls: string[],
  maxConcurrency = 3,
  signal?: AbortSignal,
): Promise<Map<string, { ok: true; page: FetchedPageResult } | { ok: false; error: string }>> {
  const results = new Map<string, { ok: true; page: FetchedPageResult } | { ok: false; error: string }>();
  const uniqueUrls = Array.from(new Set(urls)).slice(0, 12);
  let cursor = 0;

  async function worker() {
    while (cursor < uniqueUrls.length) {
      if (signal?.aborted) break;
      const idx = cursor++;
      const target = uniqueUrls[idx];
      try {
        const page = await fetchAndExtractPage(target, signal);
        if (page.status >= 400 || page.textContent.trim().length < 40) {
          results.set(target, {
            ok: false,
            error: `HTTP ${page.status} or minimal readable text returned.`,
          });
        } else {
          results.set(target, { ok: true, page });
        }
      } catch (err) {
        results.set(target, {
          ok: false,
          error: err instanceof Error ? err.message.slice(0, 160) : 'Unable to fetch page.',
        });
      }
    }
  }

  const workers = Array.from({ length: Math.min(maxConcurrency, uniqueUrls.length || 1) }, () => worker());
  await Promise.all(workers);
  return results;
}
