export type BrowserRuntimeMode = 'desktop_electron' | 'web_preview';

export const BROWSER_TOOL_NAMES = [
  'browser_get_current_page',
  'browser_navigate',
  'browser_go_back',
  'browser_go_forward',
  'browser_reload',
  'browser_get_page_content',
  'browser_get_accessibility_tree',
  'browser_get_visible_elements',
  'browser_click',
  'browser_type',
  'browser_fill',
  'browser_select',
  'browser_scroll',
  'browser_find_text',
  'browser_extract_information',
  'browser_take_screenshot',
  'browser_switch_tab',
  'browser_open_tab',
  'browser_close_tab',
  'browser_download',
] as const;

export type BrowserToolName = (typeof BROWSER_TOOL_NAMES)[number];

export type BrowserPermissionClass =
  | 'safe_read'
  | 'safe_nav'
  | 'interactive'
  | 'consequential'
  | 'blocked';

export interface DOMHeading {
  level: number;
  text: string;
}

export interface DOMLinkInfo {
  ref: string;
  text: string;
  url: string;
}

export interface DOMElementInfo {
  ref: string;
  tag: string;
  role: string;
  type?: string;
  label: string;
  text: string;
  href?: string;
  name?: string;
  id?: string;
  placeholder?: string;
  disabled?: boolean;
  sensitive?: boolean;
  consequential?: boolean;
  rect?: { x: number; y: number; width: number; height: number };
}

export interface AXNode {
  role: string;
  name: string;
  depth: number;
  ref?: string;
  focused?: boolean;
  disabled?: boolean;
  value?: string;
}

export interface PageSnapshot {
  tabId: string;
  url: string;
  title: string;
  description: string;
  lang: string;
  isLoading: boolean;
  iframeBlocked?: boolean;
  source: 'electron_live' | 'server_fetch' | 'search_results' | 'home';
  textContent: string;
  selectedText: string;
  headings: DOMHeading[];
  links: DOMLinkInfo[];
  buttons: DOMElementInfo[];
  formFields: DOMElementInfo[];
  accessibilitySummary: string;
  metadata: Record<string, string>;
  error: string | null;
  scrollY?: number;
  scrollHeight?: number;
  viewportHeight?: number;
  capturedAt: string;
}

export interface BrowserTabSummary {
  id: string;
  url: string;
  title: string;
  isLoading: boolean;
  active: boolean;
  zoomFactor?: number;
  crashed?: boolean;
  error: string | null;
}

export interface BrowserToolCall {
  id: string;
  name: BrowserToolName;
  arguments: Record<string, unknown>;
}

export interface BrowserToolResult {
  toolCallId: string;
  name: BrowserToolName;
  ok: boolean;
  summary: string;
  data?: unknown;
  error?: string;
  requiresConfirmation?: boolean;
  confirmationId?: string;
  screenshotDataUrl?: string;
  runtimeMode: BrowserRuntimeMode;
  untrustedWebContent?: boolean;
}

export interface PermissionEvaluation {
  classification: BrowserPermissionClass;
  requiresConfirmation: boolean;
  blocked: boolean;
  reason: string;
}

export interface PendingConfirmation {
  id: string;
  toolCall: BrowserToolCall;
  tabId: string;
  tabUrl: string;
  reason: string;
  summary: string;
  createdAt: string;
}

export interface BrowserActionLogEntry {
  id: string;
  tool: BrowserToolName;
  tabId: string;
  url: string;
  summary: string;
  status: 'ok' | 'error' | 'awaiting_confirmation' | 'denied' | 'cancelled';
  timestamp: string;
}

export interface BrowserTaskStep {
  id: string;
  index: number;
  tool?: BrowserToolName;
  description: string;
  status: 'pending' | 'running' | 'awaiting_confirmation' | 'done' | 'error' | 'cancelled';
  resultSummary?: string;
}

export interface BrowserTaskPlan {
  id: string;
  goal: string;
  status: 'idle' | 'running' | 'awaiting_confirmation' | 'completed' | 'failed' | 'cancelled';
  steps: BrowserTaskStep[];
  startedAt: string;
  finishedAt?: string;
}

export interface OpenAIToolDefinition {
  type: 'function';
  function: {
    name: BrowserToolName;
    description: string;
    parameters: {
      type: 'object';
      properties: Record<string, unknown>;
      required?: string[];
    };
  };
}
