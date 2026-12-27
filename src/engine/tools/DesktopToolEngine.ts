import type { ToolCallRecord } from '../../types/vision';

export type VisionToolName =
  | 'open_website'
  | 'search_web'
  | 'manage_tabs'
  | 'summarize_page'
  | 'explain_selection'
  | 'compare_tabs'
  | 'desktop_open_app'
  | 'desktop_find_file'
  | 'desktop_open_folder'
  | 'desktop_create_file'
  | 'desktop_system_setting';

export interface VisionToolSpec {
  name: VisionToolName;
  category: 'browser' | 'desktop';
  description: string;
  requiresConfirmation: boolean;
  requiresDesktopBridge: boolean;
}

export const VISION_TOOL_REGISTRY: Record<VisionToolName, VisionToolSpec> = {
  open_website: {
    name: 'open_website',
    category: 'browser',
    description: 'Open an HTTP/HTTPS URL inside the integrated VISION browser.',
    requiresConfirmation: false,
    requiresDesktopBridge: false,
  },
  search_web: {
    name: 'search_web',
    category: 'browser',
    description: 'Search the web using VISION live search intelligence.',
    requiresConfirmation: false,
    requiresDesktopBridge: false,
  },
  manage_tabs: {
    name: 'manage_tabs',
    category: 'browser',
    description: 'Create, switch, or close integrated browser tabs.',
    requiresConfirmation: false,
    requiresDesktopBridge: false,
  },
  summarize_page: {
    name: 'summarize_page',
    category: 'browser',
    description: 'Summarize the active integrated browser page.',
    requiresConfirmation: false,
    requiresDesktopBridge: false,
  },
  explain_selection: {
    name: 'explain_selection',
    category: 'browser',
    description: 'Explain selected text from the active webpage.',
    requiresConfirmation: false,
    requiresDesktopBridge: false,
  },
  compare_tabs: {
    name: 'compare_tabs',
    category: 'browser',
    description: 'Compare information across currently open browser tabs.',
    requiresConfirmation: false,
    requiresDesktopBridge: false,
  },
  desktop_open_app: {
    name: 'desktop_open_app',
    category: 'desktop',
    description: 'Launch an approved desktop application via native Electron bridge.',
    requiresConfirmation: true,
    requiresDesktopBridge: true,
  },
  desktop_find_file: {
    name: 'desktop_find_file',
    category: 'desktop',
    description: 'Search permitted user folders for files via native Electron bridge.',
    requiresConfirmation: false,
    requiresDesktopBridge: true,
  },
  desktop_open_folder: {
    name: 'desktop_open_folder',
    category: 'desktop',
    description: 'Open a permitted folder in the OS file explorer.',
    requiresConfirmation: false,
    requiresDesktopBridge: true,
  },
  desktop_create_file: {
    name: 'desktop_create_file',
    category: 'desktop',
    description: 'Create a file inside a permitted folder after explicit confirmation.',
    requiresConfirmation: true,
    requiresDesktopBridge: true,
  },
  desktop_system_setting: {
    name: 'desktop_system_setting',
    category: 'desktop',
    description: 'Change an approved OS setting after explicit confirmation.',
    requiresConfirmation: true,
    requiresDesktopBridge: true,
  },
};

export interface BrowserToolContext {
  openWebsite: (url: string) => void;
  searchWeb: (query: string) => void;
  manageTabs: (action: 'new' | 'close' | 'list') => string;
  summarizePage: () => Promise<string> | string;
  explainSelection: (text: string) => Promise<string> | string;
  compareTabs: () => string;
}

export function getToolRuntime(): 'web_preview' | 'desktop_electron' {
  if (typeof window !== 'undefined' && (window as unknown as { visionDesktop?: unknown }).visionDesktop) {
    return 'desktop_electron';
  }
  return 'web_preview';
}

export function isKnownTool(name: string): name is VisionToolName {
  return name in VISION_TOOL_REGISTRY;
}

/**
 * Executes a validated, typed browser or desktop tool call.
 * Desktop tools never run arbitrary shell commands; in web preview they honestly
 * return `unsupported_runtime`.
 */
export async function executeVisionTool(
  name: string,
  args: Record<string, unknown>,
  browserCtx: BrowserToolContext,
  options?: { confirmed?: boolean },
): Promise<ToolCallRecord> {
  const id = `tool-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const executedAt = new Date().toISOString();
  const runtime = getToolRuntime();

  if (!isKnownTool(name)) {
    return {
      id,
      name,
      arguments: args,
      status: 'error',
      error: `Unknown tool: ${name}`,
      runtime,
      executedAt,
    };
  }

  const spec = VISION_TOOL_REGISTRY[name];

  if (spec.requiresConfirmation && !options?.confirmed) {
    return {
      id,
      name,
      arguments: args,
      status: 'pending_confirmation',
      result: `Confirmation required to run "${name}".`,
      runtime,
      executedAt,
    };
  }

  if (spec.requiresDesktopBridge) {
    const resp = await fetch('/api/tools/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, arguments: args, confirmed: Boolean(options?.confirmed) }),
    }).catch(() => null);
    if (resp && resp.ok) {
      const data = (await resp.json()) as { record: ToolCallRecord };
      return data.record;
    }
    return {
      id,
      name,
      arguments: args,
      status: 'unsupported_runtime',
      result: `Desktop control "${name}" requires the native VISION Electron bridge with OS permissions.`,
      runtime,
      executedAt,
    };
  }

  switch (name) {
    case 'open_website': {
      const rawUrl = String(args.url ?? '').trim();
      if (!/^https?:\/\//i.test(rawUrl)) {
        return {
          id,
          name,
          arguments: args,
          status: 'error',
          error: 'Only http:// or https:// URLs can be opened.',
          runtime,
          executedAt,
        };
      }
      browserCtx.openWebsite(rawUrl);
      return {
        id,
        name,
        arguments: args,
        status: 'executed',
        result: `Opened ${rawUrl} in the integrated browser.`,
        runtime,
        executedAt,
      };
    }
    case 'search_web': {
      const query = String(args.query ?? '').trim();
      if (!query) {
        return { id, name, arguments: args, status: 'error', error: 'Search query is required.', runtime, executedAt };
      }
      browserCtx.searchWeb(query);
      return { id, name, arguments: args, status: 'executed', result: `Searched web for "${query}".`, runtime, executedAt };
    }
    case 'manage_tabs': {
      const action = args.action === 'close' || args.action === 'list' ? args.action : 'new';
      const result = browserCtx.manageTabs(action);
      return { id, name, arguments: args, status: 'executed', result, runtime, executedAt };
    }
    case 'summarize_page': {
      const result = await browserCtx.summarizePage();
      return { id, name, arguments: args, status: 'executed', result, runtime, executedAt };
    }
    case 'explain_selection': {
      const result = await browserCtx.explainSelection(String(args.text ?? ''));
      return { id, name, arguments: args, status: 'executed', result, runtime, executedAt };
    }
    case 'compare_tabs': {
      const result = browserCtx.compareTabs();
      return { id, name, arguments: args, status: 'executed', result, runtime, executedAt };
    }
    default:
      return {
        id,
        name,
        arguments: args,
        status: 'unsupported_runtime',
        result: `Tool "${name}" is not available in ${runtime}.`,
        runtime,
        executedAt,
      };
  }
}

/**
 * Lightweight explicit command detector for direct user requests such as
 * "open youtube.com" or "search quantum computing".
 */
export function detectDirectBrowserIntent(
  text: string,
): { name: VisionToolName; args: Record<string, unknown> } | null {
  const trimmed = text.trim();
  const openMatch = trimmed.match(/^open\s+((?:https?:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*)?)$/i);
  if (openMatch) {
    const raw = openMatch[1];
    const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    return { name: 'open_website', args: { url } };
  }
  const searchMatch = trimmed.match(/^(?:search(?: the web)? for|google)\s+(.+)$/i);
  if (searchMatch && searchMatch[1].trim().length >= 2) {
    return { name: 'search_web', args: { query: searchMatch[1].trim() } };
  }
  if (/^summarize (?:this )?(?:page|site|article)\.?$/i.test(trimmed)) {
    return { name: 'summarize_page', args: {} };
  }
  if (/^compare (?:my |the |open )?tabs\.?$/i.test(trimmed)) {
    return { name: 'compare_tabs', args: {} };
  }
  return null;
}
