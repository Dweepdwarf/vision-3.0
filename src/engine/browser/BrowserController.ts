import { BrowserActionEngine, type BrowserActionHost } from './BrowserActionEngine';
import { BrowserActionValidator } from './BrowserActionValidator';
import { BrowserContextBridge } from './BrowserContextBridge';
import { BrowserMemory } from './BrowserMemory';
import { BROWSER_TOOL_DEFINITIONS } from './BrowserNavigationTools';
import { BrowserPermissionManager } from './BrowserPermissionManager';
import { BrowserSessionManager } from './BrowserSessionManager';
import { BrowserTaskPlanner } from './BrowserTaskPlanner';
import { PageUnderstandingEngine } from './PageUnderstandingEngine';
import { ScreenshotUnderstandingEngine } from './ScreenshotUnderstandingEngine';
import type {
  BrowserRuntimeMode,
  BrowserToolCall,
  BrowserToolResult,
  OpenAIToolDefinition,
  PendingConfirmation,
} from './types';

/**
 * Unified AI-Browser controller coordinating session state, DOM/AX understanding,
 * screenshots, validation, permission confirmation gates, task planning, and memory.
 */
export class BrowserController {
  public readonly session: BrowserSessionManager;
  public readonly understanding = new PageUnderstandingEngine();
  public readonly screenshots = new ScreenshotUnderstandingEngine();
  public readonly validator = new BrowserActionValidator();
  public readonly permissions = new BrowserPermissionManager();
  public readonly contextBridge = new BrowserContextBridge();
  public readonly actionEngine = new BrowserActionEngine();
  public readonly planner = new BrowserTaskPlanner();
  public readonly memory = new BrowserMemory();

  private pendingConfirmations = new Map<string, PendingConfirmation>();

  constructor(mode: BrowserRuntimeMode = 'web_preview') {
    this.session = new BrowserSessionManager(mode);
  }

  public getToolDefinitions(): OpenAIToolDefinition[] {
    return BROWSER_TOOL_DEFINITIONS;
  }

  public getPendingConfirmations(): PendingConfirmation[] {
    return Array.from(this.pendingConfirmations.values());
  }

  public buildLiveContext(options?: { activeModelSupportsVision?: boolean }): string {
    return this.contextBridge.buildSystemContext(this.session, this.memory, options);
  }

  public async executeToolCall(params: {
    call: { id: string; name: string; arguments: unknown };
    host: BrowserActionHost;
    modelSupportsVision?: boolean;
    bypassConfirmation?: boolean;
  }): Promise<BrowserToolResult> {
    const mode = this.session.getMode();
    const validation = this.validator.validate(params.call.name, params.call.arguments);
    if (!validation.ok || !validation.name || !validation.args) {
      return {
        toolCallId: params.call.id,
        name: params.call.name as BrowserToolCall['name'],
        ok: false,
        runtimeMode: mode,
        error: validation.error ?? 'Invalid tool arguments.',
        summary: `Rejected invalid tool call: ${validation.error}`,
      };
    }

    const cleanCall: BrowserToolCall = {
      id: params.call.id,
      name: validation.name,
      arguments: validation.args,
    };

    const activeTab = this.session.getActiveTab();
    const targetTabId =
      (typeof cleanCall.arguments.tabId === 'string' && cleanCall.arguments.tabId) ||
      activeTab?.id ||
      '';
    const snapshot = this.session.getSnapshot(targetTabId);

    const targetElement = snapshot
      ? this.understanding.dom.findElementByRefOrLabel(
          {
            headings: snapshot.headings,
            links: snapshot.links,
            buttons: snapshot.buttons,
            formFields: snapshot.formFields,
          },
          {
            ref: typeof cleanCall.arguments.ref === 'string' ? cleanCall.arguments.ref : undefined,
            text: typeof cleanCall.arguments.text === 'string' ? cleanCall.arguments.text : undefined,
            label: typeof cleanCall.arguments.label === 'string' ? cleanCall.arguments.label : undefined,
          },
        )
      : undefined;

    const evaluation = this.permissions.evaluate(cleanCall.name, cleanCall.arguments, {
      targetElement,
      activeUrl: snapshot?.url ?? activeTab?.url,
    });

    if (evaluation.blocked) {
      this.memory.recordAction({
        tool: cleanCall.name,
        tabId: targetTabId,
        url: activeTab?.url ?? '',
        summary: evaluation.reason,
        status: 'denied',
      });
      return {
        toolCallId: cleanCall.id,
        name: cleanCall.name,
        ok: false,
        runtimeMode: mode,
        error: evaluation.reason,
        summary: evaluation.reason,
      };
    }

    if (evaluation.requiresConfirmation && !params.bypassConfirmation) {
      const confId = `confirm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const pending: PendingConfirmation = {
        id: confId,
        toolCall: cleanCall,
        tabId: targetTabId,
        tabUrl: snapshot?.url ?? activeTab?.url ?? '',
        reason: evaluation.reason,
        summary: `${cleanCall.name} ${JSON.stringify(cleanCall.arguments).slice(0, 140)}`,
        createdAt: new Date().toISOString(),
      };
      this.pendingConfirmations.set(confId, pending);
      this.memory.recordAction({
        tool: cleanCall.name,
        tabId: targetTabId,
        url: pending.tabUrl,
        summary: `Awaiting confirmation: ${evaluation.reason}`,
        status: 'awaiting_confirmation',
      });
      return {
        toolCallId: cleanCall.id,
        name: cleanCall.name,
        ok: false,
        requiresConfirmation: true,
        confirmationId: confId,
        runtimeMode: mode,
        summary: `Paused for user confirmation: ${evaluation.reason}`,
      };
    }

    const result = await this.actionEngine.execute({
      call: cleanCall,
      session: this.session,
      understanding: this.understanding,
      screenshots: this.screenshots,
      host: params.host,
      modelSupportsVision: Boolean(params.modelSupportsVision),
    });

    this.memory.recordAction({
      tool: cleanCall.name,
      tabId: targetTabId,
      url: snapshot?.url ?? activeTab?.url ?? '',
      summary: result.summary,
      status: result.ok ? 'ok' : 'error',
    });

    if (result.ok && cleanCall.name === 'browser_extract_information' && result.data) {
      const d = result.data as { url?: string; title?: string; prices?: string[] };
      if (d.url && d.prices && d.prices.length > 0) {
        this.memory.rememberFact(d.url, d.title || d.url, `Prices found: ${d.prices.join(', ')}`);
      }
    }

    return result;
  }

  public async confirmPending(
    confirmationId: string,
    host: BrowserActionHost,
    modelSupportsVision = false,
  ): Promise<BrowserToolResult | null> {
    const pending = this.pendingConfirmations.get(confirmationId);
    if (!pending) return null;
    this.pendingConfirmations.delete(confirmationId);
    return this.executeToolCall({
      call: pending.toolCall,
      host,
      modelSupportsVision,
      bypassConfirmation: true,
    });
  }

  public denyPending(confirmationId: string): PendingConfirmation | null {
    const pending = this.pendingConfirmations.get(confirmationId);
    if (!pending) return null;
    this.pendingConfirmations.delete(confirmationId);
    this.memory.recordAction({
      tool: pending.toolCall.name,
      tabId: pending.tabId,
      url: pending.tabUrl,
      summary: `User cancelled ${pending.toolCall.name}.`,
      status: 'cancelled',
    });
    return pending;
  }
}
