export interface CapturedViewport {
  tabId: string;
  url: string;
  dataUrl: string;
  width: number;
  height: number;
  capturedAt: string;
}

/**
 * Manages live browser viewport screenshots captured directly from the visible
 * Chromium WebContentsView tab and honestly checks active model vision capability.
 */
export class ScreenshotUnderstandingEngine {
  private lastCapture: CapturedViewport | null = null;

  public storeCapture(capture: CapturedViewport): CapturedViewport {
    this.lastCapture = capture;
    return capture;
  }

  public getLastCapture(tabId?: string): CapturedViewport | null {
    if (!this.lastCapture) return null;
    if (tabId && this.lastCapture.tabId !== tabId) return null;
    return this.lastCapture;
  }

  public clear(): void {
    this.lastCapture = null;
  }

  /**
   * Determines whether the active model explicitly supports image/vision input.
   * Never pretends a text-only model can see a screenshot.
   */
  public modelSupportsVision(modelId: string, metadataSupportsVision?: boolean): boolean {
    if (typeof metadataSupportsVision === 'boolean') return metadataSupportsVision;
    const id = modelId.toLowerCase();
    return /(vision|vl\b|gpt-4o|gpt-4\.1|gpt-5|claude-3|claude-4|sonnet|opus|haiku|pixtral|llava|qwen.*vl|llama-3\.2-.*vision|llama-4|nemotron-.*vl|internvl|molmo)/.test(
      id,
    );
  }

  public buildVisionMessageParts(
    prompt: string,
    capture: CapturedViewport,
  ): Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }> {
    return [
      { type: 'text', text: prompt },
      { type: 'image_url', image_url: { url: capture.dataUrl } },
    ];
  }
}
