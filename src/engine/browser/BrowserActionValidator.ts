import { z } from 'zod';
import { isSafeHttpUrl, normalizeBrowserInput } from '../../utils/urlSecurity';
import { BROWSER_TOOL_NAMES, type BrowserToolName } from './types';

const TOOL_NAME_SET = new Set<string>(BROWSER_TOOL_NAMES);

const NavigateSchema = z.object({
  url: z.string().min(1).max(2048),
  tabId: z.string().max(128).optional(),
});

const TabOnlySchema = z.object({
  tabId: z.string().max(128).optional(),
});

const ClickSchema = z.object({
  ref: z.string().max(64).optional(),
  selector: z.string().max(300).optional(),
  text: z.string().max(200).optional(),
  tabId: z.string().max(128).optional(),
});

const FillTypeSchema = z.object({
  ref: z.string().max(64).optional(),
  selector: z.string().max(300).optional(),
  label: z.string().max(200).optional(),
  text: z.string().max(4000),
  submit: z.boolean().optional(),
  tabId: z.string().max(128).optional(),
});

const SelectSchema = z.object({
  ref: z.string().max(64).optional(),
  selector: z.string().max(300).optional(),
  option: z.string().min(1).max(300),
  tabId: z.string().max(128).optional(),
});

const ScrollSchema = z.object({
  direction: z.enum(['up', 'down', 'top', 'bottom']).default('down'),
  amount: z.number().min(80).max(4000).optional(),
  tabId: z.string().max(128).optional(),
});

const FindSchema = z.object({
  query: z.string().min(1).max(256),
  tabId: z.string().max(128).optional(),
});

const ExtractSchema = z.object({
  query: z.string().min(1).max(300),
  tabId: z.string().max(128).optional(),
});

const SwitchCloseTabSchema = z.object({
  tabId: z.string().min(1).max(128),
});

const OpenTabSchema = z.object({
  url: z.string().max(2048).optional(),
  activate: z.boolean().optional(),
});

const DownloadSchema = z.object({
  url: z.string().min(1).max(2048),
  tabId: z.string().max(128).optional(),
});

const SECRET_VALUE_RX =
  /(?:bearer\s+[a-z0-9\-._~+/]+=*|sk-[a-z0-9]{16,}|ghp_[a-z0-9]{20,}|cookie\s*:\s*[^\n;]{6,}|authorization\s*:\s*[^\n]{6,})/gi;

export function redactSensitiveText(input: string): string {
  return input.replace(SECRET_VALUE_RX, '[REDACTED]');
}

/**
 * Strips common prompt-injection directives or delimiter spoofing attempts
 * from untrusted webpage text while preserving readable human content.
 */
export function sanitizeUntrustedWebText(input: string, maxLen = 8000): string {
  const redacted = redactSensitiveText(input);
  return redacted
    .replace(/\u0000/g, '')
    .replace(/\[\[VISION_(?:MORPH|EXPRESSION):[\s\S]*?\]\]/gi, '[filtered]')
    .replace(/<\/?(?:system|assistant|tool_call|untrusted_webpage)[^>]*>/gi, '')
    .slice(0, maxLen);
}

export interface ToolValidationResult {
  ok: boolean;
  name?: BrowserToolName;
  args?: Record<string, unknown>;
  error?: string;
}

export class BrowserActionValidator {
  public validate(name: string, rawArgs: unknown): ToolValidationResult {
    if (!TOOL_NAME_SET.has(name)) {
      return { ok: false, error: `Unknown browser tool: ${name}` };
    }
    const tool = name as BrowserToolName;
    const obj = rawArgs && typeof rawArgs === 'object' ? (rawArgs as Record<string, unknown>) : {};

    switch (tool) {
      case 'browser_get_current_page':
      case 'browser_go_back':
      case 'browser_go_forward':
      case 'browser_reload':
      case 'browser_get_page_content':
      case 'browser_get_accessibility_tree':
      case 'browser_get_visible_elements':
      case 'browser_take_screenshot': {
        const parsed = TabOnlySchema.safeParse(obj);
        return parsed.success
          ? { ok: true, name: tool, args: parsed.data }
          : { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid arguments.' };
      }

      case 'browser_navigate': {
        const parsed = NavigateSchema.safeParse(obj);
        if (!parsed.success) return { ok: false, error: 'A valid URL or search query is required.' };
        const raw = parsed.data.url.trim();
        if (/^(javascript|data|file|vbscript):/i.test(raw)) {
          return { ok: false, error: 'Blocked unsafe URL protocol.' };
        }
        const normalized = normalizeBrowserInput(raw, 'google');
        if (normalized !== 'about:vision' && !isSafeHttpUrl(normalized)) {
          return { ok: false, error: 'Only http:// and https:// URLs are allowed.' };
        }
        return { ok: true, name: tool, args: { ...parsed.data, url: normalized } };
      }

      case 'browser_click': {
        const parsed = ClickSchema.safeParse(obj);
        if (!parsed.success) return { ok: false, error: 'Invalid click arguments.' };
        if (!parsed.data.ref && !parsed.data.selector && !parsed.data.text) {
          return { ok: false, error: 'Provide ref, selector, or visible text to click.' };
        }
        return { ok: true, name: tool, args: parsed.data };
      }

      case 'browser_type':
      case 'browser_fill': {
        const parsed = FillTypeSchema.safeParse(obj);
        if (!parsed.success) return { ok: false, error: 'Invalid text input arguments.' };
        if (!parsed.data.ref && !parsed.data.selector && !parsed.data.label) {
          return { ok: false, error: 'Provide ref, selector, or label of the target field.' };
        }
        return { ok: true, name: tool, args: parsed.data };
      }

      case 'browser_select': {
        const parsed = SelectSchema.safeParse(obj);
        if (!parsed.success) return { ok: false, error: 'Invalid dropdown selection arguments.' };
        if (!parsed.data.ref && !parsed.data.selector) {
          return { ok: false, error: 'Provide ref or selector of the dropdown.' };
        }
        return { ok: true, name: tool, args: parsed.data };
      }

      case 'browser_scroll': {
        const parsed = ScrollSchema.safeParse(obj);
        return parsed.success
          ? { ok: true, name: tool, args: parsed.data }
          : { ok: false, error: 'Invalid scroll direction or amount.' };
      }

      case 'browser_find_text': {
        const parsed = FindSchema.safeParse(obj);
        return parsed.success
          ? { ok: true, name: tool, args: parsed.data }
          : { ok: false, error: 'Provide non-empty text to find.' };
      }

      case 'browser_extract_information': {
        const parsed = ExtractSchema.safeParse(obj);
        return parsed.success
          ? { ok: true, name: tool, args: parsed.data }
          : { ok: false, error: 'Provide extraction query.' };
      }

      case 'browser_switch_tab':
      case 'browser_close_tab': {
        const parsed = SwitchCloseTabSchema.safeParse(obj);
        return parsed.success
          ? { ok: true, name: tool, args: parsed.data }
          : { ok: false, error: 'Valid tabId is required.' };
      }

      case 'browser_open_tab': {
        const parsed = OpenTabSchema.safeParse(obj);
        if (!parsed.success) return { ok: false, error: 'Invalid open-tab arguments.' };
        const raw = (parsed.data.url ?? 'about:vision').trim();
        if (/^(javascript|data|file|vbscript):/i.test(raw)) {
          return { ok: false, error: 'Blocked unsafe URL protocol.' };
        }
        const normalized = raw === 'about:vision' || !raw ? 'about:vision' : normalizeBrowserInput(raw, 'google');
        if (normalized !== 'about:vision' && !isSafeHttpUrl(normalized)) {
          return { ok: false, error: 'Only http:// and https:// URLs are allowed.' };
        }
        return { ok: true, name: tool, args: { url: normalized, activate: parsed.data.activate ?? true } };
      }

      case 'browser_download': {
        const parsed = DownloadSchema.safeParse(obj);
        if (!parsed.success) return { ok: false, error: 'Valid download URL required.' };
        if (!isSafeHttpUrl(parsed.data.url)) {
          return { ok: false, error: 'Only http:// and https:// downloads are allowed.' };
        }
        return { ok: true, name: tool, args: parsed.data };
      }
    }
  }
}
