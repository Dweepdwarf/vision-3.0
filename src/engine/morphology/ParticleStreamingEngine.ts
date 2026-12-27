import type { ParticleTargetCloud } from './types';

export interface StreamingTargetArrays {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  colorBlend: Float32Array;
  partIds: Float32Array;
  sizes: Float32Array;
}

export interface StreamJobOptions {
  chunkSize?: number;
  signal?: AbortSignal;
  yieldBetweenChunks?: boolean;
  onChunk?: (uploadedCount: number, totalCount: number) => void;
}

export interface StreamJobResult {
  completed: boolean;
  cancelled: boolean;
  jobId: number;
  particlesCopied: number;
  chunksProcessed: number;
  durationMs: number;
}

/**
 * Progressive chunked particle upload scheduler with monotonic job-ID fencing
 * and AbortSignal cancellation. Rapidly requesting a new shape cancels the
 * obsolete upload cleanly without corrupting arrays or freezing speech/UI.
 */
export class ParticleStreamingEngine {
  private latestJobId = 0;
  private activeController: AbortController | null = null;
  private streaming = false;

  public getActiveJobId(): number {
    return this.latestJobId;
  }

  public isStreaming(): boolean {
    return this.streaming;
  }

  public cancelActive(): void {
    if (this.activeController) {
      this.activeController.abort();
      this.activeController = null;
    }
    this.streaming = false;
  }

  public async streamCloudIntoBuffers(
    cloud: ParticleTargetCloud,
    dest: StreamingTargetArrays,
    options: StreamJobOptions = {},
  ): Promise<StreamJobResult> {
    this.cancelActive();
    const jobId = ++this.latestJobId;
    const localController = new AbortController();
    this.activeController = localController;
    this.streaming = true;

    const externalSignal = options.signal;
    const onExternalAbort = () => localController.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        localController.abort();
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const total = Math.min(
      cloud.particleCount,
      Math.floor(dest.positions.length / 3),
      Math.floor(dest.normals.length / 3),
      Math.floor(dest.colors.length / 3),
      dest.colorBlend.length,
      dest.partIds.length,
      dest.sizes.length,
    );
    const chunkSize = Math.max(512, Math.floor(options.chunkSize ?? 8_192));
    let copied = 0;
    let chunksProcessed = 0;

    try {
      while (copied < total) {
        if (localController.signal.aborted || jobId !== this.latestJobId) {
          return {
            completed: false,
            cancelled: true,
            jobId,
            particlesCopied: copied,
            chunksProcessed,
            durationMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0,
          };
        }

        const end = Math.min(total, copied + chunkSize);
        const start3 = copied * 3;
        const end3 = end * 3;

        dest.positions.set(cloud.positions.subarray(start3, end3), start3);
        dest.normals.set(cloud.normals.subarray(start3, end3), start3);
        dest.colors.set(cloud.colors.subarray(start3, end3), start3);
        dest.colorBlend.set(cloud.colorBlend.subarray(copied, end), copied);
        dest.partIds.set(cloud.partIds.subarray(copied, end), copied);
        dest.sizes.set(cloud.sizes.subarray(copied, end), copied);

        copied = end;
        chunksProcessed++;
        options.onChunk?.(copied, total);

        if (options.yieldBetweenChunks && copied < total) {
          await new Promise<void>((resolve) => {
            if (typeof requestAnimationFrame === 'function') {
              requestAnimationFrame(() => resolve());
            } else {
              setTimeout(resolve, 0);
            }
          });
        }
      }

      return {
        completed: true,
        cancelled: false,
        jobId,
        particlesCopied: copied,
        chunksProcessed,
        durationMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0,
      };
    } finally {
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
      if (this.latestJobId === jobId) {
        this.activeController = null;
        this.streaming = false;
      }
    }
  }
}
