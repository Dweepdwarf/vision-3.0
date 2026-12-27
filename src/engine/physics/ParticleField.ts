import type { VortexFieldSpec, WindFieldSpec } from './ParticleTypes';

const GRAD3: ReadonlyArray<[number, number, number]> = [
  [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
  [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
  [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1],
];

// Deterministic permutation table (zero Math.random allocations)
const PERM = new Uint8Array(512);
(function initPerm() {
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let s = 0x51a79e3b;
  for (let i = 255; i > 0; i--) {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const j = ((t ^ (t >>> 14)) >>> 0) % (i + 1);
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
})();

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function gradDot(hash: number, x: number, y: number, z: number): number {
  const g = GRAD3[hash % 12];
  return g[0] * x + g[1] * y + g[2] * z;
}

/**
 * Smooth 3D Perlin gradient noise returning approximately [-1, 1].
 * Pure, deterministic, zero-allocation.
 */
export function gradientNoise3D(x: number, y: number, z: number): number {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  const fz = Math.floor(z);

  const X = fx & 255;
  const Y = fy & 255;
  const Z = fz & 255;

  const rx = x - fx;
  const ry = y - fy;
  const rz = z - fz;

  const u = fade(rx);
  const v = fade(ry);
  const w = fade(rz);

  const A = PERM[X] + Y;
  const AA = PERM[A] + Z;
  const AB = PERM[A + 1] + Z;
  const B = PERM[X + 1] + Y;
  const BA = PERM[B] + Z;
  const BB = PERM[B + 1] + Z;

  return lerp(
    lerp(
      lerp(gradDot(PERM[AA], rx, ry, rz), gradDot(PERM[BA], rx - 1, ry, rz), u),
      lerp(gradDot(PERM[AB], rx, ry - 1, rz), gradDot(PERM[BB], rx - 1, ry - 1, rz), u),
      v,
    ),
    lerp(
      lerp(gradDot(PERM[AA + 1], rx, ry, rz - 1), gradDot(PERM[BA + 1], rx - 1, ry, rz - 1), u),
      lerp(gradDot(PERM[AB + 1], rx, ry - 1, rz - 1), gradDot(PERM[BB + 1], rx - 1, ry - 1, rz - 1), u),
      v,
    ),
    w,
  );
}

/**
 * Divergence-free 3D curl noise via central finite differences of a 3-component
 * vector potential field psi = (N(p + o0), N(p + o1), N(p + o2)).
 * Guaranteed ∇ · curl(psi) ≈ 0 so particles swirl organically without clumping
 * or jittering independently. Writes directly into `out[outOffset..+2]`.
 */
export function sampleCurlNoise3D(
  x: number,
  y: number,
  z: number,
  out: Float32Array,
  outOffset = 0,
  eps = 0.08,
): void {
  const inv2e = 1 / (2 * eps);

  // Offsets decorrelate the 3 scalar potential fields cleanly
  const o1x = 31.4, o1y = 17.9, o1z = 53.2;
  const o2x = 71.8, o2y = 43.1, o2z = 11.7;

  // d(psi_z)/dy - d(psi_y)/dz
  const dpz_dy =
    (gradientNoise3D(x + o2x, y + eps + o2y, z + o2z) -
      gradientNoise3D(x + o2x, y - eps + o2y, z + o2z)) *
    inv2e;
  const dpy_dz =
    (gradientNoise3D(x + o1x, y + o1y, z + eps + o1z) -
      gradientNoise3D(x + o1x, y + o1y, z - eps + o1z)) *
    inv2e;

  // d(psi_x)/dz - d(psi_z)/dx
  const dpx_dz =
    (gradientNoise3D(x, y, z + eps) - gradientNoise3D(x, y, z - eps)) * inv2e;
  const dpz_dx =
    (gradientNoise3D(x + eps + o2x, y + o2y, z + o2z) -
      gradientNoise3D(x - eps + o2x, y + o2y, z + o2z)) *
    inv2e;

  // d(psi_y)/dx - d(psi_x)/dy
  const dpy_dx =
    (gradientNoise3D(x + eps + o1x, y + o1y, z + o1z) -
      gradientNoise3D(x - eps + o1x, y + o1y, z + o1z)) *
    inv2e;
  const dpx_dy =
    (gradientNoise3D(x, y + eps, z) - gradientNoise3D(x, y - eps, z)) * inv2e;

  out[outOffset] = dpz_dy - dpy_dz;
  out[outOffset + 1] = dpx_dz - dpz_dx;
  out[outOffset + 2] = dpy_dx - dpx_dy;
}

/**
 * Multi-scale atmospheric turbulence, drifting wind field, and interacting
 * expanding/contracting vortex controller — strictly zero-allocation per query.
 */
export class ParticleFieldController {
  public wind: WindFieldSpec = {
    dirX: 0.85,
    dirY: 0.14,
    dirZ: 0.32,
    baseStrength: 0.08,
    gustStrength: 0.12,
    gustFrequency: 0.19,
    spatialScale: 0.28,
  };

  public vortices: VortexFieldSpec[] = [];
  private tmpCurl = new Float32Array(3);
  private fieldTime = 0;

  constructor(vortexCount = 3) {
    this.setVortexCount(vortexCount);
  }

  public setVortexCount(count: number): void {
    const safe = Math.max(0, Math.min(4, Math.floor(count)));
    const presets: VortexFieldSpec[] = [
      { x: 0, y: 0.2, z: 0, axisX: 0.18, axisY: 0.96, axisZ: 0.2, radius: 3.4, strength: 0.34, inwardPull: 0.04, speed: 0.24, phase: 0.0 },
      { x: -1.8, y: 0.65, z: -0.7, axisX: -0.45, axisY: 0.82, axisZ: 0.35, radius: 2.3, strength: -0.24, inwardPull: -0.02, speed: 0.31, phase: 1.7 },
      { x: 1.9, y: -0.35, z: 0.55, axisX: 0.32, axisY: 0.78, axisZ: -0.52, radius: 2.45, strength: 0.26, inwardPull: 0.03, speed: 0.27, phase: 3.4 },
      { x: 0.2, y: 1.45, z: -1.6, axisX: 0.55, axisY: 0.72, axisZ: 0.42, radius: 2.8, strength: -0.2, inwardPull: 0.015, speed: 0.21, phase: 5.1 },
    ];
    this.vortices = presets.slice(0, safe).map((v) => ({ ...v }));
  }

  /** Smoothly evolves wind gusts, moving turbulence sources, and breathing vortex radii. */
  public update(dtSec: number, windScale = 1.0, vortexScale = 1.0): void {
    this.fieldTime += dtSec;
    const t = this.fieldTime;

    // Gradually drifting wind direction (never snappy random changes)
    const wAngle = t * 0.11 + Math.sin(t * 0.07) * 0.65;
    this.wind.dirX = Math.cos(wAngle) * 0.92;
    this.wind.dirY = 0.08 + Math.sin(t * 0.17) * 0.14;
    this.wind.dirZ = Math.sin(wAngle) * 0.58;
    const mag = Math.hypot(this.wind.dirX, this.wind.dirY, this.wind.dirZ) || 1;
    this.wind.dirX /= mag;
    this.wind.dirY /= mag;
    this.wind.dirZ /= mag;

    this.wind.baseStrength = (0.055 + 0.035 * Math.sin(t * 0.13)) * windScale;
    this.wind.gustStrength = (0.085 + 0.065 * Math.pow(0.5 + 0.5 * Math.sin(t * this.wind.gustFrequency), 2.2)) * windScale;

    for (let i = 0; i < this.vortices.length; i++) {
      const v = this.vortices[i];
      if (i === 0) {
        // Primary core vortex gently drifts around the sphere center
        v.x = Math.sin(t * 0.18) * 0.42;
        v.y = 0.2 + Math.cos(t * 0.15) * 0.28;
        v.z = Math.sin(t * 0.13 + 1.1) * 0.35;
        v.radius = 3.2 + Math.sin(t * 0.29) * 0.65;
        v.strength = (0.28 + 0.1 * Math.sin(t * 0.22)) * vortexScale;
        v.inwardPull = 0.03 + 0.045 * Math.sin(t * 0.31);
      } else {
        const orbitA = t * v.speed + v.phase;
        const rOrbit = 1.65 + (i % 2) * 0.55;
        v.x = Math.cos(orbitA) * rOrbit;
        v.y = Math.sin(orbitA * 0.8 + i) * 1.15;
        v.z = Math.sin(orbitA) * rOrbit * 0.72;
        v.radius = 2.0 + Math.sin(t * 0.4 + v.phase) * 0.55;
        v.strength = ((i % 2 === 1 ? -1 : 1) * (0.22 + 0.08 * Math.cos(t * 0.27 + v.phase))) * vortexScale;
        v.inwardPull = 0.035 * Math.sin(t * 0.35 + v.phase);
      }
    }
  }

  /**
   * Samples 3-scale divergence-free curl turbulence:
   * - LARGE: broad atmospheric currents
   * - MEDIUM: organic eddies within particle clouds
   * - SMALL: delicate micro-motion
   */
  public sampleTurbulence(
    x: number,
    y: number,
    z: number,
    largeAmp: number,
    mediumAmp: number,
    smallAmp: number,
    octaves: 1 | 2 | 3,
    out: Float32Array,
    offset = 0,
  ): void {
    const t = this.fieldTime;
    // Scale 1: Large broad atmospheric currents
    sampleCurlNoise3D(x * 0.22 + t * 0.045, y * 0.22 - t * 0.028, z * 0.22 + t * 0.032, this.tmpCurl, 0, 0.1);
    let tx = this.tmpCurl[0] * largeAmp;
    let ty = this.tmpCurl[1] * largeAmp;
    let tz = this.tmpCurl[2] * largeAmp;

    if (octaves >= 2 && mediumAmp > 0.0001) {
      // Scale 2: Medium coherent swirling eddies
      sampleCurlNoise3D(x * 0.62 - t * 0.095, y * 0.62 + t * 0.072, z * 0.62 - t * 0.068, this.tmpCurl, 0, 0.09);
      tx += this.tmpCurl[0] * mediumAmp;
      ty += this.tmpCurl[1] * mediumAmp;
      tz += this.tmpCurl[2] * mediumAmp;
    }

    if (octaves >= 3 && smallAmp > 0.0001) {
      // Scale 3: Fine delicate atmospheric variation
      sampleCurlNoise3D(x * 1.48 + t * 0.18, y * 1.48 - t * 0.15, z * 1.48 + t * 0.16, this.tmpCurl, 0, 0.08);
      tx += this.tmpCurl[0] * smallAmp;
      ty += this.tmpCurl[1] * smallAmp;
      tz += this.tmpCurl[2] * smallAmp;
    }

    out[offset] = tx;
    out[offset + 1] = ty;
    out[offset + 2] = tz;
  }

  /** Samples spatially varying wind force with smooth moving gusts. */
  public sampleWind(x: number, y: number, z: number, out: Float32Array, offset = 0): void {
    const t = this.fieldTime;
    const s = this.wind.spatialScale;
    const spatial = 0.5 + 0.5 * gradientNoise3D(x * s - t * 0.24, y * s + t * 0.08, z * s - t * 0.18);
    const gust = this.wind.baseStrength + this.wind.gustStrength * spatial * spatial;
    out[offset] = this.wind.dirX * gust;
    out[offset + 1] = this.wind.dirY * gust;
    out[offset + 2] = this.wind.dirZ * gust;
  }

  /** Accumulates tangential swirl + expanding/contracting radial force from all interacting vortices. */
  public accumulateVortices(x: number, y: number, z: number, out: Float32Array, offset = 0): void {
    let fx = 0;
    let fy = 0;
    let fz = 0;
    for (let i = 0; i < this.vortices.length; i++) {
      const v = this.vortices[i];
      const dx = x - v.x;
      const dy = y - v.y;
      const dz = z - v.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      const rSq = v.radius * v.radius;
      if (distSq > rSq * 2.2 || distSq < 0.0004) continue;

      const dist = Math.sqrt(distSq);
      // Smooth Gaussian falloff so particles curve gently entering/exiting vortex zones
      const falloff = Math.exp(-distSq / (rSq * 0.65));

      // Project onto plane perpendicular to vortex axis via cross(axis, d)
      const cx = v.axisY * dz - v.axisZ * dy;
      const cy = v.axisZ * dx - v.axisX * dz;
      const cz = v.axisX * dy - v.axisY * dx;
      const cLen = Math.hypot(cx, cy, cz) || 1;

      const swirlMag = (v.strength * falloff) / (0.35 + dist * 0.55);
      fx += (cx / cLen) * swirlMag;
      fy += (cy / cLen) * swirlMag;
      fz += (cz / cLen) * swirlMag;

      // Expanding (<0) or contracting (>0) radial breathing
      const pullMag = v.inwardPull * falloff;
      fx -= (dx / dist) * pullMag;
      fy -= (dy / dist) * pullMag;
      fz -= (dz / dist) * pullMag;
    }
    out[offset] += fx;
    out[offset + 1] += fy;
    out[offset + 2] += fz;
  }

  public getTime(): number {
    return this.fieldTime;
  }
}
