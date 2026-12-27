import type { Vec3, VisualObjectSpec } from './types';

export interface BuiltParticleCloud {
  positions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
  count: number;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  if (!Number.isFinite(n)) return [0.38, 0.65, 0.98];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function hash01(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function lerpColor(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function rotatePoint(p: Vec3, rot?: Vec3): Vec3 {
  if (!rot) return p;
  let [x, y, z] = p;
  const [rx, ry, rz] = rot;
  if (rx) {
    const c = Math.cos(rx);
    const s = Math.sin(rx);
    [y, z] = [y * c - z * s, y * s + z * c];
  }
  if (ry) {
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    [x, z] = [x * c + z * s, -x * s + z * c];
  }
  if (rz) {
    const c = Math.cos(rz);
    const s = Math.sin(rz);
    [x, y] = [x * c - y * s, x * s + y * c];
  }
  return [x, y, z];
}

/**
 * Generates dense, crisp, scientifically structured particle clouds for any
 * VisualObjectSpec using deterministic pseudo-random sampling so zero jitter occurs.
 */
export function buildObjectParticleCloud(obj: VisualObjectSpec, baseCount = 900): BuiltParticleCloud {
  const weight = obj.particleWeight ?? 1.0;
  const count = Math.max(80, Math.min(3600, Math.round(baseCount * weight)));
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);

  const primary = hexToRgb(obj.colorHex);
  const secondary = obj.secondaryColorHex ? hexToRgb(obj.secondaryColorHex) : primary;
  const [sx, sy, sz] = obj.scale;
  const [cx, cy, cz] = obj.position;

  for (let i = 0; i < count; i++) {
    const u = hash01(i * 3.1 + 1.7);
    const v = hash01(i * 7.3 + 4.2);
    const w = hash01(i * 11.9 + 9.1);
    let local: Vec3 = [0, 0, 0];
    let cMix = w * 0.45;
    let size = 0.042 + w * 0.025;

    switch (obj.shape) {
      case 'leaf': {
        // Stylized botanical leaf blade with crisp veins and midrib
        const t = u; // 0 base -> 1 tip
        const widthProfile = Math.sin(t * Math.PI) * Math.pow(1 - t * 0.25, 0.7);
        const side = v < 0.14 ? 0 : (v - 0.57) * 2.2;
        const isVein = i % 11 === 0;
        const x = (t - 0.5) * 2.2;
        const y = isVein
          ? (t - 0.5) * 0.15 + side * widthProfile * 0.65
          : side * widthProfile * 0.92;
        const z = (w - 0.5) * 0.18 + Math.sin(t * Math.PI) * 0.08 * (1 - Math.abs(side));
        local = [x * sx, y * sy, z * sz];
        cMix = isVein || Math.abs(side) < 0.08 ? 0.85 : 0.2 + t * 0.35;
        size = isVein ? 0.052 : 0.036 + w * 0.02;
        break;
      }
      case 'stem':
      case 'cylinder': {
        const theta = u * Math.PI * 2;
        const r = Math.sqrt(0.35 + 0.65 * w) * 0.35;
        const h = (v - 0.5) * 2.0;
        local = [Math.cos(theta) * r * sx, h * sy, Math.sin(theta) * r * sz];
        size = 0.036 + w * 0.018;
        break;
      }
      case 'roots': {
        // Branching downward root system
        const branch = i % 7;
        const t = u;
        const spreadAngle = (branch - 3) * 0.38 + Math.sin(t * 6.5 + branch) * 0.18;
        const x = Math.sin(spreadAngle) * t * 1.45 + (w - 0.5) * 0.08;
        const y = -t * 1.25;
        const z = Math.cos(branch * 1.7) * t * 0.38 + (v - 0.5) * 0.08;
        local = [x * sx, y * sy, z * sz];
        cMix = t * 0.7;
        size = 0.034 + (1 - t) * 0.022;
        break;
      }
      case 'sun': {
        // Bright glowing plasma core + soft corona
        const isCorona = w > 0.72;
        const r = isCorona ? 0.62 + (w - 0.72) * 1.9 : 0.58 * Math.cbrt(w / 0.72);
        const phi = Math.acos(2 * u - 1);
        const theta = v * Math.PI * 2;
        local = [
          r * Math.sin(phi) * Math.cos(theta) * sx,
          r * Math.cos(phi) * sy,
          r * Math.sin(phi) * Math.sin(theta) * sz,
        ];
        cMix = isCorona ? 0.85 : 0.15 + w * 0.4;
        size = isCorona ? 0.056 : 0.048 + w * 0.028;
        break;
      }
      case 'heart': {
        // Volumetric parametric anatomical-feeling heart contour
        const t = u * Math.PI * 2;
        const s = 0.68 + 0.32 * Math.sqrt(v);
        const hx = 16 * Math.pow(Math.sin(t), 3) / 17;
        const hy =
          (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17;
        const thickness = (1 - Math.abs(hx) * 0.35) * 0.46;
        const hz = (w - 0.5) * 2 * thickness * Math.sqrt(Math.max(0.05, 1 - s * 0.25));
        local = [hx * s * sx, hy * s * sy, hz * sz];
        cMix = hx > 0.05 ? 0.05 : 0.92; // subtly differentiate left/right halves
        size = 0.04 + w * 0.022;
        break;
      }
      case 'chamber':
      case 'ellipsoid':
      case 'sphere':
      case 'planet': {
        const phi = Math.acos(2 * u - 1);
        const theta = v * Math.PI * 2;
        const shellBias = obj.shape === 'planet' ? 0.86 + 0.14 * w : 0.72 + 0.28 * w;
        const r = Math.cbrt(shellBias) * 0.6;
        local = [
          r * Math.sin(phi) * Math.cos(theta) * sx,
          r * Math.cos(phi) * sy,
          r * Math.sin(phi) * Math.sin(theta) * sz,
        ];
        cMix = 0.2 + 0.5 * Math.abs(Math.cos(phi));
        size = obj.shape === 'planet' ? 0.046 + w * 0.022 : 0.04 + w * 0.02;
        break;
      }
      case 'nucleus': {
        // Tight cluster of alternating proton/neutron nucleons
        const nucleonIdx = i % 14;
        const nPhi = Math.acos(1 - (2 * (nucleonIdx + 0.5)) / 14);
        const nTheta = nucleonIdx * 2.39996;
        const nRad = nucleonIdx === 0 ? 0 : 0.28;
        const nx = nRad * Math.sin(nPhi) * Math.cos(nTheta);
        const ny = nRad * Math.cos(nPhi);
        const nz = nRad * Math.sin(nPhi) * Math.sin(nTheta);
        const jPhi = Math.acos(2 * u - 1);
        const jTheta = v * Math.PI * 2;
        const jr = 0.14 * Math.cbrt(w);
        local = [
          (nx + jr * Math.sin(jPhi) * Math.cos(jTheta)) * sx,
          (ny + jr * Math.cos(jPhi)) * sy,
          (nz + jr * Math.sin(jPhi) * Math.sin(jTheta)) * sz,
        ];
        cMix = nucleonIdx % 2 === 0 ? 0.05 : 0.95; // clearly distinguish protons & neutrons
        size = 0.045 + w * 0.018;
        break;
      }
      case 'electron_cloud': {
        // Quantized probability cloud (Gaussian shell + p-orbital lobes hint)
        const phi = Math.acos(2 * u - 1);
        const theta = v * Math.PI * 2;
        const radialBand = 0.72 + (w - 0.5) * 0.42 + Math.sin(phi * 2) * 0.08;
        local = [
          radialBand * Math.sin(phi) * Math.cos(theta) * sx,
          radialBand * Math.cos(phi) * sy,
          radialBand * Math.sin(phi) * Math.sin(theta) * sz,
        ];
        cMix = 0.3 + w * 0.55;
        size = 0.032 + w * 0.016;
        break;
      }
      case 'orbit_ring':
      case 'torus': {
        const theta = u * Math.PI * 2;
        const minor = v * Math.PI * 2;
        const tube = obj.shape === 'orbit_ring' ? 0.024 : 0.16;
        const r = 1.0 + Math.cos(minor) * tube * (0.5 + 0.5 * w);
        local = [
          Math.cos(theta) * r * sx,
          Math.sin(minor) * tube * sy,
          Math.sin(theta) * r * sz,
        ];
        size = obj.shape === 'orbit_ring' ? 0.03 : 0.038 + w * 0.018;
        break;
      }
      case 'molecule': {
        // Hexagonal / ring-like bonded molecular lattice
        const atoms = 6;
        const aIdx = i % atoms;
        const isBond = i % 5 === 0;
        const aAngle = (aIdx / atoms) * Math.PI * 2;
        const nextAngle = ((aIdx + 1) / atoms) * Math.PI * 2;
        if (isBond) {
          const ax = Math.cos(aAngle) * 0.65;
          const ay = Math.sin(aAngle) * 0.65;
          const bx = Math.cos(nextAngle) * 0.65;
          const by = Math.sin(nextAngle) * 0.65;
          local = [
            (ax + (bx - ax) * u) * sx,
            (ay + (by - ay) * u) * sy,
            (w - 0.5) * 0.06 * sz,
          ];
          cMix = 0.85;
          size = 0.03;
        } else {
          const ax = Math.cos(aAngle) * 0.65;
          const ay = Math.sin(aAngle) * 0.65;
          const phi = Math.acos(2 * u - 1);
          const theta = v * Math.PI * 2;
          const ar = 0.19 * Math.cbrt(w);
          local = [
            (ax + ar * Math.sin(phi) * Math.cos(theta)) * sx,
            (ay + ar * Math.cos(phi)) * sy,
            ar * Math.sin(phi) * Math.sin(theta) * sz,
          ];
          cMix = aIdx % 2 === 0 ? 0.1 : 0.65;
          size = 0.044 + w * 0.018;
        }
        break;
      }
      case 'plane': {
        // Clean coordinate grid plane
        const gridLines = 9;
        if (i % 2 === 0) {
          const row = Math.floor(u * gridLines) / (gridLines - 1) - 0.5;
          const x = (v - 0.5) * 2;
          local = [x * sx, (w - 0.5) * 0.015, row * 2 * sz];
        } else {
          const col = Math.floor(u * gridLines) / (gridLines - 1) - 0.5;
          const z = (v - 0.5) * 2;
          local = [col * 2 * sx, (w - 0.5) * 0.015, z * sz];
        }
        size = 0.028;
        break;
      }
      case 'axis': {
        // Crisp 1D axis line along local X
        const x = (u - 0.5) * 2.0;
        const tick = Math.abs(Math.sin(x * Math.PI * 4)) > 0.992 ? 0.09 : 0;
        local = [x * sx, (v - 0.5) * (0.02 + tick) * sy, (w - 0.5) * 0.02 * sz];
        size = 0.034;
        break;
      }
      case 'curve': {
        const pts = obj.curvePoints;
        if (pts && pts.length >= 2) {
          const segF = u * (pts.length - 1);
          const idx0 = Math.min(pts.length - 2, Math.floor(segF));
          const frac = segF - idx0;
          const p0 = pts[idx0];
          const p1 = pts[idx0 + 1];
          local = [
            (p0[0] + (p1[0] - p0[0]) * frac + (v - 0.5) * 0.035) * sx,
            (p0[1] + (p1[1] - p0[1]) * frac + (w - 0.5) * 0.035) * sy,
            (p0[2] + (p1[2] - p0[2]) * frac) * sz,
          ];
        } else {
          // Default parabola y = x^2 - 0.6
          const x = (u - 0.5) * 2.0;
          const y = x * x * 1.15 - 0.55;
          local = [x * sx, (y + (v - 0.5) * 0.03) * sy, (w - 0.5) * 0.03 * sz];
        }
        size = 0.044 + w * 0.014;
        break;
      }
      case 'layer': {
        // Neural network vertical layer of interconnected nodes
        const nodes = 5;
        const nIdx = i % nodes;
        const ny = (nIdx / (nodes - 1) - 0.5) * 1.85;
        const phi = Math.acos(2 * u - 1);
        const theta = v * Math.PI * 2;
        const r = 0.14 * Math.cbrt(w);
        local = [
          r * Math.sin(phi) * Math.cos(theta) * sx,
          (ny + r * Math.cos(phi)) * sy,
          r * Math.sin(phi) * Math.sin(theta) * sz,
        ];
        cMix = nIdx / nodes;
        size = 0.044 + w * 0.018;
        break;
      }
      case 'node': {
        const phi = Math.acos(2 * u - 1);
        const theta = v * Math.PI * 2;
        const r = 0.34 * Math.cbrt(0.4 + 0.6 * w);
        local = [
          r * Math.sin(phi) * Math.cos(theta) * sx,
          r * Math.cos(phi) * sy,
          r * Math.sin(phi) * Math.sin(theta) * sz,
        ];
        size = 0.046 + w * 0.02;
        break;
      }
      case 'wave': {
        const x = (u - 0.5) * 2.4;
        const z = (v - 0.5) * 0.8;
        const y = Math.sin(x * 3.4) * 0.38;
        local = [x * sx, (y + (w - 0.5) * 0.04) * sy, z * sz];
        size = 0.038 + w * 0.018;
        break;
      }
      case 'cloud': {
        const rx = (u - 0.5) * 1.6;
        const ry = (v - 0.5) * 0.8;
        const rz = (w - 0.5) * 0.9;
        const radial = Math.sqrt(rx * rx + ry * ry + rz * rz);
        const shrink = radial > 0.78 ? 0.78 / radial : 1;
        local = [rx * shrink * sx, ry * shrink * sy, rz * shrink * sz];
        size = 0.042 + w * 0.02;
        break;
      }
      case 'cone': {
        const h = u;
        const r = (1 - h) * 0.65;
        const theta = v * Math.PI * 2;
        local = [Math.cos(theta) * r * sx, (h - 0.5) * 1.5 * sy, Math.sin(theta) * r * sz];
        size = 0.038 + w * 0.018;
        break;
      }
      case 'box':
      default: {
        local = [(u - 0.5) * 1.3 * sx, (v - 0.5) * 1.3 * sy, (w - 0.5) * 1.3 * sz];
        size = 0.038 + w * 0.018;
        break;
      }
    }

    const rotated = rotatePoint(local, obj.rotation);
    positions[i * 3] = rotated[0] + cx;
    positions[i * 3 + 1] = rotated[1] + cy;
    positions[i * 3 + 2] = rotated[2] + cz;

    const rgb = lerpColor(primary, secondary, cMix);
    colors[i * 3] = Math.min(1, rgb[0] * (0.82 + 0.35 * (obj.glow ?? 0.6)));
    colors[i * 3 + 1] = Math.min(1, rgb[1] * (0.82 + 0.35 * (obj.glow ?? 0.6)));
    colors[i * 3 + 2] = Math.min(1, rgb[2] * (0.82 + 0.35 * (obj.glow ?? 0.6)));
    sizes[i] = size;
  }

  return { positions, colors, sizes, count };
}
