import type { ParticleTargetCloud } from '../morphology/types';
import { ColourDistributionEngine } from './ColourDistributionEngine';
import type { ColourAlchemyResult } from './types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface CompactParticleBuffers {
  count: number;
  positions: Float32Array; // count * 3 (12B/particle)
  colorsRgb: Uint8Array; // count * 3 normalized (3B/particle)
  meta: Uint8Array; // count * 4 normalized: [seed, layer/3, size/2.5, cluster] (4B/particle)
  seeds: Float32Array; // CPU view cache for fast colour distribution (only kept on CPU, not uploaded)
  layers: Float32Array; // CPU view cache for layer (0..3)
  morphPositions: Float32Array; // count * 3 (12B/particle)
  morphColorsRgb: Uint8Array; // count * 3 normalized (3B/particle)
  morphMeta: Uint8Array; // count * 2 normalized: [colorBlend, partId/24] (2B/particle)
  totalGpuBytes: number;
}

/**
 * Generates compact, zero-GC typed-array buffers for up to 1,000,000 actual
 * GPU particles with rich layered atomic geometry:
 * - Layer 0 (16%): Luminous inner atomic nucleus core & harmonic filaments
 * - Layer 1 (46%): Crisp spherical membrane shell with density clusters & equator belt
 * - Layer 2 (26%): Swirling corona / orbital lobes with volumetric depth
 * - Layer 3 (12%): Ambient outer cosmic field
 *
 * Total GPU memory per particle:
 * - Base atomic body: 19 bytes/particle (~19 MB for 1,000,000 particles)
 * - Morph target overlay: 17 bytes/particle (~17 MB for 1,000,000 particles)
 * - Combined: ~36 MB for 1,000,000 fully morphable particles!
 */
export class ParticleUniverseEngine {
  public readonly distributor = new ColourDistributionEngine();

  public buildBuffers(
    count: number,
    initialAlchemy: ColourAlchemyResult,
    includeMorphBuffers = true,
  ): CompactParticleBuffers {
    const safeCount = Math.max(1000, Math.min(1_000_000, Math.floor(count)));
    const rng = mulberry32(0x51a72026);

    const positions = new Float32Array(safeCount * 3);
    const colorsRgb = new Uint8Array(safeCount * 3);
    const meta = new Uint8Array(safeCount * 4);
    const seeds = new Float32Array(safeCount);
    const layers = new Float32Array(safeCount);

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const coreEnd = Math.floor(safeCount * 0.16);
    const shellEnd = Math.floor(safeCount * 0.62);
    const coronaEnd = Math.floor(safeCount * 0.88);
    const shellCount = Math.max(1, shellEnd - coreEnd);

    for (let i = 0; i < safeCount; i++) {
      const i3 = i * 3;
      const i4 = i * 4;
      const seed = rng();
      seeds[i] = seed;

      let x = 0;
      let y = 0;
      let z = 0;
      let layer = 1;
      let sizeNorm = 0.45;
      let cluster = 0.5;

      if (i < coreEnd) {
        // Layer 0: Dense vibrant atomic nucleus with radial falloff & twin orbital knots
        layer = 0;
        const u = rng();
        const theta = u * Math.PI * 2;
        const cosPhi = 2 * rng() - 1;
        const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
        // Concentrate softly near r=0.22..0.68 with crisp bright center
        const r = Math.pow(rng(), 0.58) * 0.78 + 0.06;
        // Subtle triaxial harmonic knot structure inside core
        const knot = 1 + 0.14 * Math.sin(theta * 3) * Math.cos(cosPhi * Math.PI * 2);
        x = sinPhi * Math.cos(theta) * r * knot;
        y = cosPhi * r * knot;
        z = sinPhi * Math.sin(theta) * r * knot;
        sizeNorm = 0.34 + Math.pow(rng(), 1.8) * 0.44;
        cluster = 0.5 + 0.5 * Math.sin(theta * 2 + cosPhi * 3.0);
      } else if (i < shellEnd) {
        // Layer 1: Razor-crisp primary spherical membrane using Fibonacci spiral + organic clusters
        layer = 1;
        const localIdx = i - coreEnd;
        const t = (localIdx + 0.5) / shellCount;
        const yUnit = 1 - 2 * t;
        const radiusAtY = Math.sqrt(Math.max(0, 1 - yUnit * yUnit));
        const theta = goldenAngle * localIdx + (rng() - 0.5) * 0.09;
        // Sculpted membrane relief: tight crisp surface + subtle equatorial ridge & cluster lobes
        const eqBand = Math.exp(-yUnit * yUnit * 8.0);
        const clusterWave =
          Math.sin(theta * 3.0 + yUnit * 4.0) * Math.cos(theta * 2.0 - yUnit * 3.2);
        const r = 1.46 + clusterWave * 0.045 + eqBand * 0.03 + (rng() - 0.5) * 0.09;
        x = Math.cos(theta) * radiusAtY * r;
        y = yUnit * r;
        z = Math.sin(theta) * radiusAtY * r;
        // Distinct mix of crisp bright pearls and fine micro-particles for atomic depth
        const brightPearl = rng() > 0.9;
        sizeNorm = brightPearl ? 0.62 + rng() * 0.36 : 0.24 + Math.pow(rng(), 1.6) * 0.36;
        cluster = 0.5 + 0.5 * clusterWave;
      } else if (i < coronaEnd) {
        // Layer 2: Swirling volumetric corona & energy lobes outside the membrane
        layer = 2;
        const theta = rng() * Math.PI * 2;
        const band = (rng() - 0.5) * 2;
        // Biased slightly toward dynamic inclined orbital planes
        const inclined = rng() > 0.45;
        const yUnit = inclined ? band * 0.58 : band * 0.96;
        const sinPhi = Math.sqrt(Math.max(0, 1 - yUnit * yUnit));
        const r = 1.54 + Math.pow(rng(), 0.72) * 0.76;
        x = Math.cos(theta) * sinPhi * r;
        y = yUnit * r;
        z = Math.sin(theta) * sinPhi * r;
        sizeNorm = 0.2 + Math.pow(rng(), 2.0) * 0.42;
        cluster = 0.5 + 0.5 * Math.sin(theta * 2.0 - yUnit * 5.0);
      } else {
        // Layer 3: Wide ambient cosmic field for living scale & atmosphere
        layer = 3;
        const theta = rng() * Math.PI * 2;
        const cosPhi = 2 * rng() - 1;
        const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
        const r = 2.15 + Math.pow(rng(), 0.68) * 1.95;
        x = Math.cos(theta) * sinPhi * r;
        y = cosPhi * r * 0.85;
        z = Math.sin(theta) * sinPhi * r;
        sizeNorm = 0.16 + Math.pow(rng(), 2.3) * 0.34;
        cluster = rng();
      }

      positions[i3] = x;
      positions[i3 + 1] = y;
      positions[i3 + 2] = z;
      layers[i] = layer;

      meta[i4] = Math.max(0, Math.min(255, Math.round(seed * 255)));
      meta[i4 + 1] = Math.max(0, Math.min(255, Math.round((layer / 3) * 255)));
      meta[i4 + 2] = Math.max(0, Math.min(255, Math.round(sizeNorm * 255)));
      meta[i4 + 3] = Math.max(0, Math.min(255, Math.round(cluster * 255)));
    }

    this.distributor.writeParticleColorsUint8({
      targetRgb: colorsRgb,
      positions,
      seeds,
      layers,
      count: safeCount,
      alchemy: initialAlchemy,
      force: true,
    });

    const morphLen = includeMorphBuffers ? safeCount : 0;
    const morphPositions = includeMorphBuffers ? new Float32Array(positions) : new Float32Array(0);
    const morphColorsRgb = includeMorphBuffers ? new Uint8Array(colorsRgb) : new Uint8Array(0);
    const morphMeta = includeMorphBuffers ? new Uint8Array(morphLen * 2) : new Uint8Array(0);

    const totalGpuBytes =
      positions.byteLength +
      colorsRgb.byteLength +
      meta.byteLength +
      morphPositions.byteLength +
      morphColorsRgb.byteLength +
      morphMeta.byteLength;

    return {
      count: safeCount,
      positions,
      colorsRgb,
      meta,
      seeds,
      layers,
      morphPositions,
      morphColorsRgb,
      morphMeta,
      totalGpuBytes,
    };
  }

  /**
   * Maps any ParticleTargetCloud (e.g. panda, tiger, dragon, flower, galaxy) into
   * the compact GPU morph buffers so EVERY rendered particle (up to 1M) forms a
   * crisp, recognizable silhouette without stalling CPU on high counts.
   */
  public applyMorphCloud(
    buffers: CompactParticleBuffers,
    cloud: ParticleTargetCloud,
    fromCloudIsAtomic: boolean,
  ): void {
    const count = buffers.count;
    if (buffers.morphPositions.length !== count * 3) return;

    if (fromCloudIsAtomic) {
      buffers.morphPositions.set(buffers.positions);
      buffers.morphColorsRgb.set(buffers.colorsRgb);
      buffers.morphMeta.fill(0);
      return;
    }

    const srcCount = Math.max(1, cloud.particleCount);
    const srcPos = cloud.positions;
    const srcCol = cloud.colors;
    const srcBlend = cloud.colorBlend;
    const srcPart = cloud.partIds;

    // Tiny deterministic jitter only when multiple rendered particles share one sample
    const repeatFactor = count / srcCount;
    const jitterAmp = repeatFactor > 1.25 ? Math.min(0.022, 0.008 * Math.log2(repeatFactor + 1)) : 0;

    for (let i = 0; i < count; i++) {
      const si = i < srcCount ? i : (i * 2654435761) % srcCount;
      const i3 = i * 3;
      const s3 = si * 3;
      const i2 = i * 2;

      let jx = 0;
      let jy = 0;
      let jz = 0;
      if (jitterAmp > 0 && i >= srcCount) {
        const s = buffers.seeds[i];
        jx = Math.sin(i * 12.9898 + s * 6.2831) * jitterAmp;
        jy = Math.cos(i * 78.233 + s * 9.4247) * jitterAmp;
        jz = Math.sin(i * 39.3468 - s * 5.123) * jitterAmp;
      }

      buffers.morphPositions[i3] = srcPos[s3] + jx;
      buffers.morphPositions[i3 + 1] = srcPos[s3 + 1] + jy;
      buffers.morphPositions[i3 + 2] = srcPos[s3 + 2] + jz;

      buffers.morphColorsRgb[i3] = Math.max(0, Math.min(255, Math.round(srcCol[s3] * 255)));
      buffers.morphColorsRgb[i3 + 1] = Math.max(0, Math.min(255, Math.round(srcCol[s3 + 1] * 255)));
      buffers.morphColorsRgb[i3 + 2] = Math.max(0, Math.min(255, Math.round(srcCol[s3 + 2] * 255)));

      buffers.morphMeta[i2] = Math.max(0, Math.min(255, Math.round(srcBlend[si] * 255)));
      buffers.morphMeta[i2 + 1] = Math.max(0, Math.min(255, Math.round((srcPart[si] / 24) * 255)));
    }
  }
}
