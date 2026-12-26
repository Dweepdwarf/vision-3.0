export interface ElectronTabSnapshot {
  id: string;
  url: string;
  title: string;
  favicon?: string;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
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
  findInPage: (tabId: string, text: string, forward?: boolean) => Promise<void>;
  stopFindInPage: (tabId: string) => Promise<void>;
  setBounds: (bounds: ElectronBrowserBounds) => Promise<void>;
  setVisible: (visible: boolean) => Promise<void>;
  readPageContent: (tabId: string) => Promise<ElectronPageContent | null>;
  openExternalConfirmed: (url: string) => Promise<boolean>;
  onStateChange: (cb: (state: ElectronBrowserState) => void) => () => void;
  onProtocolRequest: (cb: (req: { url: string; protocol: string }) => void) => () => void;
}

declare global {
  interface Window {
    visionBrowser?: VisionBrowserBridge;
  }
}

export {};
