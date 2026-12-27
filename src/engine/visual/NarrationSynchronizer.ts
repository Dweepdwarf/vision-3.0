import type { VisualExplanationPlan } from './types';

/**
 * Aligns visual explanation scene transitions directly with actual spoken narration
 * chunks/keywords (rather than relying solely on blind fixed timers).
 */
export class NarrationSynchronizer {
  private plan: VisualExplanationPlan | null = null;
  private generation = 0;
  private currentScene = 0;
  private matchedCue = false;

  public attachPlan(plan: VisualExplanationPlan | null): number {
    this.generation += 1;
    this.plan = plan;
    this.currentScene = 0;
    this.matchedCue = false;
    return this.generation;
  }

  public getGeneration(): number {
    return this.generation;
  }

  public cancel(): void {
    this.generation += 1;
    this.plan = null;
    this.currentScene = 0;
    this.matchedCue = false;
  }

  public getCurrentScene(): number {
    return this.currentScene;
  }

  public setScene(index: number): number {
    if (!this.plan) return 0;
    this.currentScene = Math.max(0, Math.min(this.plan.scenes.length - 1, index));
    return this.currentScene;
  }

  /**
   * Scores spoken narration text against scene keywords & narrationCue terms.
   * Returns the matched scene index if a strong cue match is found, else null.
   */
  public matchSpokenText(spokenChunk: string, gen?: number): number | null {
    if (!this.plan || this.plan.scenes.length <= 1) return null;
    if (typeof gen === 'number' && gen !== this.generation) return null;

    const clean = spokenChunk.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
    const words = new Set(clean.split(/\s+/).filter((w) => w.length >= 2));
    if (words.size === 0) return null;

    let bestIdx = -1;
    let bestScore = 0;

    for (const scene of this.plan.scenes) {
      let score = 0;
      for (const kw of scene.keywords) {
        if (!kw) continue;
        if (kw.includes(' ')) {
          if (clean.includes(kw)) score += 3;
        } else if (words.has(kw)) {
          score += 2;
        }
      }
      // Subtle forward tie-breaker favors progressing sequentially through the story
      if (scene.index >= this.currentScene && score > 0) {
        score += 0.4;
      }
      if (scene.index === this.currentScene + 1 && score > 0) {
        score += 0.5;
      }
      if (score > bestScore) {
        bestScore = score;
        bestIdx = scene.index;
      }
    }

    if (bestIdx >= 0 && bestScore >= 2) {
      this.currentScene = bestIdx;
      this.matchedCue = true;
      return bestIdx;
    }
    return null;
  }

  /**
   * Fallback progression based on actual audio playback progress (0..1)
   * when a spoken block does not hit explicit keyword cues.
   */
  public syncByProgress(progress: number, gen?: number): number | null {
    if (!this.plan || this.plan.scenes.length <= 1) return null;
    if (typeof gen === 'number' && gen !== this.generation) return null;
    if (this.matchedCue) return null;

    const clamped = Math.max(0, Math.min(0.999, progress));
    const idx = Math.floor(clamped * this.plan.scenes.length);
    if (idx !== this.currentScene) {
      this.currentScene = idx;
      return idx;
    }
    return null;
  }
}
