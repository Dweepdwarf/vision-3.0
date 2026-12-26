import { contextBridge, ipcRenderer } from 'electron';
import type {
  ElectronBrowserBounds,
  ElectronBrowserState,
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
  findInPage: (tabId: string, text: string, forward = true) =>
    ipcRenderer.invoke('vision-browser:find-in-page', tabId, text, forward),
  stopFindInPage: (tabId: string) => ipcRenderer.invoke('vision-browser:stop-find-in-page', tabId),
  setBounds: (bounds: ElectronBrowserBounds) =>
    ipcRenderer.invoke('vision-browser:set-bounds', bounds),
  setVisible: (visible: boolean) => ipcRenderer.invoke('vision-browser:set-visible', visible),
  readPageContent: (tabId: string) =>
    ipcRenderer.invoke('vision-browser:read-page-content', tabId),
  openExternalConfirmed: (url: string) =>
    ipcRenderer.invoke('vision-browser:open-external-confirmed', url),
  onStateChange: (cb: (state: ElectronBrowserState) => void) => {
    const listener = (_e: unknown, state: ElectronBrowserState) => cb(state);
    ipcRenderer.on('vision-browser:state', listener);
    return () => ipcRenderer.removeListener('vision-browser:state', listener);
  },
  onProtocolRequest: (cb: (req: { url: string; protocol: string }) => void) => {
    const listener = (_e: unknown, req: { url: string; protocol: string }) => cb(req);
    ipcRenderer.on('vision-browser:protocol-request', listener);
    return () => ipcRenderer.removeListener('vision-browser:protocol-request', listener);
  },
};

contextBridge.exposeInMainWorld('visionBrowser', bridge);
