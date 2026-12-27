import type { EmotionId } from '../../types/vision';
import { MORPH_SHAPE_CATALOG } from './ShapeUnderstandingEngine';
import type { MorphShapeId, TransformationHistoryEntry } from './types';

const MAX_HISTORY = 24;

export interface ActiveTransformJob {
  jobId: number;
  targetShape: MorphShapeId;
  controller: AbortController;
  startedAt: number;
}

/**
 * Tracks VISION's active morphological body form independently of emotions
 * and voice sessions so saying "you look cute" while transformed as a panda
 * NEVER resets VISION back into a sphere.
 */
export class TransformationMemory {
  private currentShape: MorphShapeId = 'atomic_sphere';
  private previousShape: MorphShapeId = 'atomic_sphere';
  private customDescription: string | undefined;
  private persistentByUser = false;
  private history: TransformationHistoryEntry[] = [];
  private nextJobId = 0;
  private activeJob: ActiveTransformJob | null = null;

  public getCurrentShape(): MorphShapeId {
    return this.currentShape;
  }

  public getCurrentLabel(): string {
    if (this.currentShape === 'custom' && this.customDescription) {
      return this.customDescription.slice(0, 32).replace(/^\w/, (c) => c.toUpperCase());
    }
    return MORPH_SHAPE_CATALOG[this.currentShape]?.label ?? 'Atomic Sphere';
  }

  public getPreviousShape(): MorphShapeId {
    return this.previousShape;
  }

  public getCustomDescription(): string | undefined {
    return this.customDescription;
  }

  public isPersistentByUser(): boolean {
    return this.persistentByUser;
  }

  public getHistory(): TransformationHistoryEntry[] {
    return this.history.slice();
  }

  public beginTransformJob(targetShape: MorphShapeId): ActiveTransformJob {
    this.cancelActiveJob();
    const job: ActiveTransformJob = {
      jobId: ++this.nextJobId,
      targetShape,
      controller: new AbortController(),
      startedAt: typeof performance !== 'undefined' ? performance.now() : Date.now(),
    };
    this.activeJob = job;
    return job;
  }

  public isCurrentJob(jobId: number): boolean {
    return this.activeJob !== null && this.activeJob.jobId === jobId;
  }

  public finishJob(jobId: number): void {
    if (this.activeJob && this.activeJob.jobId === jobId) {
      this.activeJob = null;
    }
  }

  public cancelActiveJob(): void {
    if (this.activeJob) {
      this.activeJob.controller.abort();
      this.activeJob = null;
    }
  }

  /**
   * Commits a shape transition to memory. Emotion reactions never call this
   * method, guaranteeing persistent transformed shapes survive emotional shifts.
   */
  public commitShape(params: {
    toShape: MorphShapeId;
    source: 'user' | 'voice' | 'ai' | 'system';
    reason: string;
    durationMs: number;
    keepTalking?: boolean;
    emotionAtTime?: EmotionId;
    customDescription?: string;
    label?: string;
  }): TransformationHistoryEntry {
    const fromShape = this.currentShape;
    if (fromShape !== params.toShape) {
      this.previousShape = fromShape;
    }
    this.currentShape = params.toShape;
    this.customDescription = params.toShape === 'custom' ? params.customDescription : undefined;
    this.persistentByUser =
      params.toShape !== 'atomic_sphere' &&
      (params.source === 'user' || params.source === 'voice' || params.source === 'ai');

    const entry: TransformationHistoryEntry = {
      id: `morph_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      fromShape,
      toShape: params.toShape,
      label: params.label ?? this.getCurrentLabel(),
      source: params.source,
      reason: params.reason,
      durationMs: Math.max(0, Math.round(params.durationMs)),
      keepTalking: Boolean(params.keepTalking),
      emotionAtTime: params.emotionAtTime ?? 'confidence',
    };

    this.history.unshift(entry);
    if (this.history.length > MAX_HISTORY) {
      this.history.length = MAX_HISTORY;
    }
    return entry;
  }

  /**
   * Explicitly returns VISION to its original atomic sphere form.
   */
  public restoreOriginal(
    source: 'user' | 'voice' | 'ai' | 'system' = 'user',
    reason = 'Returned to original atomic form',
    emotionAtTime: EmotionId = 'calmness',
  ): TransformationHistoryEntry {
    return this.commitShape({
      toShape: 'atomic_sphere',
      source,
      reason,
      durationMs: 0,
      emotionAtTime,
    });
  }
}
