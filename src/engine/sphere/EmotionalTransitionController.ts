import { hexToOklch, lerpOklch, oklchToHex, oklchToRgbFloat } from './oklch';
import type { ColourAlchemyResult, OKLCH, RGBFloat } from './types';

function damp(cur: number, target: number, rate: number, dt: number): number {
  const alpha = 1 - Math.exp(-Math.max(0.1, rate) * Math.max(0, dt));
  return cur + (target - cur) * alpha;
}

/**
 * Interruptible, composable transition controller operating in perceptual OKLCH
 * space so interrupting mid-transition redirects smoothly without hue flicker
 * or engine restart.
 */
export class EmotionalTransitionController {
  private curDom: OKLCH;
  private curSec: OKLCH;
  private curAcc: OKLCH;
  private curHigh: OKLCH;
  private curDeep: OKLCH;

  private curStop0: OKLCH;
  private curStop1: OKLCH;
  private curStop2: OKLCH;
  private curStop3: OKLCH;

  private curIridescence = 0.25;
  private curWaveShift = 0.4;
  private curBrightness = 1.1;
  private transitioning = false;

  constructor(initial: ColourAlchemyResult) {
    this.curDom = { ...initial.dominantOklch };
    this.curSec = { ...initial.secondaryOklch };
    this.curAcc = { ...initial.accentOklch };
    this.curHigh = hexToOklch(initial.highlightHex);
    this.curDeep = hexToOklch(initial.deepHex);

    this.curStop0 = hexToOklch(initial.multiStops[0]?.hex ?? initial.dominantHex);
    this.curStop1 = hexToOklch(initial.multiStops[1]?.hex ?? initial.secondaryHex);
    this.curStop2 = hexToOklch(initial.multiStops[2]?.hex ?? initial.accentHex);
    this.curStop3 = hexToOklch(initial.multiStops[3]?.hex ?? initial.highlightHex);
    this.curIridescence = initial.iridescence;
    this.curWaveShift = initial.waveColourShift;
    this.curBrightness = initial.brightness;
  }

  public isTransitioning(): boolean {
    return this.transitioning;
  }

  public snapTo(target: ColourAlchemyResult): void {
    this.curDom = { ...target.dominantOklch };
    this.curSec = { ...target.secondaryOklch };
    this.curAcc = { ...target.accentOklch };
    this.curHigh = hexToOklch(target.highlightHex);
    this.curDeep = hexToOklch(target.deepHex);
    this.curStop0 = hexToOklch(target.multiStops[0]?.hex ?? target.dominantHex);
    this.curStop1 = hexToOklch(target.multiStops[1]?.hex ?? target.secondaryHex);
    this.curStop2 = hexToOklch(target.multiStops[2]?.hex ?? target.accentHex);
    this.curStop3 = hexToOklch(target.multiStops[3]?.hex ?? target.highlightHex);
    this.curIridescence = target.iridescence;
    this.curWaveShift = target.waveColourShift;
    this.curBrightness = target.brightness;
    this.transitioning = false;
  }

  /**
   * Advances smooth single-stage OKLCH interpolation (NO double-damping!).
   * Returns a live ColourAlchemyResult plus linear/sRGB stop floats for shaders.
   */
  public step(
    target: ColourAlchemyResult,
    dtSec: number,
    rateOverride?: number,
  ): ColourAlchemyResult & {
    stopRgb: [RGBFloat, RGBFloat, RGBFloat, RGBFloat];
    highlightRgb: RGBFloat;
    deepRgb: RGBFloat;
  } {
    const dt = Math.min(0.1, Math.max(0.001, dtSec));
    const speed = Math.max(0.6, rateOverride ?? target.transitionSpeed * 1.45);
    const alpha = 1 - Math.exp(-speed * dt);

    const tHigh = hexToOklch(target.highlightHex);
    const tDeep = hexToOklch(target.deepHex);
    const t0 = hexToOklch(target.multiStops[0]?.hex ?? target.dominantHex);
    const t1 = hexToOklch(target.multiStops[1]?.hex ?? target.secondaryHex);
    const t2 = hexToOklch(target.multiStops[2]?.hex ?? target.accentHex);
    const t3 = hexToOklch(target.multiStops[3]?.hex ?? target.highlightHex);

    this.curDom = lerpOklch(this.curDom, target.dominantOklch, alpha);
    this.curSec = lerpOklch(this.curSec, target.secondaryOklch, alpha);
    this.curAcc = lerpOklch(this.curAcc, target.accentOklch, alpha);
    this.curHigh = lerpOklch(this.curHigh, tHigh, alpha);
    this.curDeep = lerpOklch(this.curDeep, tDeep, alpha);

    this.curStop0 = lerpOklch(this.curStop0, t0, alpha);
    this.curStop1 = lerpOklch(this.curStop1, t1, alpha);
    this.curStop2 = lerpOklch(this.curStop2, t2, alpha);
    this.curStop3 = lerpOklch(this.curStop3, t3, alpha);

    this.curIridescence = damp(this.curIridescence, target.iridescence, speed, dt);
    this.curWaveShift = damp(this.curWaveShift, target.waveColourShift, speed, dt);
    this.curBrightness = damp(this.curBrightness, target.brightness, speed, dt);

    const hueDiff = Math.abs(((target.dominantOklch.h - this.curDom.h + 540) % 360) - 180);
    const chromaDiff = Math.abs(target.dominantOklch.c - this.curDom.c);
    const lightDiff = Math.abs(target.dominantOklch.l - this.curDom.l);
    this.transitioning = hueDiff > 2.0 || chromaDiff > 0.012 || lightDiff > 0.015;

    const rgb0 = oklchToRgbFloat(this.curStop0);
    const rgb1 = oklchToRgbFloat(this.curStop1);
    const rgb2 = oklchToRgbFloat(this.curStop2);
    const rgb3 = oklchToRgbFloat(this.curStop3);
    const highRgb = oklchToRgbFloat(this.curHigh);
    const deepRgb = oklchToRgbFloat(this.curDeep);

    const domHex = oklchToHex(this.curDom);
    const secHex = oklchToHex(this.curSec);
    const accHex = oklchToHex(this.curAcc);
    const highHex = oklchToHex(this.curHigh);
    const deepHex = oklchToHex(this.curDeep);

    return {
      ...target,
      dominantHex: domHex,
      secondaryHex: secHex,
      accentHex: accHex,
      highlightHex: highHex,
      deepHex,
      coreHex: highHex,
      orbitalHex: oklchToHex(lerpOklch(this.curDom, this.curAcc, 0.32)),
      waveHex: secHex,
      disintegrationHex: oklchToHex(lerpOklch(this.curSec, this.curHigh, 0.28)),
      dominantOklch: { ...this.curDom },
      secondaryOklch: { ...this.curSec },
      accentOklch: { ...this.curAcc },
      brightness: this.curBrightness,
      iridescence: this.curIridescence,
      waveColourShift: this.curWaveShift,
      multiStops: [
        { rasa: target.multiStops[0]?.rasa ?? 'identity', hex: oklchToHex(this.curStop0), rgb: rgb0, weight: target.multiStops[0]?.weight ?? 0.45 },
        { rasa: target.multiStops[1]?.rasa ?? 'identity', hex: oklchToHex(this.curStop1), rgb: rgb1, weight: target.multiStops[1]?.weight ?? 0.28 },
        { rasa: target.multiStops[2]?.rasa ?? 'identity', hex: oklchToHex(this.curStop2), rgb: rgb2, weight: target.multiStops[2]?.weight ?? 0.17 },
        { rasa: target.multiStops[3]?.rasa ?? 'identity', hex: oklchToHex(this.curStop3), rgb: rgb3, weight: target.multiStops[3]?.weight ?? 0.1 },
      ],
      stopRgb: [rgb0, rgb1, rgb2, rgb3],
      highlightRgb: highRgb,
      deepRgb,
    };
  }
}
