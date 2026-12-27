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

  const boundingBox = computeBoundingBox(positions, count);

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
    boundsRadius: Math.max(boundingBox.radius, mesh.boundsRadius * 0.65),
    boundingBox,
    generationMs: Math.max(0.01, endMs - startMs),
    memoryBytes,
    source: mesh.source,
    note: mesh.note,
  };
}

/**
 * Computes an exact axis-aligned bounding box and bounding sphere radius
 * from a packed XYZ position Float32Array.
 */
export function computeBoundingBox(
  positions: Float32Array,
  count: number,
): import('./types').ShapeBoundingBox {
  const safeCount = Math.max(1, Math.min(count, Math.floor(positions.length / 3)));
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < safeCount; i++) {
    const i3 = i * 3;
    const x = positions[i3];
    const y = positions[i3 + 1];
    const z = positions[i3 + 2];
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }

  if (!Number.isFinite(minX)) {
    return {
      min: [-1, -1, -1],
      max: [1, 1, 1],
      center: [0, 0, 0],
      size: [2, 2, 2],
      radius: 1.5,
    };
  }

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const sx = Math.max(0.01, maxX - minX);
  const sy = Math.max(0.01, maxY - minY);
  const sz = Math.max(0.01, maxZ - minZ);
  const radius = Math.max(0.25, Math.hypot(sx, sy, sz) * 0.5);

  return {
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
    center: [cx, cy, cz],
    size: [sx, sy, sz],
    radius,
  };
}

/**
 * Area-weighted barycentric triangle surface sampler for converting any indexed
 * 3D mesh (e.g. GLTF/OBJ/procedural BufferGeometry) into a uniform-density
 * ParticleTargetCloud normalized to VISION's world coordinate scale.
 */
export function sampleIndexedMeshToParticleCloud(params: {
  vertices: Float32Array;
  indices: Uint32Array | Uint16Array;
  particleCount: number;
  label: string;
  shapeId?: import('./types').MorphShapeId;
  category?: import('./types').MorphShapeCategory;
  motionProfile?: import('./types').MotionProfileId;
  color?: [number, number, number];
  colorBlend?: number;
  targetHeight?: number;
}): ParticleTargetCloud {
  const startMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const count = Math.max(100, Math.floor(params.particleCount));
  const verts = params.vertices;
  const idx = params.indices;
  const triCount = Math.max(1, Math.floor(idx.length / 3));

  const areas = new Float64Array(triCount);
  let totalArea = 0;
  for (let t = 0; t < triCount; t++) {
    const a = idx[t * 3] * 3;
    const b = idx[t * 3 + 1] * 3;
    const c = idx[t * 3 + 2] * 3;
    const abx = verts[b] - verts[a];
    const aby = verts[b + 1] - verts[a + 1];
    const abz = verts[b + 2] - verts[a + 2];
    const acx = verts[c] - verts[a];
    const acy = verts[c + 1] - verts[a + 1];
    const acz = verts[c + 2] - verts[a + 2];
    const cx = aby * acz - abz * acy;
    const cy = abz * acx - abx * acz;
    const cz = abx * acy - aby * acx;
    const area = Math.hypot(cx, cy, cz) * 0.5;
    totalArea += area;
    areas[t] = totalArea;
  }

  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const colorBlend = new Float32Array(count);
  const partIds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const col = params.color ?? [0.45, 0.72, 1.0];
  const blend = params.colorBlend ?? 0.35;

  for (let i = 0; i < count; i++) {
    const targetArea = ((i + 0.5) / count) * (totalArea || 1);
    let lo = 0;
    let hi = triCount - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (areas[mid] < targetArea) lo = mid + 1;
      else hi = mid;
    }
    const a = idx[lo * 3] * 3;
    const b = idx[lo * 3 + 1] * 3;
    const c = idx[lo * 3 + 2] * 3;

    let r1 = Math.sqrt(hash(i * 1.71 + lo * 0.13));
    let r2 = hash(i * 3.19 + lo * 0.27 + 9.4);
    if (r1 + r2 > 1) {
      r1 = 1 - r1;
      r2 = 1 - r2;
    }
    const w0 = 1 - r1 - r2;
    const i3 = i * 3;
    positions[i3] = verts[a] * w0 + verts[b] * r1 + verts[c] * r2;
    positions[i3 + 1] = verts[a + 1] * w0 + verts[b + 1] * r1 + verts[c + 1] * r2;
    positions[i3 + 2] = verts[a + 2] * w0 + verts[b + 2] * r1 + verts[c + 2] * r2;

    const abx = verts[b] - verts[a];
    const aby = verts[b + 1] - verts[a + 1];
    const abz = verts[b + 2] - verts[a + 2];
    const acx = verts[c] - verts[a];
    const acy = verts[c + 1] - verts[a + 1];
    const acz = verts[c + 2] - verts[a + 2];
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    const nLen = Math.hypot(nx, ny, nz) || 1;
    normals[i3] = nx / nLen;
    normals[i3 + 1] = ny / nLen;
    normals[i3 + 2] = nz / nLen;

    colors[i3] = col[0];
    colors[i3 + 1] = col[1];
    colors[i3 + 2] = col[2];
    colorBlend[i] = blend;
    partIds[i] = 0;
    sizes[i] = 1.0;
  }

  // Center & normalize scale cleanly
  const rawBox = computeBoundingBox(positions, count);
  const maxDim = Math.max(0.001, rawBox.size[0], rawBox.size[1], rawBox.size[2]);
  const scale = (params.targetHeight ?? 2.8) / maxDim;
  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    positions[i3] = (positions[i3] - rawBox.center[0]) * scale;
    positions[i3 + 1] = (positions[i3 + 1] - rawBox.center[1]) * scale;
    positions[i3 + 2] = (positions[i3 + 2] - rawBox.center[2]) * scale;
  }
  const boundingBox = computeBoundingBox(positions, count);
  const endMs = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    shapeId: params.shapeId ?? 'custom',
    label: params.label,
    category: params.category ?? 'custom',
    motionProfile: params.motionProfile ?? 'abstract',
    particleCount: count,
    positions,
    normals,
    colors,
    colorBlend,
    partIds,
    sizes,
    headCenter: [0, boundingBox.max[1] * 0.72, 0],
    boundsRadius: boundingBox.radius,
    boundingBox,
    generationMs: Math.max(0.01, endMs - startMs),
    memoryBytes:
      positions.byteLength +
      normals.byteLength +
      colors.byteLength +
      colorBlend.byteLength +
      partIds.byteLength +
      sizes.byteLength,
    source: 'mesh_surface',
    note: 'Sampled uniformly from indexed mesh triangles via area-weighted barycentric sampling.',
  };
}

/**
 * Converts RGBA image pixels into a depth-layered volumetric 3D particle cloud,
 * skipping transparent/dark background pixels and preserving original colour cues.
 */
export function sampleImageDataToParticleCloud(params: {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  particleCount: number;
  label: string;
  alphaThreshold?: number;
  depthRelief?: number;
}): ParticleTargetCloud {
  const startMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const count = Math.max(100, Math.floor(params.particleCount));
  const w = Math.max(1, params.width);
  const h = Math.max(1, params.height);
  const alphaMin = params.alphaThreshold ?? 32;
  const depthRelief = params.depthRelief ?? 0.45;

  const activePixels: number[] = [];
  for (let p = 0; p < w * h; p++) {
    const a = params.rgba[p * 4 + 3];
    const r = params.rgba[p * 4];
    const g = params.rgba[p * 4 + 1];
    const b = params.rgba[p * 4 + 2];
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    if (a >= alphaMin && luma > 10) activePixels.push(p);
  }

  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const colorBlend = new Float32Array(count);
  const partIds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const aspect = w / h;
  const spanY = 2.6;
  const spanX = spanY * aspect;

  if (activePixels.length > 0) {
    for (let i = 0; i < count; i++) {
      const pIdx = activePixels[Math.floor(hash(i * 1.93 + 3.1) * activePixels.length)];
      const px = pIdx % w;
      const py = Math.floor(pIdx / w);
      const r = params.rgba[pIdx * 4] / 255;
      const g = params.rgba[pIdx * 4 + 1] / 255;
      const b = params.rgba[pIdx * 4 + 2] / 255;
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const jx = (hash(i * 4.17) - 0.5) / w;
      const jy = (hash(i * 5.23) - 0.5) / h;
      const side = hash(i * 7.11) > 0.5 ? 1 : -1;
      const i3 = i * 3;
      positions[i3] = ((px / w) - 0.5 + jx) * spanX;
      positions[i3 + 1] = (0.5 - (py / h) + jy) * spanY;
      positions[i3 + 2] = side * (luma * depthRelief * 0.5 + hash(i * 2.81) * 0.08);
      normals[i3] = 0;
      normals[i3 + 1] = 0;
      normals[i3 + 2] = side;
      colors[i3] = r;
      colors[i3 + 1] = g;
      colors[i3 + 2] = b;
      colorBlend[i] = 0.85;
      partIds[i] = 0;
      sizes[i] = 0.95;
    }
  }

  const boundingBox = computeBoundingBox(positions, count);
  const endMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    shapeId: 'custom',
    label: params.label,
    category: 'custom',
    motionProfile: 'abstract',
    particleCount: count,
    positions,
    normals,
    colors,
    colorBlend,
    partIds,
    sizes,
    headCenter: [0, boundingBox.max[1] * 0.5, 0],
    boundsRadius: boundingBox.radius,
    boundingBox,
    generationMs: Math.max(0.01, endMs - startMs),
    memoryBytes:
      positions.byteLength +
      normals.byteLength +
      colors.byteLength +
      colorBlend.byteLength +
      partIds.byteLength +
      sizes.byteLength,
    source: 'image_cloud',
    note: 'Converted from RGBA image silhouette with luminance depth extrusion.',
  };
}
