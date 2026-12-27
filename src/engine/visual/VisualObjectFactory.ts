import * as THREE from 'three';
import { buildObjectParticleCloud } from './ParticleShapeBuilder';
import type { VisualExplanationPlan, VisualFlowSpec, VisualObjectSpec } from './types';

interface ObjectRuntime {
  spec: VisualObjectSpec;
  points: THREE.Points;
  material: THREE.PointsMaterial;
  currentOpacity: number;
  basePos: THREE.Vector3;
}

interface FlowRuntime {
  spec: VisualFlowSpec;
  points: THREE.Points;
  geometry: THREE.BufferGeometry;
  material: THREE.PointsMaterial;
  phases: Float32Array;
  offsets: Float32Array;
  currentOpacity: number;
}

function makeParticleSpriteTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.28, 'rgba(255,255,255,0.88)');
  grad.addColorStop(0.65, 'rgba(255,255,255,0.22)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function bezierPoint(
  out: THREE.Vector3,
  t: number,
  from: [number, number, number],
  to: [number, number, number],
  ctrl?: [number, number, number],
): void {
  const it = 1 - t;
  if (ctrl) {
    out.set(
      it * it * from[0] + 2 * it * t * ctrl[0] + t * t * to[0],
      it * it * from[1] + 2 * it * t * ctrl[1] + t * t * to[1],
      it * it * from[2] + 2 * it * t * ctrl[2] + t * t * to[2],
    );
  } else {
    out.set(
      from[0] + (to[0] - from[0]) * t,
      from[1] + (to[1] - from[1]) * t,
      from[2] + (to[2] - from[2]) * t,
    );
  }
}

/**
 * Reusable Three.js scene factory interpreting validated VisualExplanationPlans
 * as dense particle objects + animated directional ParticlePathSystem streams.
 */
export class VisualObjectFactory {
  public readonly root = new THREE.Group();
  private spriteTex: THREE.CanvasTexture | null = null;
  private objects: ObjectRuntime[] = [];
  private flows: FlowRuntime[] = [];
  private tempVec = new THREE.Vector3();
  private masterOpacity = 0;

  constructor() {
    this.root.name = 'vision-visual-explanation-group';
    this.root.visible = false;
    this.spriteTex = makeParticleSpriteTexture();
  }

  public loadPlan(plan: VisualExplanationPlan): void {
    this.clearMeshes();

    for (const spec of plan.objects) {
      const cloud = buildObjectParticleCloud(spec, 850);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(cloud.positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(cloud.colors, 3));

      const avgSize =
        cloud.sizes.length > 0
          ? cloud.sizes.reduce((sum, v) => sum + v, 0) / cloud.sizes.length
          : 0.042;

      const mat = new THREE.PointsMaterial({
        size: avgSize * 2.35,
        vertexColors: true,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        map: this.spriteTex ?? undefined,
        sizeAttenuation: true,
      });

      const points = new THREE.Points(geo, mat);
      points.name = `vis-obj-${spec.id}`;
      this.root.add(points);
      this.objects.push({
        spec,
        points,
        material: mat,
        currentOpacity: 0,
        basePos: new THREE.Vector3(0, 0, 0),
      });
    }

    for (const flow of plan.flows) {
      const count = flow.particleCount;
      const positions = new Float32Array(count * 3);
      const phases = new Float32Array(count);
      const offsets = new Float32Array(count * 3);
      const spread = flow.spread ?? 0.14;

      for (let i = 0; i < count; i++) {
        phases[i] = i / count;
        const a = Math.sin(i * 12.9898) * 43758.5453;
        const b = Math.sin(i * 78.233) * 43758.5453;
        const c = Math.sin(i * 45.164) * 43758.5453;
        offsets[i * 3] = ((a - Math.floor(a)) - 0.5) * spread * 2;
        offsets[i * 3 + 1] = ((b - Math.floor(b)) - 0.5) * spread * 2;
        offsets[i * 3 + 2] = ((c - Math.floor(c)) - 0.5) * spread * 2;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

      const mat = new THREE.PointsMaterial({
        size: flow.kind === 'signal' ? 0.12 : 0.095,
        color: new THREE.Color(flow.colorHex),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        map: this.spriteTex ?? undefined,
        sizeAttenuation: true,
      });

      const points = new THREE.Points(geo, mat);
      points.name = `vis-flow-${flow.id}`;
      this.root.add(points);
      this.flows.push({
        spec: flow,
        points,
        geometry: geo,
        material: mat,
        phases,
        offsets,
        currentOpacity: 0,
      });
    }

    this.root.visible = true;
  }

  public clearMeshes(): void {
    for (const o of this.objects) {
      o.points.geometry.dispose();
      o.material.dispose();
      this.root.remove(o.points);
    }
    this.objects = [];
    for (const f of this.flows) {
      f.geometry.dispose();
      f.material.dispose();
      this.root.remove(f.points);
    }
    this.flows = [];
  }

  /**
   * Advances object transitions, heartbeats, orbits, and animated ParticlePathSystem flows.
   * Returns current normalized overlay opacity (0 = invisible, 1 = fully visible).
   */
  public update(params: {
    dt: number;
    time: number;
    active: boolean;
    paused: boolean;
    speed: number;
    audioEnergy: number;
    activeObjectIds: Set<string>;
    activeFlowIds: Set<string>;
  }): number {
    const targetMaster = params.active ? 1 : 0;
    this.masterOpacity += (targetMaster - this.masterOpacity) * Math.min(1, params.dt * 3.4);

    if (this.masterOpacity < 0.01 && !params.active) {
      this.root.visible = false;
      return 0;
    }

    this.root.visible = true;
    const effTime = params.time * (params.paused ? 0 : params.speed);

    // Subtle living hover / rotation on whole explanation stage
    this.root.rotation.y = Math.sin(params.time * 0.16) * 0.12;

    const audioBoost = 1 + Math.min(0.28, params.audioEnergy * 0.45);

    for (const o of this.objects) {
      const wantOn = params.active && params.activeObjectIds.has(o.spec.id);
      const targetOp = wantOn ? (o.spec.opacity ?? 0.92) * this.masterOpacity : 0;
      o.currentOpacity += (targetOp - o.currentOpacity) * Math.min(1, params.dt * 4.0);
      o.material.opacity = o.currentOpacity;
      o.points.visible = o.currentOpacity > 0.01;

      if (!o.points.visible) continue;

      // Heartbeat / rhythmic pulsing
      if (o.spec.pulseRate && o.spec.pulseRate > 0) {
        const beat = Math.sin(effTime * o.spec.pulseRate * Math.PI * 2 + (o.spec.pulseOffset ?? 0));
        const s = 1 + Math.max(0, beat) * 0.08 * audioBoost;
        o.points.scale.setScalar(s);
      } else {
        o.points.scale.setScalar(1 + params.audioEnergy * 0.03);
      }

      // Planetary orbital motion around origin
      if (o.spec.orbitRadius && o.spec.orbitSpeed) {
        const angle = effTime * o.spec.orbitSpeed;
        const dx = Math.cos(angle) * o.spec.orbitRadius - o.spec.position[0];
        const dz = Math.sin(angle) * o.spec.orbitRadius - o.spec.position[2];
        o.points.position.set(dx, o.basePos.y, dz);
      }
    }

    for (const f of this.flows) {
      const wantOn = params.active && params.activeFlowIds.has(f.spec.id);
      const targetOp = wantOn ? 0.92 * this.masterOpacity : 0;
      f.currentOpacity += (targetOp - f.currentOpacity) * Math.min(1, params.dt * 4.2);
      f.material.opacity = f.currentOpacity;
      f.points.visible = f.currentOpacity > 0.01;
      if (!f.points.visible) continue;

      const posAttr = f.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const count = f.phases.length;

      for (let i = 0; i < count; i++) {
        let t = (f.phases[i] + effTime * f.spec.speed * 0.38) % 1;
        if (t < 0) t += 1;

        bezierPoint(this.tempVec, t, f.spec.from, f.spec.to, f.spec.controlPoint);

        const wave = Math.sin(t * Math.PI * 2 + effTime * 2.2) * 0.04;
        arr[i * 3] = this.tempVec.x + f.offsets[i * 3] + wave;
        arr[i * 3 + 1] = this.tempVec.y + f.offsets[i * 3 + 1];
        arr[i * 3 + 2] = this.tempVec.z + f.offsets[i * 3 + 2];
      }
      posAttr.needsUpdate = true;
    }

    return this.masterOpacity;
  }

  public dispose(): void {
    this.clearMeshes();
    this.spriteTex?.dispose();
    this.spriteTex = null;
  }
}
