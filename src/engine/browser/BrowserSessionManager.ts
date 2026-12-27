import type { BrowserRuntimeMode, BrowserTabSummary, PageSnapshot } from './types';

/**
 * Tracks active browser runtime mode (desktop_electron vs web_preview),
 * live tab inventory, and cached PageSnapshots per tab for multi-tab comparison.
 */
export class BrowserSessionManager {
  private mode: BrowserRuntimeMode;
  private tabs: BrowserTabSummary[] = [];
  private activeTabId: string | null = null;
  private snapshots = new Map<string, PageSnapshot>();

  constructor(mode: BrowserRuntimeMode = 'web_preview') {
    this.mode = mode;
  }

  public setMode(mode: BrowserRuntimeMode): void {
    this.mode = mode;
  }

  public getMode(): BrowserRuntimeMode {
    return this.mode;
  }

  public syncTabs(tabs: BrowserTabSummary[], activeTabId: string | null): void {
    this.tabs = tabs;
    this.activeTabId = activeTabId;
    const aliveIds = new Set(tabs.map((t) => t.id));
    for (const key of this.snapshots.keys()) {
      if (!aliveIds.has(key)) this.snapshots.delete(key);
    }
  }

  public getTabs(): BrowserTabSummary[] {
    return this.tabs;
  }

  public getActiveTab(): BrowserTabSummary | null {
    return this.tabs.find((t) => t.id === this.activeTabId) ?? this.tabs[0] ?? null;
  }

  public getActiveTabId(): string | null {
    return this.getActiveTab()?.id ?? null;
  }

  public setSnapshot(snapshot: PageSnapshot): void {
    this.snapshots.set(snapshot.tabId, snapshot);
  }

  public getSnapshot(tabId?: string | null): PageSnapshot | null {
    const id = tabId ?? this.getActiveTabId();
    return id ? (this.snapshots.get(id) ?? null) : null;
  }

  public getAllSnapshots(): PageSnapshot[] {
    return Array.from(this.snapshots.values());
  }
}
