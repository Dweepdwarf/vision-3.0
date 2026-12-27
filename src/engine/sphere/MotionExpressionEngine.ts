import { ProceduralMotionEngine } from '../morphology/ProceduralMotionEngine';
import type { MotionProfileId, ProceduralMotionFrame, SpeechMotionDelta } from '../morphology/types';
import type { EmotionId } from '../../types/vision';
import type { FourLayerEmotionState } from './types';

/**
 * Coordinates morphological part animation (blinking, ear twitch, wing flap,
 * mouth articulation, petal bloom) with Navarasa emotional motion energy
 * so shape identity and emotional vitality always coexist.
 */
export class MotionExpressionEngine {
  private readonly procedural = new ProceduralMotionEngine();
  private elapsedSec = 0;

  public step(params: {
    dtSec: number;
    profile: MotionProfileId;
    emotion: EmotionId;
    fourLayer: FourLayerEmotionState;
    speech: SpeechMotionDelta;
    pointerX: number;
    pointerY: number;
    boostActive?: boolean;
    listening?: boolean;
  }): ProceduralMotionFrame {
    this.elapsedSec += Math.min(0.1, Math.max(0.001, params.dtSec));
    if (params.boostActive) {
      this.procedural.triggerFlapBoost(1.2);
    }
    const energyScale = Math.min(1.6, Math.max(0.55, params.fourLayer.physicalExpression.energyLevel * 0.78));
    const frame = this.procedural.step({
      profile: params.profile,
      time: this.elapsedSec,
      dtSec: params.dtSec,
      emotion: params.emotion,
      speech: params.speech,
      listening: params.listening,
    });

    // Modulate living intensity softly by Navarasa energy without breaking anatomy
    return {
      ...frame,
      bodyBob: frame.bodyBob * energyScale,
      bodyBounce: frame.bodyBounce * energyScale,
      energyPulse: frame.energyPulse * energyScale,
    };
  }
}
