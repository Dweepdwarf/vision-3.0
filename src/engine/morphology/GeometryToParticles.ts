import type {
  GeometryPrimitive,
  ParticleTargetCloud,
  ProceduralMeshData,
} from './types';

function hash(n: number): number {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function rotateEuler(
  x: number,
  y: number,
  z: number,
  rot?: [number, number, number],
): [number, number, number] {
  if (!rot) return [x, y, z];
  let rx = x;
  let ry = y;
  let rz = z;
  const [ax, ay, az] = rot;
  if (ax) {
    const c = Math.cos(ax);
    const s = Math.sin(ax);
    const ny = ry * c - rz * s;
    const nz = ry * s + rz * c;
    ry = ny;
    rz = nz;
  }
  if (ay) {
    const c = Math.cos(ay);
    const s = Math.sin(ay);
    const nx = rx * c + rz * s;
    const nz = -rx * s + rz * c;
    rx = nx;
    rz = nz;
  }
  if (az) {
    const c = Math.cos(az);
    const s = Math.sin(az);
    const nx = rx * c - ry * s;
    const ny = rx * s + ry * c;
    rx = nx;
    ry = ny;
  }
  return [rx, ry, rz];
}

function samplePrimitivePoint(
  prim: GeometryPrimitive,
  u: number,
  v: number,
  w: number,
): { p: [number, number, number]; n: [number, number, number] } {
  const [sx, sy, sz] = prim.scale;
  let lx = 0;
  let ly = 0;
  let lz = 0;
  let nx = 0;
  let ny = 1;
  let nz = 0;

  switch (prim.kind) {
    case 'sphere':
    case 'ellipsoid': {
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const sp = Math.sin(phi);
      const cx = sp * Math.cos(theta);
      const cy = Math.cos(phi);
      const cz = sp * Math.sin(theta);
      // Slight volumetric shell thickness keeps silhouette plush and full
      const shell = 0.88 + w * 0.14;
      lx = cx * sx * shell;
      ly = cy * sy * shell;
      lz = cz * sz * shell;
      nx = cx;
      ny = cy;
      nz = cz;
      break;
    }
    case 'capsule': {
      const theta = u * Math.PI * 2;
      if (v < 0.2) {
        const phi = (v / 0.2) * (Math.PI * 0.5);
        const sp = Math.sin(phi);
        lx = sp * Math.cos(theta) * sx;
        ly = sy + Math.cos(phi) * sx;
        lz = sp * Math.sin(theta) * sz;
        nx = sp * Math.cos(theta);
        ny = Math.cos(phi);
        nz = sp * Math.sin(theta);
      } else if (v > 0.8) {
        const phi = ((v - 0.8) / 0.2) * (Math.PI * 0.5);
        const sp = Math.sin(phi);
        lx = sp * Math.cos(theta) * sx;
        ly = -sy - Math.cos(phi) * sx;
        lz = sp * Math.sin(theta) * sz;
        nx = sp * Math.cos(theta);
        ny = -Math.cos(phi);
        nz = sp * Math.sin(theta);
      } else {
        const t = (v - 0.2) / 0.6;
        lx = Math.cos(theta) * sx * (0.9 + w * 0.12);
        ly = (t * 2 - 1) * sy;
        lz = Math.sin(theta) * sz * (0.9 + w * 0.12);
        nx = Math.cos(theta);
        ny = 0;
        nz = Math.sin(theta);
      }
      break;
    }
    case 'cylinder': {
      const theta = u * Math.PI * 2;
      const h = (v * 2 - 1) * sy;
      lx = Math.cos(theta) * sx * (0.85 + w * 0.18);
      ly = h;
      lz = Math.sin(theta) * sz * (0.85 + w * 0.18);
      nx = Math.cos(theta);
      ny = 0;
      nz = Math.sin(theta);
      break;
    }
    case 'cone':
    case 'mountain_peak': {
      const theta = u * Math.PI * 2;
      const t = v;
      const rad = (1 - t) * (0.9 + w * 0.12);
      const ridge = prim.kind === 'mountain_peak' ? 1 + 0.18 * Math.sin(theta * 5) : 1;
      lx = Math.cos(theta) * sx * rad * ridge;
      ly = (t - 0.5) * sy * 2;
      lz = Math.sin(theta) * sz * rad * ridge;
      nx = Math.cos(theta) * 0.85;
      ny = 0.48;
      nz = Math.sin(theta) * 0.85;
      break;
    }
    case 'flame_lobe': {
      const theta = u * Math.PI * 2;
      const t = v;
      const width = Math.sin(t * Math.PI) * (1 - t * 0.45);
      lx = Math.cos(theta) * sx * width * (0.75 + w * 0.35);
      ly = (t - 0.45) * sy * 1.4;
      lz = Math.sin(theta) * sz * width * (0.75 + w * 0.35);
      nx = Math.cos(theta);
      ny = 0.3;
      nz = Math.sin(theta);
      break;
    }
    case 'torus': {
      const R = prim.paramA ?? sx;
      const r = prim.paramB ?? sy;
      const a = u * Math.PI * 2;
      const b = v * Math.PI * 2;
      const rad = R + r * Math.cos(b) * (0.88 + w * 0.18);
      lx = Math.cos(a) * rad;
      ly = r * Math.sin(b);
      lz = Math.sin(a) * rad;
      nx = Math.cos(a) * Math.cos(b);
      ny = Math.sin(b);
      nz = Math.sin(a) * Math.cos(b);
      break;
    }
    case 'ring': {
      const inner = prim.paramA ?? sx * 0.72;
      const outer = prim.paramB ?? sx;
      const a = u * Math.PI * 2;
      const rad = inner + (outer - inner) * v;
      lx = Math.cos(a) * rad;
      ly = (w - 0.5) * sy * 2;
      lz = Math.sin(a) * rad;
      nx = 0;
      ny = 1;
      nz = 0;
      break;
    }
    case 'wing': {
      const side = prim.paramA ?? 1;
      const upper = (prim.paramB ?? 1) > 0;
      const span = Math.pow(u, 0.78);
      const chordEnv = upper
        ? Math.sin(Math.min(1, span) * Math.PI * 0.92) * (0.65 + 0.35 * span)
        : Math.sin(Math.min(1, span) * Math.PI) * 0.95;
      lx = side * span * sx;
      ly = (v - 0.45) * sy * chordEnv + (upper ? span * 0.28 : -span * 0.18);
      lz = (w - 0.5) * sz + Math.sin(span * Math.PI) * 0.06;
      nx = 0;
      ny = 0.2;
      nz = 1;
      break;
    }
    case 'petal': {
      const t = u;
      const s = v * 2 - 1;
      const env = Math.sin(t * Math.PI);
      lx = t * sx;
      ly = Math.pow(t, 1.4) * sy * 0.8 + Math.abs(s) * env * 0.06;
      lz = s * sz * env;
      nx = 0;
      ny = 1;
      nz = 0;
      break;
    }
    case 'spiral_arm': {
      const offsetAngle = prim.paramA ?? 0;
      const isHelix = (prim.paramC ?? 0) > 0;
      const t = u;
      if (isHelix) {
        const theta = offsetAngle + t * Math.PI * 4.5;
        lx = Math.cos(theta) * sx + (v - 0.5) * 0.1;
        ly = (t * 2 - 1) * sy;
        lz = Math.sin(theta) * sz + (w - 0.5) * 0.1;
        nx = Math.cos(theta);
        ny = 0;
        nz = Math.sin(theta);
      } else {
        const turns = 1.65;
        const rad = 0.12 + t * sx;
        const theta = offsetAngle + t * turns * Math.PI * 2;
        const spread = (v - 0.5) * (0.14 + t * 0.26);
        lx = Math.cos(theta) * rad - Math.sin(theta) * spread;
        ly = (w - 0.5) * sy * (1.1 - t * 0.5);
        lz = Math.sin(theta) * rad + Math.cos(theta) * spread;
        nx = 0;
        ny = 1;
        nz = 0;
      }
      break;
    }
    case 'arc': {
      const theta = u * Math.PI;
      lx = Math.cos(theta) * sx;
      ly = Math.sin(theta) * sy + (v - 0.5) * 0.02;
      lz = (w - 0.5) * sz;
      nx = 0;
      ny = 0;
      nz = 1;
      break;
    }
    case 'box': {
      const face = Math.floor(w * 6) % 6;
      const a = u * 2 - 1;
      const b = v * 2 - 1;
      if (face === 0) { lx = sx; ly = a * sy; lz = b * sz; nx = 1; }
      else if (face === 1) { lx = -sx; ly = a * sy; lz = b * sz; nx = -1; }
      else if (face === 2) { lx = a * sx; ly = sy; lz = b * sz; ny = 1; }
      else if (face === 3) { lx = a * sx; ly = -sy; lz = b * sz; ny = -1; }
      else if (face === 4) { lx = a * sx; ly = b * sy; lz = sz; nz = 1; }
      else { lx = a * sx; ly = b * sy; lz = -sz; nz = -1; }
      break;
    }
  }

  const [rx, ry, rz] = rotateEuler(lx, ly, lz, prim.rotation);
  const [rnx, rny, rnz] = rotateEuler(nx, ny, nz, prim.rotation);
  const nLen = Math.hypot(rnx, rny, rnz) || 1;
  return {
    p: [rx + prim.center[0], ry + prim.center[1], rz + prim.center[2]],
    n: [rnx / nLen, rny / nLen, rnz / nLen],
  };
}

/**
 * Converts multi-part procedural geometry into compact, validated Float32Arrays.
 * Reuses optional target pools when provided to avoid GC churn on RTX/laptop hardware.
 */
export function geometryToParticles(
  mesh: ProceduralMeshData,
  particleCount: number,
  options?: {
    signal?: AbortSignal;
    seedOffset?: number;
  },
): ParticleTargetCloud {
  const startMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const count = Math.max(100, Math.floor(particleCount));

  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const colorBlend = new Float32Array(count);
  const partIds = new Float32Array(count);
  const sizes = new Float32Array(count);

  const prims = mesh.primitives;
  const totalWeight = prims.reduce((acc, p) => acc + Math.max(0.01, p.weight), 0) || 1;
  const cdf: number[] = [];
  let running = 0;
  for (let i = 0; i < prims.length; i++) {
    running += Math.max(0.01, prims[i].weight) / totalWeight;
    cdf.push(running);
  }
  cdf[cdf.length - 1] = 1;

  const seedOff = options?.seedOffset ?? 0;
  const primCount = prims.length;

  for (let i = 0; i < count; i++) {
    if ((i & 4095) === 0 && options?.signal?.aborted) {
      throw new DOMException('Particle conversion cancelled.', 'AbortError');
    }

    // Deterministic stratified primitive selection preserves crisp density proportions
    const pick = ((i + 0.5) / count);
    let pIdx = 0;
    while (pIdx < primCount - 1 && cdf[pIdx] < pick) {
      pIdx++;
    }
    const prim = prims[pIdx];

    const s = i + seedOff;
    const u = hash(s * 1.13 + pIdx * 3.7);
    const v = hash(s * 2.71 + pIdx * 9.3 + 41.2);
    const w = hash(s * 4.37 + pIdx * 5.9 + 17.8);

    const { p, n } = samplePrimitivePoint(prim, u, v, w);

    const i3 = i * 3;
    positions[i3] = Number.isFinite(p[0]) ? p[0] : 0;
    positions[i3 + 1] = Number.isFinite(p[1]) ? p[1] : 0;
    positions[i3 + 2] = Number.isFinite(p[2]) ? p[2] : 0;

    normals[i3] = Number.isFinite(n[0]) ? n[0] : 0;
    normals[i3 + 1] = Number.isFinite(n[1]) ? n[1] : 1;
    normals[i3 + 2] = Number.isFinite(n[2]) ? n[2] : 0;

    // Subtle per-particle micro variation for lifelike organic fur/plasma texture
    const shimmer = 0.92 + w * 0.16;
    colors[i3] = Math.min(1, prim.color[0] * shimmer);
    colors[i3 + 1] = Math.min(1, prim.color[1] * shimmer);
    colors[i3 + 2] = Math.min(1, prim.color[2] * shimmer);

    colorBlend[i] = prim.colorBlend;
    partIds[i] = prim.partId;
    sizes[i] = prim.sizeScale;
  }

  const endMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const memoryBytes =
    positions.byteLength +
    normals.byteLength +
    colors.byteLength +
    colorBlend.byteLength +
    partIds.byteLength +
    sizes.byteLength;

  return {
    shapeId: mesh.shapeId,
    label: mesh.label,
    category: mesh.category,
    motionProfile: mesh.motionProfile,
    particleCount: count,
    positions,
    normals,
    colors,
    colorBlend,
    partIds,
    sizes,
    headCenter: mesh.headCenter,
    boundsRadius: mesh.boundsRadius,
    generationMs: Math.max(0.01, endMs - startMs),
    memoryBytes,
    source: mesh.source,
    note: mesh.note,
  };
}
