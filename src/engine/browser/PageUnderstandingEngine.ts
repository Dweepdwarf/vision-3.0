import { sanitizeUntrustedWebText } from './BrowserActionValidator';
import { DOMInspectionEngine } from './DOMInspectionEngine';
import { AccessibilityTreeReader } from './AccessibilityTreeReader';
import type { AXNode, DOMElementInfo, DOMHeading, DOMLinkInfo, PageSnapshot } from './types';

/**
 * Combines DOM inspection, headings, links, buttons, form fields, accessibility
 * summary, selected text, browser errors, and metadata into one compact PageSnapshot.
 */
export class PageUnderstandingEngine {
  public readonly dom = new DOMInspectionEngine();
  public readonly ax = new AccessibilityTreeReader();

  public buildSnapshot(input: {
    tabId: string;
    url: string;
    title: string;
    description?: string;
    lang?: string;
    isLoading?: boolean;
    iframeBlocked?: boolean;
    source: PageSnapshot['source'];
    textContent?: string;
    selectedText?: string;
    headings?: DOMHeading[];
    links?: DOMLinkInfo[];
    buttons?: DOMElementInfo[];
    formFields?: DOMElementInfo[];
    axNodes?: AXNode[];
    metadata?: Record<string, string>;
    error?: string | null;
    scrollY?: number;
    scrollHeight?: number;
    viewportHeight?: number;
  }): PageSnapshot {
    const normalized = this.dom.normalizeElements({
      headings: input.headings,
      links: input.links,
      buttons: input.buttons,
      formFields: input.formFields,
    });

    const safeMeta: Record<string, string> = {};
    for (const [k, v] of Object.entries(input.metadata ?? {}).slice(0, 12)) {
      safeMeta[k] = sanitizeUntrustedWebText(String(v), 200);
    }

    return {
      tabId: input.tabId,
      url: input.url,
      title: sanitizeUntrustedWebText(input.title || input.url, 180),
      description: sanitizeUntrustedWebText(input.description || '', 300),
      lang: (input.lang || '').slice(0, 16),
      isLoading: Boolean(input.isLoading),
      iframeBlocked: input.iframeBlocked,
      source: input.source,
      textContent: sanitizeUntrustedWebText(input.textContent || '', 7500),
      selectedText: sanitizeUntrustedWebText(input.selectedText || '', 1500),
      headings: normalized.headings,
      links: normalized.links,
      buttons: normalized.buttons,
      formFields: normalized.formFields,
      accessibilitySummary: this.ax.formatCompact(input.axNodes ?? [], 60),
      metadata: safeMeta,
      error: input.error ?? null,
      scrollY: input.scrollY,
      scrollHeight: input.scrollHeight,
      viewportHeight: input.viewportHeight,
      capturedAt: new Date().toISOString(),
    };
  }
}
