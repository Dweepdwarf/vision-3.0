import { session, WebContentsView, type BaseWindow } from 'electron';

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
  error: string | null;
}

const BROWSER_PARTITION = 'persist:vision-browser';
const SAFE_HTTP_PROTOCOLS = new Set(['http:', 'https:']);

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return SAFE_HTTP_PROTOCOLS.has(parsed.protocol);
  } catch {
    return false;
  }
}

function formatLoadError(errorCode: number, errorDescription: string, url: string): string {
  if (errorCode === -3) return ''; // ERR_ABORTED (user clicked Stop / navigated away)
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
  private emitState: (state: ElectronBrowserState) => void;
  private emitProtocolRequest: (req: { url: string; protocol: string }) => void;

  constructor(
    win: BaseWindow,
    emitState: (state: ElectronBrowserState) => void,
    emitProtocolRequest: (req: { url: string; protocol: string }) => void,
  ) {
    this.win = win;
    this.emitState = emitState;
    this.emitProtocolRequest = emitProtocolRequest;
    this.configureIsolatedSession();
  }

  private configureIsolatedSession(): void {
    const browserSession = session.fromPartition(BROWSER_PARTITION);

    // Deny sensitive permissions by default unless explicitly requested in a future dialog
    const deniedPermissions = new Set([
      'notifications',
      'geolocation',
      'media',
      'camera',
      'microphone',
      'midi',
      'midiSysex',
      'pointerLock',
      'openExternal',
    ]);

    browserSession.setPermissionRequestHandler((_wc, permission, callback) => {
      callback(!deniedPermissions.has(permission));
    });

    browserSession.setPermissionCheckHandler((_wc, permission) => {
      return !deniedPermissions.has(permission);
    });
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
        error: t.error,
      }));

    return { tabs, activeTabId: this.activeTabId };
  }

  private broadcast(): void {
    this.emitState(this.getState());
  }

  private syncActiveViewBounds(): void {
    for (const [id, tab] of this.tabs) {
      const shouldShow =
        this.visible &&
        id === this.activeTabId &&
        tab.url !== 'about:vision' &&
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
      error: null,
    };

    this.win.contentView.addChildView(view);
    view.setVisible(false);

    const wc = view.webContents;

    // Keep new-tab requests inside VISION instead of launching external Chrome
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

    // Keep normal web navigation inside VISION; intercept unsupported external protocols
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
      this.broadcast();
    });

    wc.on('did-stop-loading', () => {
      tab.isLoading = false;
      this.broadcast();
    });

    wc.on('did-navigate', (_e, url) => {
      tab.url = url;
      tab.error = null;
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
    if (tab && tab.view.webContents.navigationHistory.canGoBack()) {
      tab.view.webContents.navigationHistory.goBack();
    }
  }

  public goForward(tabId: string): void {
    const tab = this.tabs.get(tabId);
    if (tab && tab.view.webContents.navigationHistory.canGoForward()) {
      tab.view.webContents.navigationHistory.goForward();
    }
  }

  public reload(tabId: string): void {
    const tab = this.tabs.get(tabId);
    if (tab && tab.url !== 'about:vision') {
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

  public findInPage(tabId: string, text: string, forward = true): void {
    const tab = this.tabs.get(tabId);
    if (!tab || !text.trim() || tab.url === 'about:vision') return;
    tab.view.webContents.findInPage(text, { forward, findNext: true });
  }

  public stopFindInPage(tabId: string): void {
    const tab = this.tabs.get(tabId);
    if (!tab || tab.url === 'about:vision') return;
    tab.view.webContents.stopFindInPage('clearSelection');
  }

  public async readPageContent(
    tabId: string,
  ): Promise<{ url: string; title: string; textContent: string } | null> {
    const tab = this.tabs.get(tabId);
    if (!tab || tab.url === 'about:vision' || tab.view.webContents.isDestroyed()) return null;

    try {
      // Strictly read-only extraction of rendered page text; zero credentials/cookies/APIs exposed
      const text = await tab.view.webContents.executeJavaScript(
        'String((document.body && document.body.innerText) || "").slice(0, 12000)',
        true,
      );
      return {
        url: tab.url,
        title: tab.title || tab.url,
        textContent: typeof text === 'string' ? text : '',
      };
    } catch {
      return null;
    }
  }

  public disposeAll(): void {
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
