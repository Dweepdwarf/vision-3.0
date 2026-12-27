export interface ElectronTabSnapshot {
  id: string;
  url: string;
  title: string;
  favicon?: string;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  zoomFactor?: number;
  crashed?: boolean;
  unresponsive?: boolean;
  error: string | null;
}

export interface ElectronBrowserState {
  tabs: ElectronTabSnapshot[];
  activeTabId: string | null;
}

export interface ElectronBrowserBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ElectronPageContent {
  url: string;
  title: string;
  textContent: string;
}

export interface ElectronDOMElement {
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

export interface ElectronPageInspection {
  url: string;
  title: string;
  description: string;
  lang: string;
  textContent: string;
  selectedText: string;
  headings: Array<{ level: number; text: string }>;
  links: Array<{ ref: string; text: string; url: string }>;
  buttons: ElectronDOMElement[];
  formFields: ElectronDOMElement[];
  metadata: Record<string, string>;
  scrollY: number;
  scrollHeight: number;
  viewportHeight: number;
}

export interface ElectronAXNode {
  role: string;
  name: string;
  depth: number;
  ref?: string;
  focused?: boolean;
  disabled?: boolean;
  value?: string;
}

export interface ElectronDOMActionResult {
  ok: boolean;
  message: string;
  targetLabel?: string;
  sensitiveBlocked?: boolean;
  requiresConfirmation?: boolean;
  value?: string;
}

export interface ElectronDownloadSnapshot {
  id: string;
  filename: string;
  url: string;
  savePath: string;
  receivedBytes: number;
  totalBytes: number;
  state: 'progressing' | 'completed' | 'cancelled' | 'interrupted';
}

export interface ElectronPermissionPrompt {
  id: string;
  origin: string;
  permission: string;
}

export interface ElectronScreenshot {
  dataUrl: string;
  width: number;
  height: number;
}

export interface VisionBrowserBridge {
  isElectron: true;
  getState: () => Promise<ElectronBrowserState>;
  createTab: (url?: string, activate?: boolean) => Promise<ElectronBrowserState>;
  switchTab: (tabId: string) => Promise<ElectronBrowserState>;
  closeTab: (tabId: string) => Promise<ElectronBrowserState>;
  navigate: (tabId: string, url: string) => Promise<{ ok: boolean; error?: string }>;
  goBack: (tabId: string) => Promise<void>;
  goForward: (tabId: string) => Promise<void>;
  reload: (tabId: string) => Promise<void>;
  stop: (tabId: string) => Promise<void>;
  setZoom: (tabId: string, factor: number) => Promise<number>;
  findInPage: (tabId: string, text: string, forward?: boolean) => Promise<void>;
  stopFindInPage: (tabId: string) => Promise<void>;
  setBounds: (bounds: ElectronBrowserBounds) => Promise<void>;
  setVisible: (visible: boolean) => Promise<void>;
  readPageContent: (tabId: string) => Promise<ElectronPageContent | null>;
  inspectPage: (tabId: string) => Promise<ElectronPageInspection | null>;
  getAccessibilityTree: (tabId: string) => Promise<ElectronAXNode[]>;
  clickElement: (
    tabId: string,
    target: { ref?: string; selector?: string; text?: string },
  ) => Promise<ElectronDOMActionResult>;
  fillElement: (
    tabId: string,
    target: { ref?: string; selector?: string; label?: string; text: string; submit?: boolean; mode: 'type' | 'fill' },
  ) => Promise<ElectronDOMActionResult>;
  selectOption: (
    tabId: string,
    target: { ref?: string; selector?: string; option: string },
  ) => Promise<ElectronDOMActionResult>;
  scrollPage: (
    tabId: string,
    direction: 'up' | 'down' | 'top' | 'bottom',
    amount?: number,
  ) => Promise<ElectronDOMActionResult>;
  extractInfo: (
    tabId: string,
    query: string,
  ) => Promise<{ url: string; title: string; matches: string[]; prices: string[] } | null>;
  captureScreenshot: (tabId: string) => Promise<ElectronScreenshot | null>;
  downloadUrl: (tabId: string, url: string) => Promise<{ ok: boolean; error?: string }>;
  getDownloads: () => Promise<ElectronDownloadSnapshot[]>;
  respondPermission: (reqId: string, granted: boolean) => Promise<void>;
  openExternalConfirmed: (url: string) => Promise<boolean>;
  onStateChange: (cb: (state: ElectronBrowserState) => void) => () => void;
  onDownloadUpdate: (cb: (item: ElectronDownloadSnapshot) => void) => () => void;
  onPermissionRequest: (cb: (req: ElectronPermissionPrompt) => void) => () => void;
  onFindResult: (cb: (res: { tabId: string; activeMatchOrdinal: number; matches: number }) => void) => () => void;
  onCrashEvent: (cb: (ev: { tabId: string; reason: string }) => void) => () => void;
  onProtocolRequest: (cb: (req: { url: string; protocol: string }) => void) => () => void;
}

declare global {
  interface Window {
    visionBrowser?: VisionBrowserBridge;
  }
}

export {};
