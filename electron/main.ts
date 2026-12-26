import path from 'node:path';
import { app, BrowserWindow, ipcMain, shell } from 'electron';
import { VisionBrowserManager, type BrowserBounds } from './browserManager';

const APP_ORIGIN = process.env.VISION_APP_URL || 'http://127.0.0.1:3000';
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

  browserManager = new VisionBrowserManager(
    win,
    (state) => {
      if (!win.isDestroyed()) {
        win.webContents.send('vision-browser:state', state);
      }
    },
    (req) => {
      if (!win.isDestroyed()) {
        win.webContents.send('vision-browser:protocol-request', req);
      }
    },
  );

  // Create initial blank VISION browser home tab
  browserManager.createTab('about:vision', true);

  // Block VISION shell renderer itself from navigating off-origin
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, targetUrl) => {
    try {
      const appUrl = new URL(APP_ORIGIN);
      const nextUrl = new URL(targetUrl);
      if (nextUrl.origin !== appUrl.origin) {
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
  ipcMain.handle('vision-browser:get-state', () => browserManager?.getState() ?? { tabs: [], activeTabId: null });

  ipcMain.handle('vision-browser:create-tab', (_e, url?: unknown, activate?: unknown) => {
    const safeUrl = typeof url === 'string' && url.length <= 4096 ? url : 'about:vision';
    const shouldActivate = typeof activate === 'boolean' ? activate : true;
    return browserManager?.createTab(safeUrl, shouldActivate) ?? { tabs: [], activeTabId: null };
  });

  ipcMain.handle('vision-browser:switch-tab', (_e, tabId: unknown) => {
    if (!isValidString(tabId, 128)) return browserManager?.getState() ?? { tabs: [], activeTabId: null };
    return browserManager?.switchTab(tabId) ?? { tabs: [], activeTabId: null };
  });

  ipcMain.handle('vision-browser:close-tab', (_e, tabId: unknown) => {
    if (!isValidString(tabId, 128)) return browserManager?.getState() ?? { tabs: [], activeTabId: null };
    return browserManager?.closeTab(tabId) ?? { tabs: [], activeTabId: null };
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

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && mainWindow === null) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
