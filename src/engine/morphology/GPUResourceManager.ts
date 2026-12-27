export const DEFAULT_VRAM_BUDGET_BYTES = 256 * 1024 * 1024; // 256 MB soft budget

export interface PooledCloudBuffers {
  capacity: number;
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  colorBlend: Float32Array;
  partIds: Float32Array;
  sizes: Float32Array;
  byteLength: number;
}

/**
 * Tracks GPU buffer VRAM byte estimates, enforces soft memory budgets,
 * and pools reusable Float32Array staging buffers to prevent GC spikes
 * and leaks across repeated shape transformations.
 */
export class GPUResourceManager {
  private readonly allocations = new Map<string, number>();
  private readonly budgetBytes: number;
  private pooledCloud: PooledCloudBuffers | null = null;
  private peakBytes = 0;

  constructor(budgetBytes = DEFAULT_VRAM_BUDGET_BYTES) {
    this.budgetBytes = Math.max(1024 * 1024, Math.floor(budgetBytes));
  }

  public recordAllocation(label: string, bytes: number): void {
    const safeBytes = Math.max(0, Math.floor(bytes));
    this.allocations.set(label, safeBytes);
    const total = this.getTotalBytes();
    if (total > this.peakBytes) this.peakBytes = total;
  }

  public releaseAllocation(label: string): void {
    this.allocations.delete(label);
  }

  public getAllocation(label: string): number {
    return this.allocations.get(label) ?? 0;
  }

  public getActiveAllocationCount(): number {
    return this.allocations.size;
  }

  public getTotalBytes(): number {
    let sum = 0;
    for (const v of this.allocations.values()) sum += v;
    return sum;
  }

  public getPeakBytes(): number {
    return this.peakBytes;
  }

  public getBudgetBytes(): number {
    return this.budgetBytes;
  }

  public isOverBudget(): boolean {
    return this.getTotalBytes() > this.budgetBytes;
  }

  public getBudgetUtilization(): number {
    return Math.min(2, this.getTotalBytes() / this.budgetBytes);
  }

  /**
   * Acquires reusable staging Float32Arrays sized to at least `count` particles.
   * Never reallocates when the existing pool already fits.
   */
  public acquireCloudBuffers(count: number): PooledCloudBuffers {
    const safeCount = Math.max(1, Math.floor(count));
    if (this.pooledCloud && this.pooledCloud.capacity >= safeCount) {
      return this.pooledCloud;
    }
    const positions = new Float32Array(safeCount * 3);
    const normals = new Float32Array(safeCount * 3);
    const colors = new Float32Array(safeCount * 3);
    const colorBlend = new Float32Array(safeCount);
    const partIds = new Float32Array(safeCount);
    const sizes = new Float32Array(safeCount);
    const byteLength =
      positions.byteLength +
      normals.byteLength +
      colors.byteLength +
      colorBlend.byteLength +
      partIds.byteLength +
      sizes.byteLength;

    this.pooledCloud = {
      capacity: safeCount,
      positions,
      normals,
      colors,
      colorBlend,
      partIds,
      sizes,
      byteLength,
    };
    this.recordAllocation('staging_morph_pool', byteLength);
    return this.pooledCloud;
  }

  public getSnapshot(): {
    totalBytes: number;
    peakBytes: number;
    budgetBytes: number;
    utilization: number;
    activeAllocations: number;
    pooledCapacity: number;
    entries: Array<{ label: string; bytes: number }>;
  } {
    const entries = Array.from(this.allocations.entries()).map(([label, bytes]) => ({
      label,
      bytes,
    }));
    return {
      totalBytes: this.getTotalBytes(),
      peakBytes: this.peakBytes,
      budgetBytes: this.budgetBytes,
      utilization: this.getBudgetUtilization(),
      activeAllocations: this.allocations.size,
      pooledCapacity: this.pooledCloud?.capacity ?? 0,
      entries,
    };
  }

  public dispose(): void {
    this.pooledCloud = null;
    this.allocations.clear();
  }
}
