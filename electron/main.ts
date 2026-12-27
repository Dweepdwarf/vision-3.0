import path from 'node:path';
import { app, BrowserWindow, ipcMain, powerMonitor, shell } from 'electron';
import { VisionBrowserManager, type BrowserBounds } from './browserManager';

const APP_ORIGIN = process.env.VISION_APP_URL || 'http://127.0.0.1:3000';
const ALLOWED_SHELL_ORIGINS = new Set<string>();
try {
  const parsed = new URL(APP_ORIGIN);
  ALLOWED_SHELL_ORIGINS.add(parsed.origin);
  if (parsed.hostname === '127.0.0.1') {
    ALLOWED_SHELL_ORIGINS.add(`${parsed.protocol}//localhost:${parsed.port || (parsed.protocol === 'https:' ? '443' : '80')}`);
  } else if (parsed.hostname === 'localhost') {
    ALLOWED_SHELL_ORIGINS.add(`${parsed.protocol}//127.0.0.1:${parsed.port || (parsed.protocol === 'https:' ? '443' : '80')}`);
  }
} catch {
  ALLOWED_SHELL_ORIGINS.add('http://127.0.0.1:3000');
  ALLOWED_SHELL_ORIGINS.add('http://localhost:3000');
}

const ALLOWED_EXTERNAL_PROTOCOLS = new Set(['mailto:', 'tel:']);

let mainWindow: BrowserWindow | null = null;
let browserManager: VisionBrowserManager | null = null;

function isValidString(v: unknown, maxLen = 4096): v is string {
  return typeof v === 'string' && v.length > 0 && v.length <= maxLen;
}

function isValidBounds(v: unknown): v is BrowserBounds {
  if (!v || typeof v !== 'object') return false;
  const b = v as Record<string, unknown>;
  return (
    typeof b.x === 'number' &&
    typeof b.y === 'number' &&
    typeof b.width === 'number' &&
    typeof b.height === 'number' &&
    Number.isFinite(b.x) &&
    Number.isFinite(b.y) &&
    Number.isFinite(b.width) &&
    Number.isFinite(b.height) &&
    b.width >= 0 &&
    b.height >= 0
  );
}

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 620,
    backgroundColor: '#020409',
    autoHideMenuBar: true,
    title: 'VISION',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  mainWindow = win;

  browserManager = new VisionBrowserManager(win, {
    onState: (state) => {
      if (!win.isDestroyed()) win.webContents.send('vision-browser:state', state);
    },
    onProtocolRequest: (req) => {
      if (!win.isDestroyed()) win.webContents.send('vision-browser:protocol-request', req);
    },
    onDownloadUpdate: (item) => {
      if (!win.isDestroyed()) win.webContents.send('vision-browser:download-update', item);
    },
    onPermissionRequest: (req) => {
      if (!win.isDestroyed()) win.webContents.send('vision-browser:permission-request', req);
    },
    onFindResult: (res) => {
      if (!win.isDestroyed()) win.webContents.send('vision-browser:find-result', res);
    },
    onCrashEvent: (ev) => {
      if (!win.isDestroyed()) win.webContents.send('vision-browser:crash', ev);
    },
  });

  browserManager.createTab('about:vision', true);

  // Sync native WebContentsView across resize, minimize, restore, and focus events
  win.on('resize', () => browserManager?.syncActiveViewBounds());
  win.on('restore', () => {
    browserManager?.setVisible(true);
    browserManager?.syncActiveViewBounds();
  });
  win.on('minimize', () => browserManager?.setVisible(false));
  win.on('focus', () => browserManager?.syncActiveViewBounds());

  // Block VISION shell renderer itself from navigating off-origin
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, targetUrl) => {
    try {
      const nextUrl = new URL(targetUrl);
      if (!ALLOWED_SHELL_ORIGINS.has(nextUrl.origin)) {
        event.preventDefault();
      }
    } catch {
      event.preventDefault();
    }
  });

  win.loadURL(APP_ORIGIN).catch(() => {
    // dev server may still be booting
  });

  win.on('closed', () => {
    browserManager?.disposeAll();
    browserManager = null;
    mainWindow = null;
  });
}

function registerIpcHandlers(): void {
  const emptyState = () => ({ tabs: [], activeTabId: null });

  ipcMain.handle('vision-browser:get-state', () => browserManager?.getState() ?? emptyState());

  ipcMain.handle('vision-browser:create-tab', (_e, url?: unknown, activate?: unknown) => {
    const safeUrl = typeof url === 'string' && url.length <= 4096 ? url : 'about:vision';
    const shouldActivate = typeof activate === 'boolean' ? activate : true;
    return browserManager?.createTab(safeUrl, shouldActivate) ?? emptyState();
  });

  ipcMain.handle('vision-browser:switch-tab', (_e, tabId: unknown) => {
    if (!isValidString(tabId, 128)) return browserManager?.getState() ?? emptyState();
    return browserManager?.switchTab(tabId) ?? emptyState();
  });

  ipcMain.handle('vision-browser:close-tab', (_e, tabId: unknown) => {
    if (!isValidString(tabId, 128)) return browserManager?.getState() ?? emptyState();
    return browserManager?.closeTab(tabId) ?? emptyState();
  });

  ipcMain.handle('vision-browser:navigate', async (_e, tabId: unknown, url: unknown) => {
    if (!isValidString(tabId, 128) || !isValidString(url, 4096)) {
      return { ok: false, error: 'Invalid tab or URL.' };
    }
    return (await browserManager?.navigate(tabId, url)) ?? { ok: false, error: 'Browser unavailable.' };
  });

  ipcMain.handle('vision-browser:go-back', (_e, tabId: unknown) => {
    if (isValidString(tabId, 128)) browserManager?.goBack(tabId);
  });

  ipcMain.handle('vision-browser:go-forward', (_e, tabId: unknown) => {
    if (isValidString(tabId, 128)) browserManager?.goForward(tabId);
  });

  ipcMain.handle('vision-browser:reload', (_e, tabId: unknown) => {
    if (isValidString(tabId, 128)) browserManager?.reload(tabId);
  });

  ipcMain.handle('vision-browser:stop', (_e, tabId: unknown) => {
    if (isValidString(tabId, 128)) browserManager?.stop(tabId);
  });

  ipcMain.handle('vision-browser:set-zoom', (_e, tabId: unknown, factor: unknown) => {
    if (!isValidString(tabId, 128) || typeof factor !== 'number' || !Number.isFinite(factor)) return 1;
    return browserManager?.setZoom(tabId, factor) ?? 1;
  });

  ipcMain.handle('vision-browser:find-in-page', (_e, tabId: unknown, text: unknown, forward?: unknown) => {
    if (isValidString(tabId, 128) && isValidString(text, 256)) {
      browserManager?.findInPage(tabId, text, typeof forward === 'boolean' ? forward : true);
    }
  });

  ipcMain.handle('vision-browser:stop-find-in-page', (_e, tabId: unknown) => {
    if (isValidString(tabId, 128)) browserManager?.stopFindInPage(tabId);
  });

  ipcMain.handle('vision-browser:set-bounds', (_e, bounds: unknown) => {
    if (isValidBounds(bounds)) browserManager?.setBounds(bounds);
  });

  ipcMain.handle('vision-browser:set-visible', (_e, visible: unknown) => {
    if (typeof visible === 'boolean') browserManager?.setVisible(visible);
  });

  ipcMain.handle('vision-browser:read-page-content', async (_e, tabId: unknown) => {
    if (!isValidString(tabId, 128)) return null;
    return (await browserManager?.readPageContent(tabId)) ?? null;
  });

  ipcMain.handle('vision-browser:inspect-page', async (_e, tabId: unknown) => {
    if (!isValidString(tabId, 128)) return null;
    return (await browserManager?.inspectPage(tabId)) ?? null;
  });

  ipcMain.handle('vision-browser:get-ax-tree', async (_e, tabId: unknown) => {
    if (!isValidString(tabId, 128)) return [];
    return (await browserManager?.getAccessibilityTree(tabId)) ?? [];
  });

  ipcMain.handle('vision-browser:click-element', async (_e, tabId: unknown, target: unknown) => {
    if (!isValidString(tabId, 128) || !target || typeof target !== 'object') {
      return { ok: false, message: 'Invalid click request.' };
    }
    const t = target as Record<string, unknown>;
    return (
      (await browserManager?.clickElement(tabId, {
        ref: typeof t.ref === 'string' ? t.ref.slice(0, 64) : undefined,
        selector: typeof t.selector === 'string' ? t.selector.slice(0, 300) : undefined,
        text: typeof t.text === 'string' ? t.text.slice(0, 200) : undefined,
      })) ?? { ok: false, message: 'Browser unavailable.' }
    );
  });

  ipcMain.handle('vision-browser:fill-element', async (_e, tabId: unknown, target: unknown) => {
    if (!isValidString(tabId, 128) || !target || typeof target !== 'object') {
      return { ok: false, message: 'Invalid input request.' };
    }
    const t = target as Record<string, unknown>;
    if (typeof t.text !== 'string' || t.text.length > 4000) {
      return { ok: false, message: 'Invalid text payload.' };
    }
    return (
      (await browserManager?.fillElement(tabId, {
        ref: typeof t.ref === 'string' ? t.ref.slice(0, 64) : undefined,
        selector: typeof t.selector === 'string' ? t.selector.slice(0, 300) : undefined,
        label: typeof t.label === 'string' ? t.label.slice(0, 200) : undefined,
        text: t.text,
        submit: Boolean(t.submit),
        mode: t.mode === 'type' ? 'type' : 'fill',
      })) ?? { ok: false, message: 'Browser unavailable.' }
    );
  });

  ipcMain.handle('vision-browser:select-option', async (_e, tabId: unknown, target: unknown) => {
    if (!isValidString(tabId, 128) || !target || typeof target !== 'object') {
      return { ok: false, message: 'Invalid select request.' };
    }
    const t = target as Record<string, unknown>;
    if (!isValidString(t.option, 300)) {
      return { ok: false, message: 'Option is required.' };
    }
    return (
      (await browserManager?.selectOption(tabId, {
        ref: typeof t.ref === 'string' ? t.ref.slice(0, 64) : undefined,
        selector: typeof t.selector === 'string' ? t.selector.slice(0, 300) : undefined,
        option: t.option,
      })) ?? { ok: false, message: 'Browser unavailable.' }
    );
  });

  ipcMain.handle('vision-browser:scroll-page', async (_e, tabId: unknown, direction: unknown, amount?: unknown) => {
    if (!isValidString(tabId, 128)) return { ok: false, message: 'Invalid tab ID.' };
    const safeDir =
      direction === 'up' || direction === 'down' || direction === 'top' || direction === 'bottom'
        ? direction
        : 'down';
    const safeAmt = typeof amount === 'number' && Number.isFinite(amount) ? amount : 520;
    return (await browserManager?.scrollPage(tabId, safeDir, safeAmt)) ?? { ok: false, message: 'Browser unavailable.' };
  });

  ipcMain.handle('vision-browser:extract-info', async (_e, tabId: unknown, query: unknown) => {
    if (!isValidString(tabId, 128) || !isValidString(query, 300)) return null;
    return (await browserManager?.extractInfo(tabId, query)) ?? null;
  });

  ipcMain.handle('vision-browser:capture-screenshot', async (_e, tabId: unknown) => {
    if (!isValidString(tabId, 128)) return null;
    return (await browserManager?.captureScreenshot(tabId)) ?? null;
  });

  ipcMain.handle('vision-browser:download-url', (_e, tabId: unknown, url: unknown) => {
    if (!isValidString(tabId, 128) || !isValidString(url, 4096)) {
      return { ok: false, error: 'Invalid download request.' };
    }
    return browserManager?.downloadUrl(tabId, url) ?? { ok: false, error: 'Browser unavailable.' };
  });

  ipcMain.handle('vision-browser:get-downloads', () => browserManager?.getDownloads() ?? []);

  ipcMain.handle('vision-browser:respond-permission', (_e, reqId: unknown, granted: unknown) => {
    if (isValidString(reqId, 128) && typeof granted === 'boolean') {
      browserManager?.respondToPermission(reqId, granted);
    }
  });

  ipcMain.handle('vision-browser:open-external-confirmed', async (_e, rawUrl: unknown) => {
    if (!isValidString(rawUrl, 2048)) return false;
    try {
      const parsed = new URL(rawUrl);
      if (!ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol)) return false;
      await shell.openExternal(parsed.toString());
      return true;
    } catch {
      return false;
    }
  });
}

app.whenReady().then(() => {
  registerIpcHandlers();
  createWindow();

  powerMonitor.on('suspend', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('vision-browser:power', { event: 'suspend' });
    }
  });
  powerMonitor.on('resume', () => {
    browserManager?.syncActiveViewBounds();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('vision-browser:power', { event: 'resume' });
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && mainWindow === null) {
      createWindow();
    }
  });
});

app.on('before-quit', () => {
  browserManager?.disposeAll();
  browserManager = null;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
