import { ParticleFieldController } from './ParticleField';
import {
  type ParticlePool,
  type PhysicsForceConfig,
  POPULATION_CODE,
  POPULATION_SPECS,
  type ParticlePopulationId,
} from './ParticleTypes';

const POP_BY_CODE: ParticlePopulationId[] = [
  'dust',
  'fragment',
  'energy',
  'trail',
  'wisp',
  'cloud',
  'background',
];

export interface ImpulseEvent {
  x: number;
  y: number;
  z: number;
  strength: number;
  radius: number;
  radialBias: number; // +1 outward burst, -1 inward pull
}

/**
 * Stable delta-time semi-implicit Euler particle physics solver.
 *
 * Implements all 11 forces with momentum, inertia (mass), velocity clamping,
 * zero per-frame object allocation, and smooth force response (no teleporting):
 * 1. Gravity
 * 2. Attraction
 * 3. Repulsion
 * 4. Wind (spatially varying + gusts)
 * 5. Drag (fluid velocity resistance)
 * 6. Damping (exponential decay)
 * 7. Turbulence (3-scale divergence-free curl noise)
 * 8. Vortex forces (multiple interacting moving vortices)
 * 9. Directional forces
 * 10. Field-based harmonic orbital forces
 * 11. Optional ground collision response & soft spherical boundary containment
 */
export class ParticlePhysicsSolver {
  public readonly field: ParticleFieldController;
  private tmpForce = new Float32Array(3);
  private tmpWind = new Float32Array(3);
  private pendingImpulses: ImpulseEvent[] = [];

  constructor(field?: ParticleFieldController) {
    this.field = field ?? new ParticleFieldController(3);
  }

  /** Queues a physical radial burst or suction impulse applied cleanly on the next step. */
  public addImpulse(ev: ImpulseEvent): void {
    if (this.pendingImpulses.length < 8) {
      this.pendingImpulses.push(ev);
    }
  }

  /**
   * Advances every particle in the pool using clamped delta time (with sub-stepping
   * when dt exceeds 0.04s to preserve stability on software WebGL or tab wakeups).
   */
  public step(
    pool: ParticlePool,
    cfg: PhysicsForceConfig,
    rawDtSec: number,
    onRespawn?: (pool: ParticlePool, index: number) => void,
    windScale = 1.0,
    vortexScale = 1.0,
  ): void {
    const safeDt = Math.max(0.0005, Math.min(0.08, Number.isFinite(rawDtSec) ? rawDtSec : 0.016));
    const subSteps = safeDt > 0.04 ? 2 : 1;
    const dt = safeDt / subSteps;

    for (let s = 0; s < subSteps; s++) {
      this.field.update(dt, windScale, vortexScale);
      this.integrate(pool, cfg, dt, s === 0, onRespawn);
    }
    this.pendingImpulses.length = 0;
  }

  private integrate(
    pool: ParticlePool,
    cfg: PhysicsForceConfig,
    dt: number,
    applyImpulses: boolean,
    onRespawn?: (pool: ParticlePool, index: number) => void,
  ): void {
    const count = pool.count;
    const pos = pool.pos;
    const prevPos = pool.prevPos;
    const vel = pool.vel;
    const acc = pool.acc;
    const targetPos = pool.targetPos;
    const mass = pool.mass;
    const rotation = pool.rotation;
    const rotVel = pool.rotVel;
    const age = pool.age;
    const lifetime = pool.lifetime;
    const popType = pool.popType;
    const hasTarget = pool.hasTarget;

    const maxSpeed = Math.max(0.25, cfg.maxSpeed);
    const maxSpeedSq = maxSpeed * maxSpeed;
    const expDamp = Math.exp(-Math.max(0, cfg.damping) * dt);
    const boundR = Math.max(2.5, cfg.boundRadius);
    const boundRSq = boundR * boundR;
    const impCount = applyImpulses ? this.pendingImpulses.length : 0;

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const spec = POPULATION_SPECS[POP_BY_CODE[popType[i]] ?? 'dust'];
      const m = Math.max(0.15, mass[i]);
      const invMass = 1 / m;

      let px = pos[i3];
      let py = pos[i3 + 1];
      let pz = pos[i3 + 2];

      // Preserve previous position for trails & interpolation
      prevPos[i3] = px;
      prevPos[i3 + 1] = py;
      prevPos[i3 + 2] = pz;

      let vx = vel[i3];
      let vy = vel[i3 + 1];
      let vz = vel[i3 + 2];

      // Accumulate all forces
      let fx = 0;
      let fy = 0;
      let fz = 0;

      // 1. Gravity (scaled by particle population so dust hangs & fragments fall)
      fy += cfg.gravityY * m * spec.gravityScale;

      // 2. Attraction toward attractor center
      const axd = cfg.attractorX - px;
      const ayd = cfg.attractorY - py;
      const azd = cfg.attractorZ - pz;
      const aDistSq = axd * axd + ayd * ayd + azd * azd + 0.25;
      const aDist = Math.sqrt(aDistSq);
      if (Math.abs(cfg.attractionStrength) > 0.0001) {
        const pull = (cfg.attractionStrength * m) / aDistSq;
        fx += (axd / aDist) * pull;
        fy += (ayd / aDist) * pull;
        fz += (azd / aDist) * pull;
      }

      // 3. Repulsion inside repulsionRadius (prevents particles collapsing into a point)
      if (cfg.repulsionStrength > 0.0001 && aDist < cfg.repulsionRadius) {
        const rNorm = 1 - aDist / Math.max(0.1, cfg.repulsionRadius);
        const push = cfg.repulsionStrength * rNorm * rNorm * 2.2;
        fx -= (axd / aDist) * push;
        fy -= (ayd / aDist) * push;
        fz -= (azd / aDist) * push;
      }

      // 4. Spatially varying wind field with gusts
      this.field.sampleWind(px, py, pz, this.tmpWind, 0);
      fx += this.tmpWind[0];
      fy += this.tmpWind[1];
      fz += this.tmpWind[2];

      // 5. Fluid drag opposing velocity
      const dragCoeff = cfg.drag * spec.dragScale;
      fx -= vx * dragCoeff;
      fy -= vy * dragCoeff;
      fz -= vz * dragCoeff;

      // 7. Three-scale divergence-free curl turbulence
      const turbMul = cfg.turbulenceScale * spec.turbulenceScale;
      if (turbMul > 0.001) {
        this.field.sampleTurbulence(
          px,
          py,
          pz,
          cfg.turbulenceLarge * turbMul,
          cfg.turbulenceMedium * turbMul,
          cfg.turbulenceSmall * turbMul,
          cfg.turbulenceOctaves,
          this.tmpForce,
          0,
        );
        fx += this.tmpForce[0];
        fy += this.tmpForce[1];
        fz += this.tmpForce[2];
      }

      // 8. Interacting vortex fields
      this.tmpForce[0] = 0;
      this.tmpForce[1] = 0;
      this.tmpForce[2] = 0;
      this.field.accumulateVortices(px, py, pz, this.tmpForce, 0);
      fx += this.tmpForce[0];
      fy += this.tmpForce[1];
      fz += this.tmpForce[2];

      // 9. Directional force
      if (Math.abs(cfg.directionalStrength) > 0.0001) {
        fx += cfg.directionalX * cfg.directionalStrength;
        fy += cfg.directionalY * cfg.directionalStrength;
        fz += cfg.directionalZ * cfg.directionalStrength;
      }

      // 10. Field-based gentle orbital circulation around vertical Y axis
      if (Math.abs(cfg.fieldSwirlStrength) > 0.0001) {
        const horiz = Math.hypot(px, pz) + 0.35;
        const sw = cfg.fieldSwirlStrength / (0.6 + horiz * 0.42);
        fx += (-pz / horiz) * sw;
        fz += (px / horiz) * sw;
      }

      // Soft homing spring toward targetPos (morphing / reformation without teleporting)
      if (hasTarget[i] === 1 && cfg.targetSpringStrength > 0.0001) {
        fx += (targetPos[i3] - px) * cfg.targetSpringStrength * m;
        fy += (targetPos[i3 + 1] - py) * cfg.targetSpringStrength * m;
        fz += (targetPos[i3 + 2] - pz) * cfg.targetSpringStrength * m;
      }

      // Queued burst/suction impulses (e.g. click shockwave, disintegration, wake)
      for (let k = 0; k < impCount; k++) {
        const imp = this.pendingImpulses[k];
        const dx = px - imp.x;
        const dy = py - imp.y;
        const dz = pz - imp.z;
        const dSq = dx * dx + dy * dy + dz * dz + 0.04;
        const radSq = imp.radius * imp.radius;
        if (dSq > radSq * 2.5) continue;
        const d = Math.sqrt(dSq);
        const fall = Math.exp(-dSq / (radSq * 0.65)) * imp.strength * imp.radialBias;
        fx += (dx / d) * fall;
        fy += (dy / d) * fall;
        fz += (dz / d) * fall;
      }

      // Soft containment spring keeps particles within atmospheric volume
      const rSq = px * px + py * py + pz * pz;
      if (rSq > boundRSq) {
        const r = Math.sqrt(rSq);
        const over = r - boundR;
        const restore = over * 0.28 * m;
        fx -= (px / r) * restore;
        fy -= (py / r) * restore;
        fz -= (pz / r) * restore;
      }

      // Acceleration a = F / m (preserving mass & inertia)
      const ax = fx * invMass;
      const ay = fy * invMass;
      const az = fz * invMass;
      acc[i3] = ax;
      acc[i3 + 1] = ay;
      acc[i3 + 2] = az;

      // Semi-implicit Euler integration + 6. Exponential damping
      vx = (vx + ax * dt) * expDamp;
      vy = (vy + ay * dt) * expDamp;
      vz = (vz + az * dt) * expDamp;

      // Clamp velocity for guaranteed numerical stability
      const spdSq = vx * vx + vy * vy + vz * vz;
      if (spdSq > maxSpeedSq) {
        const scale = maxSpeed / Math.sqrt(spdSq);
        vx *= scale;
        vy *= scale;
        vz *= scale;
      }

      px += vx * dt;
      py += vy * dt;
      pz += vz * dt;

      // 11. Optional ground collision bounce + friction
      if (cfg.enableCollision && py < cfg.groundY) {
        py = cfg.groundY;
        if (vy < 0) {
          vy = -vy * cfg.groundRestitution;
        }
        vx *= Math.max(0, 1 - cfg.groundFriction * dt * 4);
        vz *= Math.max(0, 1 - cfg.groundFriction * dt * 4);
      }

      pos[i3] = px;
      pos[i3 + 1] = py;
      pos[i3 + 2] = pz;
      vel[i3] = vx;
      vel[i3 + 1] = vy;
      vel[i3 + 2] = vz;

      rotation[i] += rotVel[i] * dt;
      age[i] += dt;

      if (age[i] >= lifetime[i] && onRespawn) {
        onRespawn(pool, i);
      }
    }
  }
}
