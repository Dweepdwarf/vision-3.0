import type { BrowserSessionManager } from './BrowserSessionManager';
import type { PageUnderstandingEngine } from './PageUnderstandingEngine';
import type { ScreenshotUnderstandingEngine } from './ScreenshotUnderstandingEngine';
import type { BrowserToolCall, BrowserToolResult, PageSnapshot } from './types';

export interface BrowserActionHost {
  navigate: (tabId: string, url: string) => Promise<{ ok: boolean; error?: string }>;
  goBack: (tabId: string) => Promise<void> | void;
  goForward: (tabId: string) => Promise<void> | void;
  reload: (tabId: string) => Promise<void> | void;
  switchTab: (tabId: string) => Promise<void> | void;
  openTab: (url?: string, activate?: boolean) => Promise<string | void>;
  closeTab: (tabId: string) => Promise<void> | void;
  findInPage: (tabId: string, query: string) => Promise<{ ok: boolean; summary: string }>;
  inspectActiveOrTab: (tabId: string) => Promise<PageSnapshot | null>;
}

/**
 * Executes validated browser tools against the SAME visible browser session
 * the user sees (Electron WebContentsView in desktop mode; honest SSRF-safe
 * navigation/read/search in web preview, never faking desktop-only actions).
 */
export class BrowserActionEngine {
  public async execute(params: {
    call: BrowserToolCall;
    session: BrowserSessionManager;
    understanding: PageUnderstandingEngine;
    screenshots: ScreenshotUnderstandingEngine;
    host: BrowserActionHost;
    modelSupportsVision: boolean;
  }): Promise<BrowserToolResult> {
    const { call, session, screenshots, host, modelSupportsVision } = params;
    const mode = session.getMode();
    const args = call.arguments;
    const tabId = (typeof args.tabId === 'string' && args.tabId) || session.getActiveTabId() || '';
    const isElectron = mode === 'desktop_electron' && typeof window !== 'undefined' && Boolean(window.visionBrowser?.isElectron);

    const desktopRequired = (actionName: string): BrowserToolResult => ({
      toolCallId: call.id,
      name: call.name,
      ok: false,
      runtimeMode: mode,
      error: `${actionName} requires the VISION desktop application (npm run desktop). Web preview cannot automate interactive controls or capture cross-origin sites.`,
      summary: `Unavailable in web preview (${actionName} requires desktop mode).`,
    });

    switch (call.name) {
      case 'browser_get_current_page': {
        const snap = tabId ? await host.inspectActiveOrTab(tabId) : null;
        if (snap) session.setSnapshot(snap);
        const tabs = session.getTabs();
        return {
          toolCallId: call.id,
          name: call.name,
          ok: true,
          runtimeMode: mode,
          untrustedWebContent: Boolean(snap && snap.source !== 'home'),
          summary: snap ? `Inspected "${snap.title}" (${snap.url}).` : 'No webpage loaded in the active tab.',
          data: {
            activeTab: snap
              ? {
                  tabId: snap.tabId,
                  url: snap.url,
                  title: snap.title,
                  description: snap.description,
                  isLoading: snap.isLoading,
                  iframeBlocked: snap.iframeBlocked,
                  headings: snap.headings.slice(0, 12),
                  selectedText: snap.selectedText,
                  error: snap.error,
                }
              : session.getActiveTab(),
            tabs,
          },
        };
      }

      case 'browser_navigate': {
        const url = String(args.url || '');
        if (!tabId) {
          return { toolCallId: call.id, name: call.name, ok: false, runtimeMode: mode, error: 'No active tab.', summary: 'No active tab available.' };
        }
        const res = await host.navigate(tabId, url);
        return {
          toolCallId: call.id,
          name: call.name,
          ok: res.ok,
          runtimeMode: mode,
          error: res.error,
          summary: res.ok ? `Navigated tab ${tabId} to ${url}.` : `Navigation failed: ${res.error}`,
          data: { tabId, url },
        };
      }

      case 'browser_go_back': {
        if (!tabId) return { toolCallId: call.id, name: call.name, ok: false, runtimeMode: mode, error: 'No active tab.', summary: 'No active tab.' };
        await host.goBack(tabId);
        return { toolCallId: call.id, name: call.name, ok: true, runtimeMode: mode, summary: `Went back in tab ${tabId}.` };
      }

      case 'browser_go_forward': {
        if (!tabId) return { toolCallId: call.id, name: call.name, ok: false, runtimeMode: mode, error: 'No active tab.', summary: 'No active tab.' };
        await host.goForward(tabId);
        return { toolCallId: call.id, name: call.name, ok: true, runtimeMode: mode, summary: `Went forward in tab ${tabId}.` };
      }

      case 'browser_reload': {
        if (!tabId) return { toolCallId: call.id, name: call.name, ok: false, runtimeMode: mode, error: 'No active tab.', summary: 'No active tab.' };
        await host.reload(tabId);
        return { toolCallId: call.id, name: call.name, ok: true, runtimeMode: mode, summary: `Reloaded tab ${tabId}.` };
      }

      case 'browser_get_page_content': {
        const snap = tabId ? await host.inspectActiveOrTab(tabId) : null;
        if (!snap) {
          return { toolCallId: call.id, name: call.name, ok: false, runtimeMode: mode, error: 'Unable to read page content.', summary: 'Page content unavailable.' };
        }
        session.setSnapshot(snap);
        return {
          toolCallId: call.id,
          name: call.name,
          ok: true,
          runtimeMode: mode,
          untrustedWebContent: true,
          summary: `Read ${snap.textContent.length} chars from "${snap.title}".`,
          data: {
            url: snap.url,
            title: snap.title,
            description: snap.description,
            selectedText: snap.selectedText,
            headings: snap.headings,
            textContent: snap.textContent.slice(0, 6500),
          },
        };
      }

      case 'browser_get_accessibility_tree': {
        const snap = tabId ? await host.inspectActiveOrTab(tabId) : null;
        if (!snap) {
          return { toolCallId: call.id, name: call.name, ok: false, runtimeMode: mode, error: 'Accessibility tree unavailable.', summary: 'Could not read accessibility tree.' };
        }
        session.setSnapshot(snap);
        return {
          toolCallId: call.id,
          name: call.name,
          ok: true,
          runtimeMode: mode,
          untrustedWebContent: true,
          summary: `Read accessibility outline for "${snap.title}".`,
          data: { url: snap.url, title: snap.title, tree: snap.accessibilitySummary },
        };
      }

      case 'browser_get_visible_elements': {
        const snap = tabId ? await host.inspectActiveOrTab(tabId) : null;
        if (!snap) {
          return { toolCallId: call.id, name: call.name, ok: false, runtimeMode: mode, error: 'Could not inspect elements.', summary: 'No visible elements available.' };
        }
        session.setSnapshot(snap);
        return {
          toolCallId: call.id,
          name: call.name,
          ok: true,
          runtimeMode: mode,
          untrustedWebContent: true,
          summary: `Found ${snap.links.length} links, ${snap.buttons.length} buttons, ${snap.formFields.length} fields.`,
          data: {
            url: snap.url,
            links: snap.links,
            buttons: snap.buttons,
            formFields: snap.formFields,
          },
        };
      }

      case 'browser_click': {
        if (!isElectron || !window.visionBrowser) return desktopRequired('Clicking page elements');
        const res = await window.visionBrowser.clickElement(tabId, {
          ref: typeof args.ref === 'string' ? args.ref : undefined,
          selector: typeof args.selector === 'string' ? args.selector : undefined,
          text: typeof args.text === 'string' ? args.text : undefined,
        });
        return {
          toolCallId: call.id,
          name: call.name,
          ok: res.ok,
          runtimeMode: mode,
          summary: res.message,
          error: res.ok ? undefined : res.message,
          data: res,
        };
      }

      case 'browser_type':
      case 'browser_fill': {
        if (!isElectron || !window.visionBrowser) return desktopRequired('Typing into web forms');
        const res = await window.visionBrowser.fillElement(tabId, {
          ref: typeof args.ref === 'string' ? args.ref : undefined,
          selector: typeof args.selector === 'string' ? args.selector : undefined,
          label: typeof args.label === 'string' ? args.label : undefined,
          text: String(args.text ?? ''),
          submit: Boolean(args.submit),
          mode: call.name === 'browser_type' ? 'type' : 'fill',
        });
        return {
          toolCallId: call.id,
          name: call.name,
          ok: res.ok,
          runtimeMode: mode,
          summary: res.message,
          error: res.ok ? undefined : res.message,
          data: res,
        };
      }

      case 'browser_select': {
        if (!isElectron || !window.visionBrowser) return desktopRequired('Selecting dropdown options');
        const res = await window.visionBrowser.selectOption(tabId, {
          ref: typeof args.ref === 'string' ? args.ref : undefined,
          selector: typeof args.selector === 'string' ? args.selector : undefined,
          option: String(args.option ?? ''),
        });
        return {
          toolCallId: call.id,
          name: call.name,
          ok: res.ok,
          runtimeMode: mode,
          summary: res.message,
          error: res.ok ? undefined : res.message,
        };
      }

      case 'browser_scroll': {
        if (!isElectron || !window.visionBrowser) return desktopRequired('Scrolling embedded pages');
        const dir =
          args.direction === 'up' || args.direction === 'down' || args.direction === 'top' || args.direction === 'bottom'
            ? args.direction
            : 'down';
        const res = await window.visionBrowser.scrollPage(
          tabId,
          dir,
          typeof args.amount === 'number' ? args.amount : 520,
        );
        return {
          toolCallId: call.id,
          name: call.name,
          ok: res.ok,
          runtimeMode: mode,
          summary: res.message,
          error: res.ok ? undefined : res.message,
        };
      }

      case 'browser_find_text': {
        const res = await host.findInPage(tabId, String(args.query ?? ''));
        return {
          toolCallId: call.id,
          name: call.name,
          ok: res.ok,
          runtimeMode: mode,
          summary: res.summary,
        };
      }

      case 'browser_extract_information': {
        const query = String(args.query ?? '');
        if (isElectron && window.visionBrowser) {
          const out = await window.visionBrowser.extractInfo(tabId, query);
          if (!out) {
            return { toolCallId: call.id, name: call.name, ok: false, runtimeMode: mode, error: 'Extraction failed.', summary: 'Could not extract info from active tab.' };
          }
          return {
            toolCallId: call.id,
            name: call.name,
            ok: true,
            runtimeMode: mode,
            untrustedWebContent: true,
            summary: `Extracted ${out.matches.length} matches and ${out.prices.length} prices from "${out.title}".`,
            data: out,
          };
        }
        const snap = tabId ? await host.inspectActiveOrTab(tabId) : null;
        if (!snap) {
          return { toolCallId: call.id, name: call.name, ok: false, runtimeMode: mode, error: 'No readable page text available.', summary: 'No page content to extract from.' };
        }
        const terms = query.toLowerCase().split(/\s+/).filter((t) => t.length >= 2);
        const matches = snap.textContent
          .split('\n')
          .map((l) => l.trim())
          .filter((l) => l && terms.some((t) => l.toLowerCase().includes(t)))
          .slice(0, 15);
        const prices = Array.from(
          new Set(snap.textContent.match(/(?:[$€£₹]|USD|INR|EUR|GBP)\s?\d[\d,]*(?:\.\d{1,2})?/gi) ?? []),
        ).slice(0, 12);
        return {
          toolCallId: call.id,
          name: call.name,
          ok: true,
          runtimeMode: mode,
          untrustedWebContent: true,
          summary: `Extracted ${matches.length} matches and ${prices.length} prices from "${snap.title}".`,
          data: { url: snap.url, title: snap.title, matches, prices },
        };
      }

      case 'browser_take_screenshot': {
        if (!isElectron || !window.visionBrowser) return desktopRequired('Viewport screenshot capture');
        const shot = await window.visionBrowser.captureScreenshot(tabId);
        if (!shot) {
          return { toolCallId: call.id, name: call.name, ok: false, runtimeMode: mode, error: 'Screenshot capture returned empty image.', summary: 'Failed to capture screenshot.' };
        }
        const tab = session.getTabs().find((t) => t.id === tabId);
        screenshots.storeCapture({
          tabId,
          url: tab?.url ?? '',
          dataUrl: shot.dataUrl,
          width: shot.width,
          height: shot.height,
          capturedAt: new Date().toISOString(),
        });
        return {
          toolCallId: call.id,
          name: call.name,
          ok: true,
          runtimeMode: mode,
          screenshotDataUrl: modelSupportsVision ? shot.dataUrl : undefined,
          summary: modelSupportsVision
            ? `Captured visible tab screenshot (${shot.width}x${shot.height}) for visual analysis.`
            : `Captured screenshot (${shot.width}x${shot.height}), but the currently selected model is text-only and cannot visually inspect images.`,
          data: { width: shot.width, height: shot.height, visionSupportedByModel: modelSupportsVision },
        };
      }

      case 'browser_switch_tab': {
        await host.switchTab(tabId);
        return { toolCallId: call.id, name: call.name, ok: true, runtimeMode: mode, summary: `Switched to tab ${tabId}.` };
      }

      case 'browser_open_tab': {
        const url = typeof args.url === 'string' ? args.url : 'about:vision';
        const createdId = await host.openTab(url, args.activate !== false);
        return {
          toolCallId: call.id,
          name: call.name,
          ok: true,
          runtimeMode: mode,
          summary: `Opened new tab${url !== 'about:vision' ? ` at ${url}` : ''}.`,
          data: { tabId: createdId || undefined, url },
        };
      }

      case 'browser_close_tab': {
        await host.closeTab(tabId);
        return { toolCallId: call.id, name: call.name, ok: true, runtimeMode: mode, summary: `Closed tab ${tabId}.` };
      }

      case 'browser_download': {
        if (!isElectron || !window.visionBrowser) return desktopRequired('Managed file downloads');
        const res = await window.visionBrowser.downloadUrl(tabId, String(args.url ?? ''));
        return {
          toolCallId: call.id,
          name: call.name,
          ok: res.ok,
          runtimeMode: mode,
          summary: res.ok ? `Started download: ${args.url}` : `Download failed: ${res.error}`,
          error: res.error,
        };
      }
    }
  }
}
