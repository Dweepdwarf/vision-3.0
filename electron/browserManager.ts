import path from 'node:path';
import fs from 'node:fs';
import { app, session, WebContentsView, type BaseWindow } from 'electron';
import {
  captureWebContentsScreenshot,
  clickElementInWebContents,
  extractStructuredInfoFromWebContents,
  fillElementInWebContents,
  inspectWebContentsPage,
  readWebContentsAXTree,
  scrollWebContents,
  selectOptionInWebContents,
  type DOMActionResponse,
  type RawAXNode,
  type RawPageInspection,
} from './browserAutomation';

export interface ElectronTabSnapshot {
  id: string;
  url: string;
  title: string;
  favicon?: string;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  zoomFactor: number;
  crashed: boolean;
  unresponsive: boolean;
  error: string | null;
}

export interface ElectronBrowserState {
  tabs: ElectronTabSnapshot[];
  activeTabId: string | null;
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

export interface BrowserBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ManagedTab {
  id: string;
  view: WebContentsView;
  url: string;
  title: string;
  favicon?: string;
  isLoading: boolean;
  zoomFactor: number;
  crashed: boolean;
  unresponsive: boolean;
  error: string | null;
}

const BROWSER_PARTITION = 'persist:vision-browser';
const SAFE_HTTP_PROTOCOLS = new Set(['http:', 'https:']);
const PROMPTABLE_PERMISSIONS = new Set([
  'media',
  'camera',
  'microphone',
  'geolocation',
  'notifications',
  'clipboard-read',
]);
const DANGEROUS_DOWNLOAD_EXT = new Set([
  '.exe', '.bat', '.cmd', '.msi', '.ps1', '.vbs', '.scr', '.com', '.pif', '.hta', '.sh',
]);

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return SAFE_HTTP_PROTOCOLS.has(parsed.protocol);
  } catch {
    return false;
  }
}

function sanitizeDownloadFilename(name: string): string {
  const base = path.basename(name || 'download').replace(/[^\w.\- ()]/g, '_');
  const trimmed = base.slice(0, 120) || 'download';
  const ext = path.extname(trimmed).toLowerCase();
  if (DANGEROUS_DOWNLOAD_EXT.has(ext)) {
    return `${trimmed}.blocked`;
  }
  return trimmed;
}

function formatLoadError(errorCode: number, errorDescription: string, url: string): string {
  if (errorCode === -3) return ''; // ERR_ABORTED
  if (errorCode === -105) return `Could not resolve hostname for ${url}.`;
  if (errorCode === -106) return 'No internet connection.';
  if (errorCode === -118) return 'The connection timed out.';
  if (errorCode === -200 || errorCode === -201 || errorCode === -202) {
    return `Security certificate error (${errorDescription}).`;
  }
  return errorDescription || `Navigation failed (code ${errorCode}).`;
}

export class VisionBrowserManager {
  private win: BaseWindow;
  private tabs = new Map<string, ManagedTab>();
  private tabOrder: string[] = [];
  private activeTabId: string | null = null;
  private bounds: BrowserBounds = { x: 0, y: 0, width: 0, height: 0 };
  private visible = true;
  private idCounter = 1;
  private downloads = new Map<string, ElectronDownloadSnapshot>();
  private pendingPermissions = new Map<string, (granted: boolean) => void>();

  private emitState: (state: ElectronBrowserState) => void;
  private emitProtocolRequest: (req: { url: string; protocol: string }) => void;
  private emitDownloadUpdate: (item: ElectronDownloadSnapshot) => void;
  private emitPermissionRequest: (req: ElectronPermissionPrompt) => void;
  private emitFindResult: (res: { tabId: string; activeMatchOrdinal: number; matches: number }) => void;
  private emitCrashEvent: (ev: { tabId: string; reason: string }) => void;

  constructor(
    win: BaseWindow,
    callbacks: {
      onState: (state: ElectronBrowserState) => void;
      onProtocolRequest: (req: { url: string; protocol: string }) => void;
      onDownloadUpdate: (item: ElectronDownloadSnapshot) => void;
      onPermissionRequest: (req: ElectronPermissionPrompt) => void;
      onFindResult: (res: { tabId: string; activeMatchOrdinal: number; matches: number }) => void;
      onCrashEvent: (ev: { tabId: string; reason: string }) => void;
    },
  ) {
    this.win = win;
    this.emitState = callbacks.onState;
    this.emitProtocolRequest = callbacks.onProtocolRequest;
    this.emitDownloadUpdate = callbacks.onDownloadUpdate;
    this.emitPermissionRequest = callbacks.onPermissionRequest;
    this.emitFindResult = callbacks.onFindResult;
    this.emitCrashEvent = callbacks.onCrashEvent;
    this.configureIsolatedSession();
  }

  private configureIsolatedSession(): void {
    const browserSession = session.fromPartition(BROWSER_PARTITION);

    browserSession.setPermissionRequestHandler((wc, permission, callback) => {
      if (!PROMPTABLE_PERMISSIONS.has(permission)) {
        callback(false);
        return;
      }
      let origin = 'unknown';
      try {
        origin = new URL(wc.getURL()).origin;
      } catch {
        // leave unknown
      }
      const reqId = `perm-${Date.now()}-${this.idCounter++}`;
      const timer = setTimeout(() => {
        if (this.pendingPermissions.has(reqId)) {
          this.pendingPermissions.delete(reqId);
          callback(false);
        }
      }, 30_000);
      this.pendingPermissions.set(reqId, (granted: boolean) => {
        clearTimeout(timer);
        callback(granted);
      });
      this.emitPermissionRequest({ id: reqId, origin, permission });
    });

    browserSession.setPermissionCheckHandler((_wc, permission) => {
      // Strictly deny sensitive permissions until user approves
      return !PROMPTABLE_PERMISSIONS.has(permission) && permission !== 'openExternal' && permission !== 'pointerLock';
    });

    browserSession.on('will-download', (_event, item) => {
      const downloadsDir = path.resolve(app.getPath('downloads'));
      const safeName = sanitizeDownloadFilename(item.getFilename());
      const resolvedTarget = path.resolve(downloadsDir, safeName);
      if (!resolvedTarget.startsWith(downloadsDir + path.sep)) {
        item.cancel();
        return;
      }
      // Avoid overwriting existing file silently
      let finalPath = resolvedTarget;
      if (fs.existsSync(finalPath)) {
        const ext = path.extname(safeName);
        const stem = path.basename(safeName, ext);
        finalPath = path.resolve(downloadsDir, `${stem}-${Date.now()}${ext}`);
      }
      item.setSavePath(finalPath);

      const id = `dl-${Date.now()}-${this.idCounter++}`;
      const snapshot: ElectronDownloadSnapshot = {
        id,
        filename: path.basename(finalPath),
        url: item.getURL(),
        savePath: finalPath,
        receivedBytes: item.getReceivedBytes(),
        totalBytes: item.getTotalBytes(),
        state: 'progressing',
      };
      this.downloads.set(id, snapshot);
      this.emitDownloadUpdate({ ...snapshot });

      item.on('updated', (_e, state) => {
        snapshot.receivedBytes = item.getReceivedBytes();
        snapshot.totalBytes = item.getTotalBytes();
        snapshot.state = state === 'interrupted' ? 'interrupted' : 'progressing';
        this.emitDownloadUpdate({ ...snapshot });
      });

      item.once('done', (_e, state) => {
        snapshot.receivedBytes = item.getReceivedBytes();
        snapshot.totalBytes = item.getTotalBytes();
        snapshot.state =
          state === 'completed' ? 'completed' : state === 'cancelled' ? 'cancelled' : 'interrupted';
        this.emitDownloadUpdate({ ...snapshot });
      });
    });
  }

  public respondToPermission(reqId: string, granted: boolean): void {
    const resolver = this.pendingPermissions.get(reqId);
    if (resolver) {
      this.pendingPermissions.delete(reqId);
      resolver(granted);
    }
  }

  public getDownloads(): ElectronDownloadSnapshot[] {
    return Array.from(this.downloads.values());
  }

  public getState(): ElectronBrowserState {
    const tabs: ElectronTabSnapshot[] = this.tabOrder
      .map((id) => this.tabs.get(id))
      .filter((t): t is ManagedTab => Boolean(t))
      .map((t) => ({
        id: t.id,
        url: t.url,
        title: t.title || 'New Tab',
        favicon: t.favicon,
        isLoading: t.isLoading,
        canGoBack: !t.view.webContents.isDestroyed() && t.view.webContents.navigationHistory.canGoBack(),
        canGoForward:
          !t.view.webContents.isDestroyed() && t.view.webContents.navigationHistory.canGoForward(),
        zoomFactor: t.zoomFactor,
        crashed: t.crashed,
        unresponsive: t.unresponsive,
        error: t.error,
      }));

    return { tabs, activeTabId: this.activeTabId };
  }

  private broadcast(): void {
    this.emitState(this.getState());
  }

  public syncActiveViewBounds(): void {
    for (const [id, tab] of this.tabs) {
      const shouldShow =
        this.visible &&
        id === this.activeTabId &&
        tab.url !== 'about:vision' &&
        !tab.crashed &&
        this.bounds.width > 10 &&
        this.bounds.height > 10;

      if (shouldShow) {
        tab.view.setBounds({
          x: Math.round(this.bounds.x),
          y: Math.round(this.bounds.y),
          width: Math.round(this.bounds.width),
          height: Math.round(this.bounds.height),
        });
        tab.view.setVisible(true);
      } else {
        tab.view.setVisible(false);
      }
    }
  }

  public setBounds(bounds: BrowserBounds): void {
    this.bounds = bounds;
    this.syncActiveViewBounds();
  }

  public setVisible(visible: boolean): void {
    this.visible = visible;
    this.syncActiveViewBounds();
  }

  public createTab(initialUrl = 'about:vision', activate = true): ElectronBrowserState {
    const id = `ev-tab-${Date.now()}-${this.idCounter++}`;
    const view = new WebContentsView({
      webPreferences: {
        partition: BROWSER_PARTITION,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false,
        spellcheck: true,
      },
    });

    const tab: ManagedTab = {
      id,
      view,
      url: 'about:vision',
      title: 'New Tab',
      isLoading: false,
      zoomFactor: 1,
      crashed: false,
      unresponsive: false,
      error: null,
    };

    this.win.contentView.addChildView(view);
    view.setVisible(false);

    const wc = view.webContents;

    // Keep new-window / target=_blank requests inside VISION tabs (no external Chrome!)
    wc.setWindowOpenHandler(({ url }) => {
      if (isSafeHttpUrl(url)) {
        this.createTab(url, true);
      } else if (url && !url.startsWith('javascript:') && !url.startsWith('data:')) {
        try {
          const parsed = new URL(url);
          this.emitProtocolRequest({ url, protocol: parsed.protocol });
        } catch {
          // ignore malformed urls
        }
      }
      return { action: 'deny' };
    });

    wc.on('will-navigate', (event, targetUrl) => {
      if (targetUrl === 'about:blank' || isSafeHttpUrl(targetUrl)) {
        return;
      }
      event.preventDefault();
      try {
        const parsed = new URL(targetUrl);
        if (parsed.protocol !== 'javascript:' && parsed.protocol !== 'file:') {
          this.emitProtocolRequest({ url: targetUrl, protocol: parsed.protocol });
        }
      } catch {
        // ignore invalid url
      }
    });

    wc.on('did-start-loading', () => {
      tab.isLoading = true;
      tab.error = null;
      tab.crashed = false;
      this.broadcast();
    });

    wc.on('did-stop-loading', () => {
      tab.isLoading = false;
      this.broadcast();
    });

    wc.on('did-navigate', (_e, url) => {
      tab.url = url;
      tab.error = null;
      tab.crashed = false;
      this.syncActiveViewBounds();
      this.broadcast();
    });

    wc.on('did-navigate-in-page', (_e, url, isMainFrame) => {
      if (isMainFrame) {
        tab.url = url;
        this.broadcast();
      }
    });

    wc.on('page-title-updated', (_e, title) => {
      tab.title = title;
      this.broadcast();
    });

    wc.on('page-favicon-updated', (_e, favicons) => {
      if (favicons.length > 0 && isSafeHttpUrl(favicons[0])) {
        tab.favicon = favicons[0];
        this.broadcast();
      }
    });

    wc.on('did-fail-load', (_e, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame) return;
      const msg = formatLoadError(errorCode, errorDescription, validatedURL);
      if (msg) {
        tab.error = msg;
        tab.isLoading = false;
        this.broadcast();
      }
    });

    wc.on('render-process-gone', (_e, details) => {
      tab.crashed = true;
      tab.isLoading = false;
      tab.error = `Tab renderer stopped (${details.reason}). Click Retry to reload.`;
      this.syncActiveViewBounds();
      this.emitCrashEvent({ tabId: tab.id, reason: details.reason });
      this.broadcast();
    });

    wc.on('unresponsive', () => {
      tab.unresponsive = true;
      this.broadcast();
    });

    wc.on('responsive', () => {
      tab.unresponsive = false;
      this.broadcast();
    });

    wc.on('found-in-page', (_e, result) => {
      this.emitFindResult({
        tabId: tab.id,
        activeMatchOrdinal: result.activeMatchOrdinal,
        matches: result.matches,
      });
    });

    this.tabs.set(id, tab);
    this.tabOrder.push(id);

    if (activate || !this.activeTabId) {
      this.activeTabId = id;
    }

    if (initialUrl && initialUrl !== 'about:vision' && isSafeHttpUrl(initialUrl)) {
      tab.url = initialUrl;
      tab.isLoading = true;
      wc.loadURL(initialUrl).catch((err: unknown) => {
        tab.isLoading = false;
        tab.error = err instanceof Error ? err.message : 'Unable to load URL.';
        this.broadcast();
      });
    }

    this.syncActiveViewBounds();
    const state = this.getState();
    this.broadcast();
    return state;
  }

  public switchTab(tabId: string): ElectronBrowserState {
    if (this.tabs.has(tabId)) {
      this.activeTabId = tabId;
      this.syncActiveViewBounds();
      this.broadcast();
    }
    return this.getState();
  }

  public closeTab(tabId: string): ElectronBrowserState {
    const tab = this.tabs.get(tabId);
    if (!tab) return this.getState();

    const idx = this.tabOrder.indexOf(tabId);
    this.tabOrder = this.tabOrder.filter((id) => id !== tabId);
    this.tabs.delete(tabId);

    try {
      this.win.contentView.removeChildView(tab.view);
      if (!tab.view.webContents.isDestroyed()) {
        tab.view.webContents.close();
      }
    } catch {
      // already torn down
    }

    if (this.activeTabId === tabId) {
      this.activeTabId =
        this.tabOrder.length > 0
          ? this.tabOrder[Math.max(0, Math.min(idx, this.tabOrder.length - 1))]
          : null;
    }

    if (this.tabOrder.length === 0) {
      return this.createTab('about:vision', true);
    }

    this.syncActiveViewBounds();
    this.broadcast();
    return this.getState();
  }

  public async navigate(tabId: string, url: string): Promise<{ ok: boolean; error?: string }> {
    const tab = this.tabs.get(tabId);
    if (!tab) return { ok: false, error: 'Tab not found.' };

    if (url === 'about:vision') {
      tab.url = 'about:vision';
      tab.title = 'New Tab';
      tab.favicon = undefined;
      tab.isLoading = false;
      tab.crashed = false;
      tab.error = null;
      this.syncActiveViewBounds();
      this.broadcast();
      return { ok: true };
    }

    if (!isSafeHttpUrl(url)) {
      return { ok: false, error: 'Only http:// and https:// addresses are allowed in the browser.' };
    }

    tab.url = url;
    tab.isLoading = true;
    tab.crashed = false;
    tab.error = null;
    this.syncActiveViewBounds();
    this.broadcast();

    try {
      await tab.view.webContents.loadURL(url);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Navigation failed.';
      tab.error = msg;
      tab.isLoading = false;
      this.broadcast();
      return { ok: false, error: msg };
    }
  }

  public goBack(tabId: string): void {
    const tab = this.tabs.get(tabId);
    if (tab && !tab.view.webContents.isDestroyed() && tab.view.webContents.navigationHistory.canGoBack()) {
      tab.view.webContents.navigationHistory.goBack();
    }
  }

  public goForward(tabId: string): void {
    const tab = this.tabs.get(tabId);
    if (tab && !tab.view.webContents.isDestroyed() && tab.view.webContents.navigationHistory.canGoForward()) {
      tab.view.webContents.navigationHistory.goForward();
    }
  }

  public reload(tabId: string): void {
    const tab = this.tabs.get(tabId);
    if (!tab || tab.url === 'about:vision') return;
    if (tab.crashed) {
      tab.crashed = false;
      tab.error = null;
      void tab.view.webContents.loadURL(tab.url);
      this.syncActiveViewBounds();
      this.broadcast();
      return;
    }
    if (!tab.view.webContents.isDestroyed()) {
      tab.view.webContents.reload();
    }
  }

  public stop(tabId: string): void {
    const tab = this.tabs.get(tabId);
    if (tab && !tab.view.webContents.isDestroyed()) {
      tab.view.webContents.stop();
      tab.isLoading = false;
      this.broadcast();
    }
  }

  public setZoom(tabId: string, factor: number): number {
    const tab = this.tabs.get(tabId);
    if (!tab || tab.view.webContents.isDestroyed()) return 1;
    const clamped = Math.max(0.5, Math.min(2.5, Math.round(factor * 20) / 20));
    tab.zoomFactor = clamped;
    tab.view.webContents.setZoomFactor(clamped);
    this.broadcast();
    return clamped;
  }

  public findInPage(tabId: string, text: string, forward = true): void {
    const tab = this.tabs.get(tabId);
    if (!tab || !text.trim() || tab.url === 'about:vision' || tab.view.webContents.isDestroyed()) return;
    tab.view.webContents.findInPage(text, { forward, findNext: true });
  }

  public stopFindInPage(tabId: string): void {
    const tab = this.tabs.get(tabId);
    if (!tab || tab.url === 'about:vision' || tab.view.webContents.isDestroyed()) return;
    tab.view.webContents.stopFindInPage('clearSelection');
  }

  public downloadUrl(tabId: string, url: string): { ok: boolean; error?: string } {
    const tab = this.tabs.get(tabId);
    if (!tab || tab.view.webContents.isDestroyed()) return { ok: false, error: 'Tab unavailable.' };
    if (!isSafeHttpUrl(url)) return { ok: false, error: 'Only http:// and https:// downloads are allowed.' };
    try {
      tab.view.webContents.downloadURL(url);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Download failed to start.' };
    }
  }

  // --- Real AI automation on the SAME visible WebContentsView tab ---
  public async readPageContent(
    tabId: string,
  ): Promise<{ url: string; title: string; textContent: string } | null> {
    const inspected = await this.inspectPage(tabId);
    if (!inspected) return null;
    return {
      url: inspected.url,
      title: inspected.title,
      textContent: inspected.textContent,
    };
  }

  public async inspectPage(tabId: string): Promise<RawPageInspection | null> {
    const tab = this.tabs.get(tabId);
    if (!tab || tab.url === 'about:vision' || tab.crashed || tab.view.webContents.isDestroyed()) return null;
    return inspectWebContentsPage(tab.view.webContents);
  }

  public async getAccessibilityTree(tabId: string): Promise<RawAXNode[]> {
    const tab = this.tabs.get(tabId);
    if (!tab || tab.url === 'about:vision' || tab.crashed || tab.view.webContents.isDestroyed()) return [];
    return readWebContentsAXTree(tab.view.webContents);
  }

  public async clickElement(
    tabId: string,
    target: { ref?: string; selector?: string; text?: string },
  ): Promise<DOMActionResponse> {
    const tab = this.tabs.get(tabId);
    if (!tab || tab.url === 'about:vision' || tab.crashed || tab.view.webContents.isDestroyed()) {
      return { ok: false, message: 'No active loaded webpage in this tab.' };
    }
    return clickElementInWebContents(tab.view.webContents, target);
  }

  public async fillElement(
    tabId: string,
    target: { ref?: string; selector?: string; label?: string; text: string; submit?: boolean; mode: 'type' | 'fill' },
  ): Promise<DOMActionResponse> {
    const tab = this.tabs.get(tabId);
    if (!tab || tab.url === 'about:vision' || tab.crashed || tab.view.webContents.isDestroyed()) {
      return { ok: false, message: 'No active loaded webpage in this tab.' };
    }
    return fillElementInWebContents(tab.view.webContents, target);
  }

  public async selectOption(
    tabId: string,
    target: { ref?: string; selector?: string; option: string },
  ): Promise<DOMActionResponse> {
    const tab = this.tabs.get(tabId);
    if (!tab || tab.url === 'about:vision' || tab.crashed || tab.view.webContents.isDestroyed()) {
      return { ok: false, message: 'No active loaded webpage in this tab.' };
    }
    return selectOptionInWebContents(tab.view.webContents, target);
  }

  public async scrollPage(
    tabId: string,
    direction: 'up' | 'down' | 'top' | 'bottom',
    amount = 520,
  ): Promise<DOMActionResponse> {
    const tab = this.tabs.get(tabId);
    if (!tab || tab.url === 'about:vision' || tab.crashed || tab.view.webContents.isDestroyed()) {
      return { ok: false, message: 'No active loaded webpage in this tab.' };
    }
    return scrollWebContents(tab.view.webContents, direction, amount);
  }

  public async extractInfo(
    tabId: string,
    query: string,
  ): Promise<{ url: string; title: string; matches: string[]; prices: string[] } | null> {
    const tab = this.tabs.get(tabId);
    if (!tab || tab.url === 'about:vision' || tab.crashed || tab.view.webContents.isDestroyed()) return null;
    return extractStructuredInfoFromWebContents(tab.view.webContents, query);
  }

  public async captureScreenshot(
    tabId: string,
  ): Promise<{ dataUrl: string; width: number; height: number } | null> {
    const tab = this.tabs.get(tabId);
    if (!tab || tab.url === 'about:vision' || tab.crashed || tab.view.webContents.isDestroyed()) return null;
    return captureWebContentsScreenshot(tab.view.webContents);
  }

  public disposeAll(): void {
    for (const resolver of this.pendingPermissions.values()) {
      resolver(false);
    }
    this.pendingPermissions.clear();
    for (const tab of this.tabs.values()) {
      try {
        this.win.contentView.removeChildView(tab.view);
        if (!tab.view.webContents.isDestroyed()) {
          tab.view.webContents.close();
        }
      } catch {
        // ignore cleanup error
      }
    }
    this.tabs.clear();
    this.tabOrder = [];
    this.activeTabId = null;
  }
}
