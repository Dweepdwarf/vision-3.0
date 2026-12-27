import type { DualTtsSettings, TtsEngineId, TtsFallbackMode } from '../../types/vision';

export interface TtsAttemptOutcome {
  ok: boolean;
  error?: string;
}

export interface DualTtsRouteDecision {
  order: TtsEngineId[];
  primarySkippedReason?: string;
}

export interface DualTtsExecutionResult {
  ok: boolean;
  engineUsed: TtsEngineId | null;
  fallbackUsed: boolean;
  fallbackReason?: string;
  error?: string;
}

export interface CircuitBreakerState {
  consecutiveFailures: number;
  openUntil: number;
  lastError: string | null;
}

/**
 * Pure, unit-testable Dual TTS orchestration engine supporting ElevenLabs and
 * local Kokoro-82M with user-selectable primary, configurable fallback,
 * circuit-breaker cooldown, automatic recovery, and honest error reporting.
 *
 * Never mutates the user's configured primary engine selection.
 */
export class DualTtsManager {
  private breakers: Record<TtsEngineId, CircuitBreakerState> = {
    elevenlabs: { consecutiveFailures: 0, openUntil: 0, lastError: null },
    kokoro: { consecutiveFailures: 0, openUntil: 0, lastError: null },
  };
  private lastActiveEngine: TtsEngineId | null = null;
  private lastFallbackReason: string | null = null;
  private readonly failureThreshold: number;
  private readonly nowFn: () => number;

  constructor(options?: { failureThreshold?: number; nowFn?: () => number }) {
    this.failureThreshold = Math.max(1, options?.failureThreshold ?? 2);
    this.nowFn = options?.nowFn ?? (() => Date.now());
  }

  public getBreakerState(engine: TtsEngineId): CircuitBreakerState {
    return { ...this.breakers[engine] };
  }

  public isCircuitOpen(engine: TtsEngineId): boolean {
    return this.nowFn() < this.breakers[engine].openUntil;
  }

  public getLastActiveEngine(): TtsEngineId | null {
    return this.lastActiveEngine;
  }

  public getLastFallbackReason(): string | null {
    return this.lastFallbackReason;
  }

  public resetBreakers(): void {
    this.breakers.elevenlabs = { consecutiveFailures: 0, openUntil: 0, lastError: null };
    this.breakers.kokoro = { consecutiveFailures: 0, openUntil: 0, lastError: null };
    this.lastFallbackReason = null;
  }

  public recordSuccess(engine: TtsEngineId): void {
    this.breakers[engine] = { consecutiveFailures: 0, openUntil: 0, lastError: null };
    this.lastActiveEngine = engine;
  }

  public recordFailure(engine: TtsEngineId, error: string, cooldownSec: number): void {
    const prev = this.breakers[engine];
    const failures = prev.consecutiveFailures + 1;
    const shouldOpen = failures >= this.failureThreshold;
    const safeCooldownMs = Math.max(5, Math.min(300, cooldownSec || 45)) * 1000;
    this.breakers[engine] = {
      consecutiveFailures: failures,
      openUntil: shouldOpen ? this.nowFn() + safeCooldownMs : 0,
      lastError: error,
    };
  }

  public resolveAttemptOrder(config: DualTtsSettings): DualTtsRouteDecision {
    const primary = config.primary;
    const fallback: TtsFallbackMode = config.fallback;
    const secondary: TtsEngineId | null =
      fallback !== 'disabled' && fallback !== primary ? fallback : null;

    if (!this.isCircuitOpen(primary)) {
      return { order: secondary ? [primary, secondary] : [primary] };
    }

    const reason =
      this.breakers[primary].lastError ||
      `${primary === 'elevenlabs' ? 'ElevenLabs' : 'Kokoro-82M'} temporarily paused after repeated failures`;

    if (secondary) {
      return {
        order: [secondary],
        primarySkippedReason: reason,
      };
    }

    // Fallback is disabled: still attempt primary so user gets an honest failure notice
    // once cooldown expires or can diagnose the primary engine directly.
    return { order: [primary], primarySkippedReason: reason };
  }

  public async execute(
    config: DualTtsSettings,
    runEngine: (engine: TtsEngineId) => Promise<TtsAttemptOutcome>,
  ): Promise<DualTtsExecutionResult> {
    const decision = this.resolveAttemptOrder(config);
    const label = (e: TtsEngineId) => (e === 'elevenlabs' ? 'ElevenLabs' : 'Kokoro-82M');

    let firstFailureMsg: string | undefined = decision.primarySkippedReason;
    let fallbackUsed = Boolean(decision.primarySkippedReason && decision.order[0] !== config.primary);

    for (let i = 0; i < decision.order.length; i++) {
      const engine = decision.order[i];
      if (i > 0) {
        fallbackUsed = true;
      }

      let outcome: TtsAttemptOutcome;
      try {
        outcome = await runEngine(engine);
      } catch (err) {
        outcome = {
          ok: false,
          error: err instanceof Error ? err.message : `${label(engine)} synthesis failed.`,
        };
      }

      if (outcome.ok) {
        this.recordSuccess(engine);
        this.lastFallbackReason = fallbackUsed
          ? `${label(config.primary)} unavailable${firstFailureMsg ? ` (${firstFailureMsg})` : ''} — using ${label(engine)}.`
          : null;
        return {
          ok: true,
          engineUsed: engine,
          fallbackUsed,
          fallbackReason: this.lastFallbackReason ?? undefined,
        };
      }

      const errMsg = outcome.error || `${label(engine)} returned an error.`;
      this.recordFailure(engine, errMsg, config.cooldownSec);
      if (!firstFailureMsg) firstFailureMsg = errMsg;

      // If this was the only engine (fallback disabled or secondary exhausted), report honestly
      if (i === decision.order.length - 1) {
        this.lastActiveEngine = null;
        const summary =
          decision.order.length > 1
            ? `Primary (${label(config.primary)}) and fallback (${label(engine)}) failed. ${errMsg}`
            : config.fallback === 'disabled'
              ? `${label(config.primary)} failed (fallback disabled): ${errMsg}`
              : `${label(engine)} failed: ${errMsg}`;
        this.lastFallbackReason = summary;
        return {
          ok: false,
          engineUsed: null,
          fallbackUsed,
          fallbackReason: fallbackUsed ? summary : undefined,
          error: summary,
        };
      }
    }

    return {
      ok: false,
      engineUsed: null,
      fallbackUsed: false,
      error: 'No TTS engine available.',
    };
  }
}
