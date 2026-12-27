import type { EmotionId } from '../../types/vision';
import type { MotionProfileId, ProceduralMotionFrame, SpeechMotionDelta } from './types';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Generates real 60 FPS shape-aware procedural animation parameters:
 * - panda: gentle breathing, periodic blinking, expressive head tilt/nod, ear twitch, cute bounce
 * - butterfly/bird/dragon: articulated wing flaps with speech energy boost
 * - flower: slow breathing petal bloom cycle
 * - planet/galaxy: continuous differential spin
 * - flame: organic upward plasma flicker
 */
export class ProceduralMotionEngine {
  private blinkTimer = 2.6;
  private blinkPhase = 0; // >0 while executing a blink
  private earTwitchTimer = 4.2;
  private earTwitchPhase = 0;
  private spiralSpin = 0;
  private planetSpin = 0;
  private flapBoost = 0;

  public triggerFlapBoost(intensity = 1.0): void {
    this.flapBoost = Math.max(this.flapBoost, clamp(intensity, 0.3, 1.8));
  }

  public step(params: {
    profile: MotionProfileId;
    time: number;
    dtSec: number;
    emotion: EmotionId;
    speech?: SpeechMotionDelta;
    listening?: boolean;
  }): ProceduralMotionFrame {
    const dt = clamp(params.dtSec, 0.001, 0.1);
    const t = params.time;
    const sp = params.speech;
    const emotion = params.emotion;

    // Emotion energy modifiers (panda/dragon/butterfly stay transformed while reacting!)
    let joyLift = 0;
    let calmDamp = 1.0;
    let alertness = 1.0;
    switch (emotion) {
      case 'happiness':
      case 'playfulness':
      case 'excitement':
      case 'amusement':
      case 'pride':
        joyLift = 1.0;
        alertness = 1.25;
        break;
      case 'curiosity':
      case 'surprise':
      case 'focus':
      case 'analytical':
        alertness = 1.2;
        break;
      case 'sleepiness':
      case 'calmness':
      case 'sadness':
      case 'empathy':
        calmDamp = 0.58;
        alertness = 0.72;
        break;
      case 'anger':
      case 'determination':
      case 'frustration':
        alertness = 1.35;
        break;
      default:
        break;
    }

    // Natural periodic eye blinking (faster briefly during curiosity/playfulness)
    this.blinkTimer -= dt * (0.85 + alertness * 0.18);
    if (this.blinkTimer <= 0 && this.blinkPhase <= 0) {
      this.blinkPhase = 0.19; // ~190ms crisp blink
      const pseudo = Math.abs(Math.sin(t * 13.7 + 1.9));
      this.blinkTimer = 2.4 + pseudo * 3.1;
    }
    let eyeBlink = 0;
    if (this.blinkPhase > 0) {
      this.blinkPhase = Math.max(0, this.blinkPhase - dt);
      const u = 1 - this.blinkPhase / 0.19; // 0..1
      eyeBlink = Math.sin(u * Math.PI);
    }

    // Subtle panda/animal ear twitch
    this.earTwitchTimer -= dt;
    if (this.earTwitchTimer <= 0 && this.earTwitchPhase <= 0) {
      this.earTwitchPhase = 0.28;
      this.earTwitchTimer = 3.8 + Math.abs(Math.sin(t * 9.1)) * 4.5;
    }
    let earTwitch = 0;
    if (this.earTwitchPhase > 0) {
      this.earTwitchPhase = Math.max(0, this.earTwitchPhase - dt);
      earTwitch = Math.sin((1 - this.earTwitchPhase / 0.28) * Math.PI * 2) * 0.08 * alertness;
    }

    // Decay flap boost smoothly
    this.flapBoost = Math.max(0, this.flapBoost - dt * 0.45);

    const speaking = Boolean(sp?.speaking);
    const speechMouth = sp?.mouthOpen ?? 0;
    const speechNod = sp?.headNod ?? 0;
    const speechBeat = sp?.bodyBeat ?? 0;
    const wingBoost = (sp?.wingBoost ?? 0) + this.flapBoost * 0.55;
    const listenTilt = params.listening ? 0.11 : 0;

    // Continuous angular accumulators
    this.spiralSpin += dt * (0.36 + (speaking ? 0.16 : 0)) * (0.65 + 0.35 * calmDamp);
    this.planetSpin += dt * (0.28 + (speaking ? 0.1 : 0));

    let breathPhase = Math.sin(t * 1.45 * calmDamp);
    let headYaw = Math.sin(t * 0.55) * 0.12 * calmDamp;
    let headPitch = Math.sin(t * 0.85) * 0.05 + speechNod * 0.16;
    let headRoll = Math.sin(t * 0.42 + 0.9) * 0.055 + listenTilt;
    let mouthOpen = speechMouth;
    let wingFlap = 0;
    let petalOpen = 0.5 + 0.5 * Math.sin(t * 0.72);
    let bodyBob = Math.sin(t * 1.3) * 0.025 * calmDamp;
    let bodyBounce = joyLift * Math.abs(Math.sin(t * 4.2)) * 0.048 + speechBeat * 0.032;
    let gestureArm = 0;
    let flameFlicker = 0.5 + 0.5 * Math.sin(t * 8.4) * Math.cos(t * 13.2 + 0.5);
    let energyPulse = 0.5 + 0.5 * Math.sin(t * 2.2) + (sp?.glowPulse ?? 0) * 0.4;

    switch (params.profile) {
      case 'humanoid': {
        breathPhase = Math.sin(t * 1.15 * calmDamp) * (1.0 + speechBeat * 0.25);
        headYaw = Math.sin(t * 0.48) * 0.1 * calmDamp + (emotion === 'curiosity' ? 0.11 : 0);
        headPitch = Math.sin(t * 0.72) * 0.04 + speechNod * 0.13;
        headRoll = Math.sin(t * 0.36 + 0.5) * 0.04 + listenTilt * 0.85;
        bodyBob = Math.sin(t * 1.15 * calmDamp) * 0.016;
        bodyBounce = speechBeat * 0.016;
        gestureArm = speaking
          ? Math.sin(t * 2.6) * (0.14 + speechBeat * 0.22 + (emotion === 'excitement' ? 0.12 : 0))
          : Math.sin(t * 0.85) * 0.035;
        earTwitch = 0; // humans do not twitch ears
        break;
      }
      case 'panda': {
        breathPhase = Math.sin(t * 1.55 * calmDamp) * (1.0 + speechBeat * 0.35);
        headYaw = Math.sin(t * 0.62) * 0.16 * calmDamp + (emotion === 'curiosity' ? 0.12 : 0);
        headPitch = Math.sin(t * 0.92) * 0.06 + speechNod * 0.18 + (emotion === 'sleepiness' ? 0.14 : 0);
        headRoll =
          Math.sin(t * 0.48 + 0.4) * 0.075 +
          (emotion === 'curiosity' || emotion === 'playfulness' ? 0.11 : 0) +
          listenTilt;
        bodyBob = Math.sin(t * 1.55 * calmDamp) * 0.026;
        bodyBounce =
          joyLift * Math.abs(Math.sin(t * 4.6)) * 0.058 + speechBeat * 0.035;
        if (emotion === 'sleepiness') {
          eyeBlink = Math.max(eyeBlink, 0.72);
        }
        break;
      }
      case 'quadruped': {
        breathPhase = Math.sin(t * 1.4 * calmDamp) * (1.0 + speechBeat * 0.28);
        headYaw = Math.sin(t * 0.56) * 0.14 * calmDamp;
        headPitch = Math.sin(t * 0.82) * 0.05 + speechNod * 0.15;
        bodyBob = Math.sin(t * 1.4 * calmDamp) * 0.022;
        bodyBounce = speechBeat * 0.028 + joyLift * Math.abs(Math.sin(t * 3.8)) * 0.035;
        break;
      }
      case 'aquatic': {
        bodyBob = Math.sin(t * 1.2) * 0.055;
        headYaw = Math.sin(t * 1.8) * 0.09;
        headPitch = Math.sin(t * 1.2) * 0.05 + speechNod * 0.08;
        mouthOpen = 0;
        earTwitch = 0;
        break;
      }
      case 'butterfly': {
        const freq = 3.8 + wingBoost * 2.8 + joyLift * 0.9;
        wingFlap = Math.sin(t * freq) * (0.85 + Math.min(0.45, wingBoost * 0.28));
        bodyBob = Math.sin(t * freq - 0.6) * 0.075;
        mouthOpen = 0;
        earTwitch = 0;
        break;
      }
      case 'bird': {
        const freq = 3.0 + wingBoost * 2.4 + joyLift * 0.7;
        wingFlap = Math.sin(t * freq) * (0.78 + Math.min(0.4, wingBoost * 0.25));
        bodyBob = Math.sin(t * freq - 0.5) * 0.09;
        mouthOpen = 0;
        earTwitch = 0;
        break;
      }
      case 'dragon': {
        const freq = 2.0 + wingBoost * 1.6 + joyLift * 0.5;
        wingFlap = Math.sin(t * freq) * (0.68 + Math.min(0.38, wingBoost * 0.22));
        bodyBob = Math.sin(t * 1.4) * 0.08;
        headYaw = Math.sin(t * 0.75) * 0.22;
        headPitch = Math.cos(t * 0.9) * 0.08 + speechNod * 0.16;
        gestureArm = speaking ? Math.sin(t * 2.2) * 0.1 : 0;
        break;
      }
      case 'flower': {
        petalOpen = clamp(0.45 + 0.42 * Math.sin(t * 0.85) + (sp?.glowPulse ?? 0) * 0.22, 0.05, 1.0);
        bodyBob = Math.sin(t * 0.85) * 0.02;
        mouthOpen = 0;
        earTwitch = 0;
        break;
      }
      case 'galaxy': {
        bodyBob = Math.sin(t * 0.6) * 0.02;
        energyPulse = 0.55 + 0.35 * Math.sin(t * 1.8) + (sp?.glowPulse ?? 0) * 0.45;
        mouthOpen = 0;
        earTwitch = 0;
        break;
      }
      case 'planet': {
        bodyBob = Math.sin(t * 0.75) * 0.03;
        mouthOpen = 0;
        earTwitch = 0;
        break;
      }
      case 'flame': {
        flameFlicker =
          0.5 +
          0.32 * Math.sin(t * 9.5) +
          0.18 * Math.cos(t * 16.4 + 1.1) +
          speechBeat * 0.35;
        energyPulse = clamp(flameFlicker, 0.1, 1.6);
        mouthOpen = 0;
        earTwitch = 0;
        break;
      }
      case 'face': {
        headYaw = Math.sin(t * 0.52) * 0.14;
        headPitch = Math.sin(t * 0.78) * 0.05 + speechNod * 0.15;
        headRoll = Math.sin(t * 0.35) * 0.04 + listenTilt;
        earTwitch = 0;
        break;
      }
      case 'vehicle':
      case 'abstract':
      case 'atomic':
      default: {
        mouthOpen = 0;
        earTwitch = 0;
        break;
      }
    }

    return {
      time: t,
      breathPhase,
      headYaw,
      headPitch,
      headRoll,
      eyeBlink: clamp(eyeBlink, 0, 1),
      mouthOpen: clamp(mouthOpen, 0, 1),
      wingFlap: clamp(wingFlap, -1.3, 1.3),
      petalOpen: clamp(petalOpen, 0, 1),
      bodyBob,
      bodyBounce: clamp(bodyBounce, 0, 0.15),
      earTwitch,
      gestureArm: clamp(gestureArm, -0.6, 0.6),
      spiralSpin: this.spiralSpin,
      planetSpin: this.planetSpin,
      flameFlicker: clamp(flameFlicker, 0, 1.8),
      energyPulse: clamp(energyPulse, 0, 1.8),
    };
  }
}
