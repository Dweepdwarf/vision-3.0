import { contextBridge, ipcRenderer } from 'electron';
import type {
  ElectronBrowserBounds,
  ElectronBrowserState,
  ElectronDownloadSnapshot,
  ElectronPermissionPrompt,
  VisionBrowserBridge,
} from '../src/types/electron';

const bridge: VisionBrowserBridge = {
  isElectron: true,
  getState: () => ipcRenderer.invoke('vision-browser:get-state'),
  createTab: (url?: string, activate = true) =>
    ipcRenderer.invoke('vision-browser:create-tab', url, activate),
  switchTab: (tabId: string) => ipcRenderer.invoke('vision-browser:switch-tab', tabId),
  closeTab: (tabId: string) => ipcRenderer.invoke('vision-browser:close-tab', tabId),
  navigate: (tabId: string, url: string) =>
    ipcRenderer.invoke('vision-browser:navigate', tabId, url),
  goBack: (tabId: string) => ipcRenderer.invoke('vision-browser:go-back', tabId),
  goForward: (tabId: string) => ipcRenderer.invoke('vision-browser:go-forward', tabId),
  reload: (tabId: string) => ipcRenderer.invoke('vision-browser:reload', tabId),
  stop: (tabId: string) => ipcRenderer.invoke('vision-browser:stop', tabId),
  setZoom: (tabId: string, factor: number) =>
    ipcRenderer.invoke('vision-browser:set-zoom', tabId, factor),
  findInPage: (tabId: string, text: string, forward = true) =>
    ipcRenderer.invoke('vision-browser:find-in-page', tabId, text, forward),
  stopFindInPage: (tabId: string) => ipcRenderer.invoke('vision-browser:stop-find-in-page', tabId),
  setBounds: (bounds: ElectronBrowserBounds) =>
    ipcRenderer.invoke('vision-browser:set-bounds', bounds),
  setVisible: (visible: boolean) => ipcRenderer.invoke('vision-browser:set-visible', visible),
  readPageContent: (tabId: string) =>
    ipcRenderer.invoke('vision-browser:read-page-content', tabId),
  inspectPage: (tabId: string) => ipcRenderer.invoke('vision-browser:inspect-page', tabId),
  getAccessibilityTree: (tabId: string) =>
    ipcRenderer.invoke('vision-browser:get-ax-tree', tabId),
  clickElement: (tabId, target) =>
    ipcRenderer.invoke('vision-browser:click-element', tabId, target),
  fillElement: (tabId, target) =>
    ipcRenderer.invoke('vision-browser:fill-element', tabId, target),
  selectOption: (tabId, target) =>
    ipcRenderer.invoke('vision-browser:select-option', tabId, target),
  scrollPage: (tabId, direction, amount) =>
    ipcRenderer.invoke('vision-browser:scroll-page', tabId, direction, amount),
  extractInfo: (tabId, query) => ipcRenderer.invoke('vision-browser:extract-info', tabId, query),
  captureScreenshot: (tabId) => ipcRenderer.invoke('vision-browser:capture-screenshot', tabId),
  downloadUrl: (tabId, url) => ipcRenderer.invoke('vision-browser:download-url', tabId, url),
  getDownloads: () => ipcRenderer.invoke('vision-browser:get-downloads'),
  respondPermission: (reqId, granted) =>
    ipcRenderer.invoke('vision-browser:respond-permission', reqId, granted),
  openExternalConfirmed: (url: string) =>
    ipcRenderer.invoke('vision-browser:open-external-confirmed', url),
  onStateChange: (cb: (state: ElectronBrowserState) => void) => {
    const listener = (_e: unknown, state: ElectronBrowserState) => cb(state);
    ipcRenderer.on('vision-browser:state', listener);
    return () => ipcRenderer.removeListener('vision-browser:state', listener);
  },
  onDownloadUpdate: (cb: (item: ElectronDownloadSnapshot) => void) => {
    const listener = (_e: unknown, item: ElectronDownloadSnapshot) => cb(item);
    ipcRenderer.on('vision-browser:download-update', listener);
    return () => ipcRenderer.removeListener('vision-browser:download-update', listener);
  },
  onPermissionRequest: (cb: (req: ElectronPermissionPrompt) => void) => {
    const listener = (_e: unknown, req: ElectronPermissionPrompt) => cb(req);
    ipcRenderer.on('vision-browser:permission-request', listener);
    return () => ipcRenderer.removeListener('vision-browser:permission-request', listener);
  },
  onFindResult: (cb: (res: { tabId: string; activeMatchOrdinal: number; matches: number }) => void) => {
    const listener = (_e: unknown, res: { tabId: string; activeMatchOrdinal: number; matches: number }) => cb(res);
    ipcRenderer.on('vision-browser:find-result', listener);
    return () => ipcRenderer.removeListener('vision-browser:find-result', listener);
  },
  onCrashEvent: (cb: (ev: { tabId: string; reason: string }) => void) => {
    const listener = (_e: unknown, ev: { tabId: string; reason: string }) => cb(ev);
    ipcRenderer.on('vision-browser:crash', listener);
    return () => ipcRenderer.removeListener('vision-browser:crash', listener);
  },
  onProtocolRequest: (cb: (req: { url: string; protocol: string }) => void) => {
    const listener = (_e: unknown, req: { url: string; protocol: string }) => cb(req);
    ipcRenderer.on('vision-browser:protocol-request', listener);
    return () => ipcRenderer.removeListener('vision-browser:protocol-request', listener);
  },
};

contextBridge.exposeInMainWorld('visionBrowser', bridge);
