export interface LODDecision {
  lodLevel: 0 | 1 | 2 | 3;
  lodFactor: number; // 0..1 fraction of resident particles drawn
  renderedThisFrame: number;
}

/**
 * Computes camera-distance, frustum, and quality-budget aware draw counts
 * so GPU drawRange scales smoothly with distance and hardware headroom.
 */
export class ParticleLODController {
  public compute(params: {
    residentCount: number;
    activeSimulatedCount: number;
    cameraDistance: number;
    budgetFactor?: number;
    isMorphing?: boolean;
    inFrustum?: boolean;
  }): LODDecision {
    const cap = Math.max(0, Math.min(params.residentCount, params.activeSimulatedCount));
    if (cap === 0) {
      return { lodLevel: 3, lodFactor: 0, renderedThisFrame: 0 };
    }
    if (params.inFrustum === false) {
      // Keep minimal halo alive when heavily off-screen
      return { lodLevel: 3, lodFactor: 0.05, renderedThisFrame: Math.max(1, Math.floor(cap * 0.05)) };
    }

    const d = Math.max(0.5, params.cameraDistance);
    let distFactor = 1.0;
    let lodLevel: 0 | 1 | 2 | 3 = 0;

    if (d <= 6.8) {
      distFactor = 1.0;
      lodLevel = 0;
    } else if (d <= 9.5) {
      distFactor = 0.88;
      lodLevel = 1;
    } else if (d <= 14.0) {
      distFactor = 0.68;
      lodLevel = 2;
    } else {
      distFactor = 0.48;
      lodLevel = 3;
    }

    // Never thin out the hero body mid-transformation
    if (params.isMorphing) {
      distFactor = Math.max(distFactor, 0.9);
    }

    const budgetFactor = Math.min(1.0, Math.max(0.25, params.budgetFactor ?? 1.0));
    const lodFactor = Math.min(1.0, Math.max(0.15, distFactor * budgetFactor));
    const renderedThisFrame = Math.max(1, Math.min(cap, Math.round(cap * lodFactor)));

    return {
      lodLevel,
      lodFactor: Number(lodFactor.toFixed(3)),
      renderedThisFrame,
    };
  }
}
