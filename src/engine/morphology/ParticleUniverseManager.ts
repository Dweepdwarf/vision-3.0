import type { ParticleUniverseMetrics } from './types';

export const DESIGNED_UNIVERSE_CAPACITY = 1_000_000_000;
export const VIRTUAL_CHUNK_SIZE = 1_000_000;
export const TOTAL_VIRTUAL_CHUNKS = Math.ceil(
  DESIGNED_UNIVERSE_CAPACITY / VIRTUAL_CHUNK_SIZE,
);

export type UniverseQualityTier = 'eco' | 'balanced' | 'high' | 'ultra' | 'adaptive';

interface WebGPUAdapterLike {
  requestDevice?: () => Promise<{ destroy?: () => void }>;
}

interface NavigatorWithGPU {
  gpu?: {
    requestAdapter?: () => Promise<WebGPUAdapterLike | null>;
  };
}

/**
 * Hierarchical virtual octree addressing manager for VISION's one-billion-particle
 * architecture. Never allocates 1B JavaScript objects or fake VRAM claims:
 * only compact chunk metadata typed arrays exist for virtual addressing, and
 * every reported metric strictly distinguishes designed capacity from resident
 * GPU memory and actual rendered particles.
 */
export class ParticleUniverseManager {
  public readonly universeCapacity = DESIGNED_UNIVERSE_CAPACITY;
  public readonly chunkSize = VIRTUAL_CHUNK_SIZE;
  public readonly totalChunks = TOTAL_VIRTUAL_CHUNKS;

  // Compact packed metadata (1,000 virtual chunks -> ~20 KB total)
  // state: 0=unloaded, 1=virtual, 2=streaming, 3=resident
  private readonly chunkStates = new Uint8Array(TOTAL_VIRTUAL_CHUNKS);
  private readonly chunkParticleCounts = new Uint32Array(TOTAL_VIRTUAL_CHUNKS);
  private readonly chunkOctreeKeys = new Uint32Array(TOTAL_VIRTUAL_CHUNKS);
  private readonly chunkBounds = new Float32Array(TOTAL_VIRTUAL_CHUNKS * 4); // cx, cy, cz, radius

  private backend: 'WebGPU' | 'WebGL2' = 'WebGL2';
  private gpuProbeAttempted = false;
  private residentChunkCount = 0;

  constructor() {
    // Initialize deterministic hierarchical octree keys (10x10x10 spatial grid = 1,000 virtual sectors)
    for (let i = 0; i < this.totalChunks; i++) {
      const gx = i % 10;
      const gy = Math.floor(i / 10) % 10;
      const gz = Math.floor(i / 100);
      // 3D Morton-like spatial key packed into uint32
      this.chunkOctreeKeys[i] = ((gx & 0x3ff) << 20) | ((gy & 0x3ff) << 10) | (gz & 0x3ff);
      this.chunkStates[i] = 1; // virtual addressable sector
      const b4 = i * 4;
      this.chunkBounds[b4] = (gx - 4.5) * 2.0;
      this.chunkBounds[b4 + 1] = (gy - 4.5) * 2.0;
      this.chunkBounds[b4 + 2] = (gz - 4.5) * 2.0;
      this.chunkBounds[b4 + 3] = 1.75;
    }
  }

  /**
   * Real WebGPU capability probe. Only reports 'WebGPU' when navigator.gpu
   * genuinely acquires an adapter; otherwise safely falls back to 'WebGL2'.
   */
  public async probeWebGPUSupport(): Promise<'WebGPU' | 'WebGL2'> {
    if (this.gpuProbeAttempted) return this.backend;
    this.gpuProbeAttempted = true;
    try {
      const nav = (typeof navigator !== 'undefined' ? navigator : undefined) as
        | NavigatorWithGPU
        | undefined;
      if (!nav?.gpu?.requestAdapter) {
        this.backend = 'WebGL2';
        return this.backend;
      }
      const adapter = await nav.gpu.requestAdapter();
      if (!adapter) {
        this.backend = 'WebGL2';
        return this.backend;
      }
      if (typeof adapter.requestDevice === 'function') {
        const device = await adapter.requestDevice();
        device?.destroy?.();
      }
      this.backend = 'WebGPU';
      return this.backend;
    } catch {
      this.backend = 'WebGL2';
      return this.backend;
    }
  }

  public getBackend(): 'WebGPU' | 'WebGL2' {
    return this.backend;
  }

  public setResidentParticles(count: number): void {
    const safeCount = Math.max(0, Math.min(this.universeCapacity, Math.floor(count)));
    // Reset previously active chunks cleanly
    for (let i = 0; i < this.totalChunks; i++) {
      if (this.chunkStates[i] === 3 || this.chunkStates[i] === 2) {
        this.chunkStates[i] = 1;
        this.chunkParticleCounts[i] = 0;
      }
    }
    if (safeCount === 0) {
      this.residentChunkCount = 0;
      return;
    }
    // Primary hero form occupies chunks starting from sector 0
    let remaining = safeCount;
    let usedChunks = 0;
    for (let i = 0; i < this.totalChunks && remaining > 0; i++) {
      const take = Math.min(this.chunkSize, remaining);
      this.chunkStates[i] = 3;
      this.chunkParticleCounts[i] = take;
      remaining -= take;
      usedChunks++;
    }
    this.residentChunkCount = usedChunks;
  }

  public getVirtualMetadataBytes(): number {
    return (
      this.chunkStates.byteLength +
      this.chunkParticleCounts.byteLength +
      this.chunkOctreeKeys.byteLength +
      this.chunkBounds.byteLength
    );
  }

  public getChunkDescriptor(index: number): {
    index: number;
    octreeKey: number;
    state: 'unloaded' | 'virtual' | 'streaming' | 'resident';
    particleCount: number;
    center: [number, number, number];
    radius: number;
  } | null {
    if (index < 0 || index >= this.totalChunks) return null;
    const rawState = this.chunkStates[index];
    const state =
      rawState === 3
        ? 'resident'
        : rawState === 2
          ? 'streaming'
          : rawState === 1
            ? 'virtual'
            : 'unloaded';
    const b4 = index * 4;
    return {
      index,
      octreeKey: this.chunkOctreeKeys[index],
      state,
      particleCount: this.chunkParticleCounts[index],
      center: [this.chunkBounds[b4], this.chunkBounds[b4 + 1], this.chunkBounds[b4 + 2]],
      radius: this.chunkBounds[b4 + 3],
    };
  }

  /**
   * Produces strictly honest, non-inflated 5-tier universe metrics:
   * renderedThisFrame <= activeSimulatedParticles <= residentGpuParticles <= allocatedCapacity < universeCapacity
   */
  public buildMetrics(params: {
    allocatedCapacity: number;
    residentGpuParticles: number;
    activeSimulatedParticles: number;
    renderedThisFrame: number;
    estimatedGpuMemoryBytes: number;
    qualityTier: UniverseQualityTier;
    fps: number;
    lastTransformMs: number;
  }): ParticleUniverseMetrics {
    const allocatedCapacity = Math.max(
      0,
      Math.min(this.universeCapacity - 1, Math.floor(params.allocatedCapacity)),
    );
    const residentGpuParticles = Math.max(
      0,
      Math.min(allocatedCapacity, Math.floor(params.residentGpuParticles)),
    );
    const activeSimulatedParticles = Math.max(
      0,
      Math.min(residentGpuParticles, Math.floor(params.activeSimulatedParticles)),
    );
    const renderedThisFrame = Math.max(
      0,
      Math.min(activeSimulatedParticles, Math.floor(params.renderedThisFrame)),
    );

    this.setResidentParticles(residentGpuParticles);

    return {
      universeCapacity: this.universeCapacity,
      allocatedCapacity,
      residentGpuParticles,
      activeSimulatedParticles,
      renderedThisFrame,
      totalChunks: this.totalChunks,
      residentChunks: this.residentChunkCount,
      chunkSize: this.chunkSize,
      estimatedGpuMemoryBytes: Math.max(0, Math.floor(params.estimatedGpuMemoryBytes)),
      backend: this.backend,
      qualityTier: params.qualityTier,
      fps: Math.max(0, Math.round(params.fps)),
      lastTransformMs: Number(Math.max(0, params.lastTransformMs).toFixed(2)),
    };
  }
}
