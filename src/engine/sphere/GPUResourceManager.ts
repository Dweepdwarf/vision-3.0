import { GPUResourceManager } from '../morphology/GPUResourceManager';

export const SPHERE_VRAM_BUDGET_BYTES = 512 * 1024 * 1024; // 512 MB soft cap for RTX 3050 6GB

/**
 * Wraps and extends GPU resource accounting with WebGL context-loss recovery
 * tracking and strict byte-level memory checks for 1M-particle buffers.
 */
export class SphereGPUResourceManager extends GPUResourceManager {
  private contextLost = false;
  private contextRecoveries = 0;

  constructor(budgetBytes = SPHERE_VRAM_BUDGET_BYTES) {
    super(budgetBytes);
  }

  public canAllocate(additionalBytes: number, existingLabelToReplace?: string): boolean {
    const existing = existingLabelToReplace ? this.getAllocation(existingLabelToReplace) : 0;
    const projected = this.getTotalBytes() - existing + Math.max(0, additionalBytes);
    return projected <= this.getBudgetBytes();
  }

  public markContextLost(): void {
    this.contextLost = true;
  }

  public markContextRestored(): void {
    this.contextLost = false;
    this.contextRecoveries++;
  }

  public isContextLost(): boolean {
    return this.contextLost;
  }

  public getContextRecoveries(): number {
    return this.contextRecoveries;
  }
}
