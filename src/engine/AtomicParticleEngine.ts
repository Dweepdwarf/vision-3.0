import * as THREE from 'three';
import type { MutableRefObject } from 'react';
import type {
  AppearanceSettings,
  AudioAnimationSettings,
  AudioMetricsFrame,
  CognitiveActivityId,
  DisintegrationMode,
  EmotionId,
  EmotionSettings,
  EmotionWeight,
  EngineTelemetry,
  NavarasaPreferences,
  OperationalState,
  ParticleEngineSettings,
  ParticleQualityPreset,
  ReconstructionMode,
  VoiceEngineState,
  VoiceSessionState,
} from '../types/vision';
import { VISIONIdentityController } from './VISIONIdentityController';
import {
  MORPH_SHAPE_CATALOG,
  ShapeGenerationEngine,
  TransformationMemory,
  geometryToParticles,
  resolveShapeInput,
  type MorphShapeId,
  type ParticleUniverseMetrics,
  type ShapeBoundingBox,
} from './morphology';
import {
  MotionExpressionEngine,
  ParticleSimulationEngine,
  ParticleUniverseEngine,
  SphereGPUResourceManager,
  SpherePerformanceBudgetController,
  SpeechSynchronizationEngine,
  buildParticleGroundBuffers,
  buildSphereDiagnostics,
  createOrbitRingMaterial,
  createParticleGroundMaterial,
  createSphereShaderMaterial,
  mapLegacyPresetToQualityLevel,
  type CompactParticleBuffers,
  type NavarasaVector,
  type ParticleQualityLevel,
  type SphereDiagnosticsData,
  type SpherePhysicalSnapshot,
} from './sphere';
import {
  VISIONVisualExplanationEngine,
  type ProjectedVisualLabel,
  type VisualExplanationPlan,
  type VisualPlaybackSnapshot,
} from './visual';

export interface AtomicEngineState {
  appearance: AppearanceSettings;
  particleEngine: ParticleEngineSettings;
  emotion: EmotionSettings;
  operationalState: OperationalState;
  voiceSessionState?: VoiceSessionState;
  voiceEngineState?: VoiceEngineState;
  cognitiveActivity?: CognitiveActivityId;
  audioAnimation?: AudioAnimationSettings;
  detectedUserEmotion: EmotionId;
  visionEmotion: EmotionId;
  emotionWeights?: EmotionWeight[];
  disintegrationMode: DisintegrationMode;
  reconstructionMode: ReconstructionMode;
  audioEnergy: number;
  audioBass: number;
  audioMid: number;
  audioHigh: number;
  navarasa?: NavarasaPreferences;
  isAwake?: boolean;
}

function detectSoftwareWebGL(): { isSoftware: boolean; rendererString: string } {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return { isSoftware: true, rendererString: 'WebGL unavailable' };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || 'Unknown GPU');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftware = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { isSoftware, rendererString: gpu };
  } catch {
    return { isSoftware: true, rendererString: 'WebGL detection failed' };
  }
}

function getDisintegrationTarget(mode: DisintegrationMode): number {
  switch (mode) {
    case 'partial':
      return 0.28;
    case 'gentle':
      return 0.42;
    case 'full':
      return 0.82;
    case 'explosive':
      return 1.0;
    case 'vortex':
      return 0.62;
    case 'none':
    default:
      return 0.0;
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/**
 * Exact perspective camera distance needed to frame a 3D bounding box cleanly
 * within the viewport without clipping either vertically or horizontally.
 */
export function computeFramedCameraDistance(
  bounds: ShapeBoundingBox,
  fovDeg: number,
  aspect: number,
  fillFraction = 0.8,
): number {
  const safeAspect = Math.max(0.45, Math.min(4.0, aspect || 1.33));
  const vFovRad = (clamp(fovDeg, 20, 90) * Math.PI) / 180;
  const tanHalfV = Math.tan(vFovRad * 0.5);
  const tanHalfH = tanHalfV * safeAspect;
  const halfH = Math.max(0.5, bounds.size[1] * 0.5);
  const halfW = Math.max(0.5, bounds.size[0] * 0.5);
  const halfD = Math.max(0.25, bounds.size[2] * 0.5);
  const safeFill = clamp(fillFraction, 0.45, 0.9);
  const distV = halfH / (tanHalfV * safeFill) + halfD * 0.25;
  const distH = halfW / (tanHalfH * safeFill) + halfD * 0.25;
  return clamp(Math.max(distV, distH), 2.35, 12.5);
}

// True extent of Layer 1 membrane (1.46) + Layer 2 corona (1.54..2.2) + tilted orbital rings (1.92..2.45)
const DEFAULT_SPHERE_BOUNDS: ShapeBoundingBox = {
  min: [-1.85, -1.85, -1.85],
  max: [1.85, 1.85, 1.85],
  center: [0, 0, 0],
  size: [3.7, 3.7, 3.7],
  radius: 2.2,
};

const ZERO_AUDIO: AudioMetricsFrame = {
  rms: 0,
  peak: 0,
  low: 0,
  mid: 0,
  high: 0,
  intensity: 0,
  voiceActive: false,
  speechOnset: false,
  silenceMs: 0,
  source: 'none',
};

/**
 * Rebuilt VISION living atomic particle engine.
 *
 * Targets up to 1,000,000 actual GPU-rendered particles via compact typed-array
 * buffers (19B base + 17B morph = ~36MB VRAM for 1M morphable particles),
 * OKLCH multi-stop Colour Alchemy across actual rendered particles,
 * 4-layer Navarasa emotional expression, real Web Audio reactivity,
 * hardware-adaptive budgets, software-GL fenceSync scheduling, and honest telemetry.
 */
export class AtomicParticleEngine {
  private readonly container: HTMLElement;
  private readonly stateRef: MutableRefObject<AtomicEngineState>;
  private readonly onTelemetry: (t: EngineTelemetry) => void;
  private readonly sampleAudioRef?: MutableRefObject<(() => Readonly<AudioMetricsFrame>) | undefined>;
  public readonly identity: VISIONIdentityController;
  public readonly visualEngine = new VISIONVisualExplanationEngine();

  // Modular sub-engines
  private readonly universeEngine = new ParticleUniverseEngine();
  private readonly simulationEngine = new ParticleSimulationEngine();
  private readonly motionEngine = new MotionExpressionEngine();
  private readonly speechSync = new SpeechSynchronizationEngine();
  private readonly budgetController: SpherePerformanceBudgetController;
  private readonly gpuResources = new SphereGPUResourceManager();
  private readonly shapeGenerator = new ShapeGenerationEngine();
  public readonly transformMemory = new TransformationMemory();

  // Three.js scene objects
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sphereGroup: THREE.Group;
  private points: THREE.Points | null = null;
  private geometry: THREE.BufferGeometry | null = null;
  private material: THREE.ShaderMaterial | null = null;
  private buffers: CompactParticleBuffers | null = null;
  private orbitalRings: Array<{ mesh: THREE.Mesh; mat: THREE.ShaderMaterial; baseTiltX: number; baseTiltZ: number; spin: number }> = [];
  private groundPoints: THREE.Points | null = null;
  private groundGeometry: THREE.BufferGeometry | null = null;
  private groundMaterial: THREE.ShaderMaterial | null = null;
  private groundParticleCount = 0;

  // Smoothed state expression weights (0..1) so transitions feel alive and never snap
  private listeningLevel = 0;
  private thinkingLevel = 0;
  private speakingLevel = 0;
  private sleepLevel = 0;
  private assemblyLevel = 1;
  private groundTime = 0;
  private groundPointerActive = 0;

  // Reusable math scratch (zero per-frame allocations)
  private readonly pointerNdc = new THREE.Vector2(0, 0);
  private readonly pointerRaycaster = new THREE.Raycaster();
  private readonly interactionPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1.85);
  private readonly groundHitWorld = new THREE.Vector3(0, -1.85, 0);
  private readonly planeNormal = new THREE.Vector3(0, 0, 1);
  private readonly pointerHitWorld = new THREE.Vector3(0, 0, 0);
  private readonly pointerLocal = new THREE.Vector3(0, 0, 0);
  private readonly prevPointerLocal = new THREE.Vector3(0, 0, 0);
  private readonly pointerVel = new THREE.Vector3(0, 0, 0);
  private readonly invGroupQuat = new THREE.Quaternion();
  private readonly groupCenterWorld = new THREE.Vector3(0, 0, 0);
  private readonly pulseOrigin = new THREE.Vector3(0, 0, 0);

  // Camera orbit, pan, zoom & momentum state
  private yaw = 0;
  private pitch = 0.06;
  private targetYaw = 0;
  private targetPitch = 0.06;
  private yawVel = 0;
  private pitchVel = 0;
  private panX = 0;
  private panY = 0;
  private targetPanX = 0;
  private targetPanY = 0;
  private stageOffsetY = 0;
  private targetStageOffsetY = 0;
  private camDistance = 7.4;
  private targetCamDistance = 7.4;
  private isDragging = false;
  private dragMode: 'orbit' | 'pan' = 'orbit';
  private pointerDownX = 0;
  private pointerDownY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerActive = 0;
  private pointerInside = false;
  private clickPulseProgress = 0;
  private clickPulseStrength = 0;
  private userHasZoomed = false;

  // Simulation / morph / lifecycle state
  private readonly isSoftwareGl: boolean;
  private readonly rendererString: string;
  private qualityLevel: ParticleQualityLevel;
  private currentParticleCount = 0;
  private renderedParticleCount = 0;
  private activeMorphShape: MorphShapeId = 'atomic_sphere';
  private activeMorphLabel = MORPH_SHAPE_CATALOG.atomic_sphere.label;
  private activeHeadCenter: [number, number, number] = [0, 0, 0];
  private activeHasFace = false;
  private activeBounds: ShapeBoundingBox = { ...DEFAULT_SPHERE_BOUNDS };
  private morphAmount = 0;
  private targetMorphAmount = 0;
  private flapBoostTimer = 0;
  private lastTransformMs = 0;
  private curDispersion = 0;
  private lastColorUploadMs = 0;
  private lastPaletteSig = '';
  private lastTelemetryMs = 0;
  private lastDiagnostics: SphereDiagnosticsData | null = null;
  private rafId: number | null = null;
  private disposed = false;
  private renderPaused = false;
  private lastDormant = false;
  private lastFrameMs = 0;
  private resizeObserver: ResizeObserver | null = null;
  private contextLostHandler: ((e: Event) => void) | null = null;
  private contextRestoredHandler: (() => void) | null = null;
  private cleanupListeners: Array<() => void> = [];
  private activeSoftwareSync: WebGLSync | null = null;

  constructor(
    container: HTMLElement,
    stateRef: MutableRefObject<AtomicEngineState>,
    onTelemetry: (t: EngineTelemetry) => void,
    sampleAudioRef?: MutableRefObject<(() => Readonly<AudioMetricsFrame>) | undefined>,
    identityController?: VISIONIdentityController,
  ) {
    this.container = container;
    this.stateRef = stateRef;
    this.onTelemetry = onTelemetry;
    this.sampleAudioRef = sampleAudioRef;
    this.identity = identityController ?? new VISIONIdentityController();

    const glInfo = detectSoftwareWebGL();
    this.isSoftwareGl = glInfo.isSoftware;
    this.rendererString = glInfo.rendererString;
    this.qualityLevel = mapLegacyPresetToQualityLevel(stateRef.current.particleEngine.qualityPreset);
    this.budgetController = new SpherePerformanceBudgetController(this.qualityLevel, this.isSoftwareGl);

    const width = Math.max(1, container.clientWidth || 640);
    const height = Math.max(1, container.clientHeight || 480);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60);
    this.camera.position.set(0, 0.25, this.camDistance);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true, // allows clean visual verification screenshots
    });
    const maxPixelRatio = this.isSoftwareGl ? 1 : Math.min(2, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(maxPixelRatio);
    this.renderer.setSize(width, height, false);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.NoToneMapping;

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(canvas);

    this.sphereGroup = new THREE.Group();
    this.scene.add(this.sphereGroup);
    this.scene.add(this.visualEngine.factory.root);

    // Context loss & restoration safeguards
    this.contextLostHandler = (ev: Event) => {
      ev.preventDefault();
      this.gpuResources.markContextLost();
    };
    this.contextRestoredHandler = () => {
      this.gpuResources.markContextRestored();
      this.rebuildParticleSystem(this.currentParticleCount);
      this.buildParticleGround();
    };
    canvas.addEventListener('webglcontextlost', this.contextLostHandler);
    canvas.addEventListener('webglcontextrestored', this.contextRestoredHandler);

    // Compute initial immersive viewport framing from true sphere bounds in the clear sky stage
    this.fitCameraToBounds(this.activeBounds, true);

    // Build orbital energy rings, GPU particle ground + initial particle universe
    this.buildOrbitalRings();
    this.buildParticleGround();
    const initialCount = this.budgetController.getAllocatableCount(this.isSoftwareGl);
    this.rebuildParticleSystem(initialCount);

    // Attach interaction & resize listeners
    this.bindInteractions(canvas);
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Kick off render loop
    this.lastFrameMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.scheduleNextFrame();
  }

  private buildOrbitalRings(): void {
    const specs = [
      { radius: 1.92, tube: 0.0085, tiltX: 1.18, tiltZ: 0.28, spin: 0.34, speed: 1.15, phase: 0.0, opacity: 0.42 },
      { radius: 2.18, tube: 0.0065, tiltX: -1.04, tiltZ: 0.65, spin: -0.26, speed: 0.85, phase: 2.1, opacity: 0.32 },
      { radius: 2.45, tube: 0.0045, tiltX: 0.48, tiltZ: -1.12, spin: 0.19, speed: 0.62, phase: 4.0, opacity: 0.22 },
    ];
    for (const s of specs) {
      const geo = new THREE.TorusGeometry(s.radius, s.tube, 8, 128);
      const mat = createOrbitRingMaterial('#3b82f6', '#7c3aed', s.speed, s.phase, s.opacity);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.set(s.tiltX, 0, s.tiltZ);
      this.sphereGroup.add(mesh);
      this.orbitalRings.push({ mesh, mat, baseTiltX: s.tiltX, baseTiltZ: s.tiltZ, spin: s.spin });
      this.gpuResources.recordAllocation(`ring-${s.radius}`, 128 * 8 * 32);
    }
  }

  private buildParticleGround(): void {
    if (this.groundPoints) {
      this.scene.remove(this.groundPoints);
    }
    this.groundGeometry?.dispose();
    this.groundMaterial?.dispose();

    // Hardware-adaptive ground particle count (smooth on RTX 3050 & responsive on software GL)
    const targetGroundCount = this.isSoftwareGl ? 9_000 : 32_000;
    const buffers = buildParticleGroundBuffers(targetGroundCount);
    this.groundParticleCount = buffers.count;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(buffers.positions, 3));
    geo.setAttribute('aGroundMeta', new THREE.BufferAttribute(buffers.meta, 4));
    geo.setDrawRange(0, buffers.count);

    const mat = createParticleGroundMaterial(this.isSoftwareGl ? 1 : Math.min(2, window.devicePixelRatio || 1));
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.position.set(0, -1.85, -1.6);
    pts.rotation.x = 0.08; // gentle perspective tilt framing VISION above the living particle floor

    this.groundGeometry = geo;
    this.groundMaterial = mat;
    this.groundPoints = pts;
    this.scene.add(pts);
    this.gpuResources.recordAllocation('particle-ground', buffers.totalGpuBytes);
  }

  private rebuildParticleSystem(targetCount: number): void {
    const safeCount = clamp(Math.floor(targetCount), 1000, 1_000_000);
    // Respect 512 MB VRAM soft budget
    const estimatedBytes = safeCount * 36;
    const finalCount = this.gpuResources.canAllocate(estimatedBytes, 'atomic-universe-buffers')
      ? safeCount
      : Math.floor((this.gpuResources.getBudgetBytes() * 0.8) / 36);

    if (this.points) {
      this.sphereGroup.remove(this.points);
    }
    this.geometry?.dispose();
    this.material?.dispose();

    const alchemy = this.identity.getColourAlchemy();
    const buffers = this.universeEngine.buildBuffers(finalCount, alchemy, true);
    this.buffers = buffers;
    this.currentParticleCount = buffers.count;
    this.renderedParticleCount = buffers.count;
    this.lastPaletteSig = this.universeEngine.distributor.signature(alchemy);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(buffers.positions, 3));
    const colorAttr = new THREE.BufferAttribute(buffers.colorsRgb, 3, true); // normalized Uint8!
    geo.setAttribute('aColor', colorAttr);
    geo.setAttribute('aMeta', new THREE.BufferAttribute(buffers.meta, 4, true));
    geo.setAttribute('aMorphPos', new THREE.BufferAttribute(buffers.morphPositions, 3));
    geo.setAttribute('aMorphColor', new THREE.BufferAttribute(buffers.morphColorsRgb, 3, true));
    geo.setAttribute('aMorphMeta', new THREE.BufferAttribute(buffers.morphMeta, 2, true));
    geo.setDrawRange(0, buffers.count);

    const mat = createSphereShaderMaterial(this.isSoftwareGl ? 1 : Math.min(2, window.devicePixelRatio || 1));
    this.calibratePointSizing(mat, buffers.count);

    this.geometry = geo;
    this.material = mat;
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.sphereGroup.add(this.points);

    this.gpuResources.recordAllocation('atomic-universe-buffers', buffers.totalGpuBytes);

    // Re-apply active morph target seamlessly if currently morphed
    if (this.activeMorphShape !== 'atomic_sphere' && this.targetMorphAmount > 0.1) {
      void this.morphToShape(this.activeMorphShape, { source: 'system', keepTalking: true });
    }
  }

  /** Automatically calibrates particle size & alpha so 24K, 50K, 250K, 500K, and 1M all look luminous without whiteout mud. */
  private calibratePointSizing(mat: THREE.ShaderMaterial, count: number): void {
    const userSize = clamp(this.stateRef.current.appearance.particleSize ?? 1.0, 0.5, 2.2);
    if (count >= 750_000) {
      mat.uniforms.uBaseSize.value = 1.05 * userSize;
      mat.uniforms.uDensityAlphaScale.value = 0.34;
    } else if (count >= 400_000) {
      mat.uniforms.uBaseSize.value = 1.25 * userSize;
      mat.uniforms.uDensityAlphaScale.value = 0.44;
    } else if (count >= 200_000) {
      mat.uniforms.uBaseSize.value = 1.48 * userSize;
      mat.uniforms.uDensityAlphaScale.value = 0.56;
    } else if (count >= 80_000) {
      mat.uniforms.uBaseSize.value = 1.85 * userSize;
      mat.uniforms.uDensityAlphaScale.value = 0.72;
    } else if (count >= 40_000) {
      mat.uniforms.uBaseSize.value = 2.3 * userSize;
      mat.uniforms.uDensityAlphaScale.value = 0.85;
    } else {
      // Software GL 24K mode remains crisp, vibrant, and unmistakable
      mat.uniforms.uBaseSize.value = 3.25 * userSize;
      mat.uniforms.uDensityAlphaScale.value = 0.94;
    }
  }

  private projectPointerToLocal(clientX: number, clientY: number, rect: DOMRect): boolean {
    if (rect.width <= 0 || rect.height <= 0) return false;
    this.pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -(((clientY - rect.top) / rect.height) * 2 - 1),
    );
    this.camera.getWorldDirection(this.planeNormal);
    this.planeNormal.negate();
    this.sphereGroup.getWorldPosition(this.groupCenterWorld);
    this.interactionPlane.setFromNormalAndCoplanarPoint(this.planeNormal, this.groupCenterWorld);
    this.pointerRaycaster.setFromCamera(this.pointerNdc, this.camera);
    if (!this.pointerRaycaster.ray.intersectPlane(this.interactionPlane, this.pointerHitWorld)) {
      return false;
    }
    this.pointerHitWorld.sub(this.groupCenterWorld);
    this.invGroupQuat.copy(this.sphereGroup.quaternion).invert();
    this.pointerLocal.copy(this.pointerHitWorld).applyQuaternion(this.invGroupQuat);
    return true;
  }

  private bindInteractions(canvas: HTMLCanvasElement): void {
    const onPointerDown = (e: PointerEvent) => {
      if (e.button === 2 || e.button === 1 || e.shiftKey) {
        this.dragMode = 'pan';
      } else {
        this.dragMode = 'orbit';
      }
      this.isDragging = true;
      this.pointerDownX = e.clientX;
      this.pointerDownY = e.clientY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.yawVel = 0;
      this.pitchVel = 0;
      this.pointerInside = true;
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const inside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;
      this.pointerInside = inside;

      const mouseSens = clamp(this.stateRef.current.particleEngine.mouseSensitivity ?? 1.0, 0, 2.5);
      if (inside && this.projectPointerToLocal(e.clientX, e.clientY, rect)) {
        const vx = clamp((this.pointerLocal.x - this.prevPointerLocal.x) * 14, -2.5, 2.5);
        const vy = clamp((this.pointerLocal.y - this.prevPointerLocal.y) * 14, -2.5, 2.5);
        const vz = clamp((this.pointerLocal.z - this.prevPointerLocal.z) * 14, -2.5, 2.5);
        this.pointerVel.set(vx, vy, vz);
        this.prevPointerLocal.copy(this.pointerLocal);
        this.pointerActive = Math.min(1.0, Math.max(this.pointerActive, 0.72 * Math.min(1.4, mouseSens)));
        if (this.groundPoints && this.pointerRaycaster.ray.intersectPlane(this.groundPlane, this.groundHitWorld)) {
          this.groundHitWorld.x -= this.groundPoints.position.x;
          this.groundHitWorld.z -= this.groundPoints.position.z;
          this.groundPointerActive = Math.min(1.0, Math.max(this.groundPointerActive, 0.9 * Math.min(1.3, mouseSens)));
        }
      }

      if (!this.isDragging) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      if (this.dragMode === 'pan') {
        const panScale = this.camDistance * 0.0014;
        this.targetPanX = clamp(this.targetPanX + dx * panScale, -2.4, 2.4);
        this.targetPanY = clamp(this.targetPanY - dy * panScale, -2.0, 2.0);
      } else {
        const rotSpeed = clamp(this.stateRef.current.particleEngine.rotationSpeed ?? 1.0, 0.2, 2.5);
        const dYaw = clamp(dx * 0.0068 * rotSpeed, -0.45, 0.45);
        const dPitch = clamp(dy * 0.0058 * rotSpeed, -0.35, 0.35);
        this.targetYaw += dYaw;
        this.targetPitch = clamp(this.targetPitch + dPitch, -1.25, 1.25);
        // Smooth damped angular velocity for drag momentum after release (capped to prevent runaway spin)
        this.yawVel = clamp(this.yawVel * 0.45 + dYaw * 5.2, -2.6, 2.6);
        this.pitchVel = clamp(this.pitchVel * 0.45 + dPitch * 5.2, -2.0, 2.0);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (this.isDragging && this.dragMode === 'orbit') {
        const moved = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
        if (moved < 6) {
          // True click on body -> trigger propagating 3D spherical energy shockwave!
          const rect = canvas.getBoundingClientRect();
          if (this.projectPointerToLocal(e.clientX, e.clientY, rect)) {
            this.triggerEnergyPulse(this.pointerLocal.x, this.pointerLocal.y, this.pointerLocal.z, 1.0);
          } else {
            this.triggerEnergyPulse(0, 0, 0, 1.0);
          }
        }
      }
      this.isDragging = false;
    };

    const onPointerLeave = () => {
      this.isDragging = false;
      this.pointerInside = false;
    };

    const onContextMenu = (e: MouseEvent) => {
      if (e.shiftKey) e.preventDefault();
    };

    const onDoubleClick = () => {
      this.resetCamera();
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const sens = clamp(this.stateRef.current.particleEngine.zoomSensitivity ?? 1.0, 0.25, 2.5);
      // Trackpad pinch sets ctrlKey with fine deltas; smooth wheel uses larger deltas
      const modeMult = e.ctrlKey ? 0.011 : e.deltaMode === 1 ? 0.14 : 0.0026;
      const delta = e.deltaY * modeMult * sens;
      const minDist = Math.max(1.85, this.activeBounds.radius * 1.15);
      const maxDist = Math.max(9.5, this.activeBounds.radius * 5.2);
      this.targetCamDistance = clamp(this.targetCamDistance + delta, minDist, maxDist);
      this.userHasZoomed = true;
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('contextmenu', onContextMenu);
    canvas.addEventListener('dblclick', onDoubleClick);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    this.cleanupListeners.push(() => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('dblclick', onDoubleClick);
      canvas.removeEventListener('wheel', onWheel);
    });
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || 640);
    const height = Math.max(1, this.container.clientHeight || 480);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    if (this.stateRef.current.particleEngine.autoFraming !== false && !this.userHasZoomed) {
      this.fitCameraToBounds(this.activeBounds, false);
    }
  }

  public syncVoiceState(voiceState?: VoiceEngineState, isAwake?: boolean): void {
    if (this.disposed) return;
    const isDormant =
      isAwake === false || voiceState === 'STANDBY' || voiceState === 'SLEEPING';
    if (this.lastDormant && !isDormant) {
      this.triggerEnergyPulse(0, 0, 0, 1.2);
      this.wakeRenderLoop();
    } else if (!isDormant && this.renderPaused) {
      this.wakeRenderLoop();
    } else if (isDormant && !this.lastDormant && this.renderPaused) {
      // ensure one smooth transition frame runs if woken externally
      this.wakeRenderLoop();
    }
    this.lastDormant = isDormant;
  }

  public wakeRenderLoop(): void {
    if (this.disposed || !this.renderPaused) return;
    this.renderPaused = false;
    this.lastFrameMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.scheduleNextFrame();
  }

  private scheduleNextFrame(): void {
    if (this.disposed || this.renderPaused) return;
    if (this.isSoftwareGl) {
      // Wait for software GL fenceSync before queueing next frame so SwiftShader stays responsive
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        if (this.activeSoftwareSync) {
          gl.deleteSync(this.activeSoftwareSync);
          this.activeSoftwareSync = null;
        }
        this.rafId = window.setTimeout(() => this.tick(), 33);
        return;
      }
      this.rafId = window.setTimeout(() => this.tick(), 40);
    } else {
      this.rafId = window.requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed || this.renderPaused) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const rawDtMs = Math.max(1, now - this.lastFrameMs);
    const dtSec = clamp(rawDtMs / 1000, 0.004, 0.08);
    this.lastFrameMs = now;

    if (!this.gpuResources.isContextLost()) {
      this.updateAndRender(dtSec, now, rawDtMs);
    }

    // Pause the render loop completely once dormant & settled so STANDBY consumes 0 GPU frames
    const st = this.stateRef.current;
    const isDormant =
      st.isAwake === false ||
      st.voiceEngineState === 'STANDBY' ||
      st.voiceEngineState === 'SLEEPING';
    const targetDisp = getDisintegrationTarget(st.disintegrationMode);
    const disintegrationSettled = Math.abs(this.curDispersion - targetDisp) <= 0.03;
    if (
      isDormant &&
      !this.visualEngine.isActive() &&
      this.visualEngine.getOverlayOpacity() <= 0.01 &&
      this.assemblyLevel <= 0.006 &&
      this.sleepLevel >= 0.94 &&
      disintegrationSettled
    ) {
      this.renderPaused = true;
      this.rafId = null;
      return;
    }

    this.scheduleNextFrame();
  }

  private updateAndRender(dtSec: number, nowMs: number, frameTimeMs: number): void {
    const st = this.stateRef.current;

    // 1. Sample strictly real Web Audio frame (zero random/fake values)
    const liveAudio = this.sampleAudioRef?.current ? this.sampleAudioRef.current() : ZERO_AUDIO;
    const speechSample = this.speechSync.sample(
      liveAudio,
      st.audioAnimation,
      dtSec,
      st.navarasa?.voiceReactivity ?? 1.0,
    );

    // 2. Step unified Navarasa 4-layer emotion + OKLCH Colour Alchemy controller
    const emotions: EmotionWeight[] =
      st.emotion.manualEmotion
        ? [{ id: st.emotion.manualEmotion, weight: 1.0 }]
        : st.emotionWeights && st.emotionWeights.length > 0
          ? st.emotionWeights
          : [{ id: st.visionEmotion, weight: 1.0 }];

    const idOut = this.identity.step(dtSec, {
      emotions,
      emotionAnimationEnabled: st.emotion.animationEnabled,
      emotionIntensity: st.emotion.intensity,
      emotionColorOverride: st.appearance.emotionColorOverride,
      colorBlending: st.appearance.colorBlending,
      customEmotionOverrides: st.emotion.customOverrides,
      operationalState: st.operationalState,
      voiceSessionState: st.voiceSessionState,
      explicitCognitiveActivity: st.cognitiveActivity,
      appearanceBrightness: st.appearance.brightness,
      appearanceGlow: st.appearance.glowIntensity,
      appearanceWaveIntensity: st.appearance.waveIntensity,
      audioFrame: liveAudio,
      audioAnimation: st.audioAnimation,
      rasaPaletteOverrides: st.navarasa?.rasaPaletteOverrides,
      colourIntensity: st.navarasa?.colourIntensity,
      restingColorHex: st.navarasa?.restingColorHex,
    });

    // 3. Disintegration & morph interpolation
    const targetDisp = getDisintegrationTarget(st.disintegrationMode);
    this.curDispersion += (targetDisp - this.curDispersion) * Math.min(1, dtSec * 3.4);
    this.morphAmount += (this.targetMorphAmount - this.morphAmount) * Math.min(1, dtSec * 2.8);
    if (this.flapBoostTimer > 0) this.flapBoostTimer = Math.max(0, this.flapBoostTimer - dtSec);

    // 4. Motion simulation parameters across all 12 real movements
    const sim = this.simulationEngine.step(dtSec, idOut.fourLayer, {
      appearanceBrightness: st.appearance.brightness,
      appearanceGlow: st.appearance.glowIntensity,
      appearanceWaveIntensity: st.appearance.waveIntensity,
      motionIntensityScale: (st.navarasa?.motionIntensity ?? 1.0) * (st.particleEngine.animationSpeed ?? 1.0),
      dispersionOverride: this.curDispersion,
      audioEnergy: speechSample.effectiveEnergy,
      audioBass: speechSample.effectiveBass,
      audioMid: speechSample.effectiveMid,
      audioHigh: speechSample.effectiveHigh,
      morphActive: this.morphAmount > 0.15,
    });

    const morphCatalogEntry = MORPH_SHAPE_CATALOG[this.activeMorphShape];
    const motionFrame = this.motionEngine.step({
      dtSec,
      profile: morphCatalogEntry?.motionProfile ?? 'atomic',
      emotion: idOut.state.primaryEmotion,
      fourLayer: idOut.fourLayer,
      speech: speechSample.motion,
      pointerX: this.pointerNdc.x * this.pointerActive,
      pointerY: this.pointerNdc.y * this.pointerActive,
      boostActive: this.flapBoostTimer > 0,
    });

    // 5. Adaptive particle budget tracking (drawRange honors real rendered count!)
    const budget = this.budgetController.recordFrame(
      frameTimeMs,
      this.isSoftwareGl,
      st.particleEngine.adaptiveRendering,
    );
    if (budget.tierChanged && this.qualityLevel === 'adaptive') {
      const nextCount = this.budgetController.getAllocatableCount(this.isSoftwareGl);
      if (Math.abs(nextCount - this.currentParticleCount) > 5_000) {
        this.rebuildParticleSystem(nextCount);
      }
    }

    const desiredRendered = this.buffers
      ? Math.max(1000, Math.floor(this.buffers.count * budget.budgetFactor))
      : 0;
    this.renderedParticleCount = desiredRendered;
    if (this.geometry) {
      this.geometry.setDrawRange(0, desiredRendered);
    }

    // 6. Push real OKLCH per-particle colours to GPU buffer when palette meaningfully shifts
    if (this.buffers && this.geometry) {
      const sig = this.universeEngine.distributor.signature(idOut.alchemy);
      const minGapMs = this.buffers.count > 200_000 ? 280 : this.buffers.count > 80_000 ? 110 : 48;
      if (sig !== this.lastPaletteSig && nowMs - this.lastColorUploadMs >= minGapMs) {
        const updated = this.universeEngine.distributor.writeParticleColorsUint8({
          targetRgb: this.buffers.colorsRgb,
          positions: this.buffers.positions,
          seeds: this.buffers.seeds,
          layers: this.buffers.layers,
          count: this.buffers.count,
          alchemy: idOut.alchemy,
          force: true,
        });
        if (updated) {
          const attr = this.geometry.getAttribute('aColor') as THREE.BufferAttribute;
          attr.needsUpdate = true;
          this.lastPaletteSig = sig;
          this.lastColorUploadMs = nowMs;
        }
      }
    }

    // 7. Update GPU shader uniforms (composable separated pipeline)
    const pe = st.particleEngine;
    const idleScale = clamp(pe.idleMotionIntensity ?? 1.0, 0, 2.0);
    const speakScale = clamp(pe.speakingIntensity ?? 1.15, 0, 2.0);
    const listenGlowGain = clamp(pe.listeningGlowIntensity ?? 1.15, 0, 2.0);
    const shapeAnimEnabled = pe.shapeSpecificAnimation !== false;

    const vs = st.voiceSessionState;
    const ve = st.voiceEngineState;
    const op = st.operationalState;
    const isSpeakingNow =
      speechSample.motion.speaking ||
      ve === 'SPEAKING' ||
      vs === 'speaking' ||
      op === 'speaking';
    const isTranscribingNow = !isSpeakingNow && ve === 'TRANSCRIBING';
    const isListeningNow =
      !isSpeakingNow &&
      (isTranscribingNow ||
        ve === 'LISTENING' ||
        ve === 'WAKING' ||
        ve === 'INTERRUPTED' ||
        vs === 'listening' ||
        vs === 'wake_detected' ||
        op === 'listening' ||
        op === 'audio_received');
    const isThinkingNow =
      !isSpeakingNow &&
      !isListeningNow &&
      (ve === 'THINKING' || ve === 'RESPONDING' || vs === 'processing' || op === 'thinking');
    const isErrorNow = ve === 'ERROR';
    const isSleepNow =
      !isSpeakingNow &&
      !isListeningNow &&
      !isThinkingNow &&
      (ve === 'STANDBY' || ve === 'SLEEPING' || st.isAwake === false || op === 'sleep');

    // Smooth expression weight transitions (never snap harshly between states)
    const stateLerp = Math.min(1, dtSec * 4.8);
    const listenTarget = isTranscribingNow ? 1.15 : isListeningNow ? 1 : 0;
    this.listeningLevel += (listenTarget - this.listeningLevel) * stateLerp;
    this.thinkingLevel += ((isThinkingNow ? 1 : isErrorNow ? 0.55 : 0) - this.thinkingLevel) * stateLerp;
    this.speakingLevel += ((isSpeakingNow ? 1 : 0) - this.speakingLevel) * stateLerp;
    this.sleepLevel += ((isSleepNow ? 1 : 0) - this.sleepLevel) * Math.min(1, dtSec * 3.2);

    // Ground <-> Sphere assembly transition:
    // Dormant (STANDBY / SLEEPING / isAwake === false) collapses ALL particles to ground
    // and then pauses the animation loop; WAKING reassembles smoothly into the living sphere.
    const targetAssembly =
      st.isAwake === false || ve === 'STANDBY' || ve === 'SLEEPING' ? 0 : 1;
    const assemblySpeed = targetAssembly > this.assemblyLevel ? 2.1 : 2.8;
    if (Math.abs(targetAssembly - this.assemblyLevel) < 0.004) {
      this.assemblyLevel = targetAssembly;
    } else {
      this.assemblyLevel += (targetAssembly - this.assemblyLevel) * Math.min(1, dtSec * assemblySpeed);
    }

    // Strictly real Web Audio FFT/RMS energy from local Kokoro-82M output (zero fake waves)
    const liveMicLevel = isListeningNow && liveAudio.source === 'mic' ? clamp(liveAudio.intensity, 0, 1) : 0;
    const outEnergy = liveAudio.source === 'output' ? speechSample.effectiveEnergy : 0;
    const outBass = liveAudio.source === 'output' ? speechSample.effectiveBass : 0;
    const outMid = liveAudio.source === 'output' ? speechSample.effectiveMid : 0;
    const outHigh = liveAudio.source === 'output' ? speechSample.effectiveHigh : 0;

    const effectiveShapeMotion = shapeAnimEnabled
      ? isSpeakingNow
        ? Math.max(0.4, speakScale)
        : Math.max(0.15, idleScale)
      : 0.0;

    // Advance propagating 3D click shockwave pulse
    if (this.clickPulseStrength > 0.005) {
      this.clickPulseProgress += dtSec * 1.15;
      if (this.clickPulseProgress >= 1.0) {
        this.clickPulseProgress = 0;
        this.clickPulseStrength = 0;
      }
    }

    // Smoothly decay pointer velocity trail & hover activity
    this.pointerVel.multiplyScalar(Math.exp(-dtSec * 6.5));
    if (!this.pointerInside && !this.isDragging) {
      this.pointerActive = Math.max(0, this.pointerActive - dtSec * 2.2);
      this.groundPointerActive = Math.max(0, this.groundPointerActive - dtSec * 1.4);
    } else {
      this.groundPointerActive = Math.max(0, this.groundPointerActive - dtSec * 0.45);
    }

    if (this.material) {
      const u = this.material.uniforms;
      u.uTime.value = sim.time;
      u.uBodyScale.value = clamp(pe.bodyScale ?? 1.0, 0.65, 1.45);
      u.uOrbitalSpeed.value = sim.orbitalSpeed * Math.max(0.25, idleScale);
      u.uWaveIntensity.value = pe.enableWaves ? sim.waveIntensity : 0.12;
      u.uWaveSpeed.value = sim.waveSpeed;
      u.uRadialScale.value = sim.radialScale;
      u.uTurbulence.value = sim.turbulence;
      u.uAttraction.value = sim.attraction;
      u.uDispersion.value = sim.dispersion;
      u.uFlowIntensity.value = sim.flowIntensity;
      u.uEnergyLevel.value = sim.energyLevel;
      u.uPulseStrength.value = sim.pulseStrength;
      u.uMorphAmount.value = this.morphAmount;
      u.uAudioEnergy.value = outEnergy * speakScale;
      u.uAudioBass.value = outBass * speakScale;
      u.uAudioMid.value = outMid * speakScale;
      u.uAudioHigh.value = outHigh * speakScale;
      u.uIridescence.value = idOut.alchemy.iridescence;
      u.uWaveColourShift.value = idOut.alchemy.waveColourShift;
      u.uBrightness.value = sim.brightness;
      u.uGlow.value = sim.glow;
      u.uHeadPivot.value.set(
        this.activeHeadCenter[0],
        this.activeHeadCenter[1],
        this.activeHeadCenter[2],
      );
      u.uHasFace.value = this.activeHasFace ? 1.0 : 0.0;
      u.uGestureArm.value = motionFrame.gestureArm;
      u.uShapeMotionIntensity.value = effectiveShapeMotion;

      // Local 3D mouse interaction uniforms (sensitivity scaled cleanly)
      const mouseSens = clamp(pe.mouseSensitivity ?? 1.0, 0, 2.5);
      u.uPointerWorld.value.copy(this.pointerLocal);
      u.uPointerVel.value.copy(this.pointerVel);
      u.uPointerActive.value = this.pointerActive * Math.min(1.5, mouseSens);
      u.uPointerRadius.value = clamp(pe.mouseRadius ?? 0.95, 0.3, 2.4);
      u.uPointerAttract.value = clamp(pe.mouseAttraction ?? 0.45, 0, 2.0);
      u.uPointerRepel.value = clamp(pe.mouseRepulsion ?? 0.65, 0, 2.0);
      u.uPointerDeform.value = clamp(pe.mouseDeformStrength ?? 0.75, 0, 2.0);

      // Click shockwave pulse uniforms
      u.uPulseOrigin.value.copy(this.pulseOrigin);
      u.uClickPulseProgress.value = this.clickPulseProgress;
      u.uClickPulseStrength.value = this.clickPulseStrength;

      u.uMotionMode.value = sim.motionModeIndex;
      u.uShapeBias.value.set(
        motionFrame.headYaw,
        motionFrame.headPitch,
        motionFrame.eyeBlink,
        motionFrame.mouthOpen * speakScale,
      );
      u.uShapeMotion.value.set(
        motionFrame.wingFlap,
        motionFrame.petalOpen,
        motionFrame.bodyBob,
        motionFrame.earTwitch,
      );
      u.uShapeExtra.value.set(
        motionFrame.spiralSpin,
        motionFrame.flameFlicker,
        motionFrame.breathPhase,
        motionFrame.planetSpin,
      );
      const [s0, s1, s2, s3] = idOut.alchemy.stopRgb;
      u.uStop0.value.setRGB(s0.r, s0.g, s0.b);
      u.uStop1.value.setRGB(s1.r, s1.g, s1.b);
      u.uStop2.value.setRGB(s2.r, s2.g, s2.b);
      u.uStop3.value.setRGB(s3.r, s3.g, s3.b);
      u.uHighlight.value.setRGB(
        idOut.alchemy.highlightRgb.r,
        idOut.alchemy.highlightRgb.g,
        idOut.alchemy.highlightRgb.b,
      );
      u.uListeningGlow.value = this.listeningLevel;
      u.uMicLevel.value = liveMicLevel;
      u.uThinkingLevel.value = this.thinkingLevel;
      u.uSpeakingLevel.value = this.speakingLevel;
      u.uSleepLevel.value = this.sleepLevel;
      u.uListeningGlowGain.value = listenGlowGain;
      const visualFade = this.visualEngine.getOverlayOpacity();
      u.uAssembly.value = this.assemblyLevel * Math.max(0.06, 1 - visualFade * 0.94);
      u.uGroundLocalY.value = -1.85 - (this.panY + this.stageOffsetY);
      this.calibratePointSizing(this.material, this.currentParticleCount);
    }

    // 7a-2. Advance AI-powered contextual visual explanation engine
    this.visualEngine.update(dtSec, outEnergy * speakScale);
    const visualFade = this.visualEngine.getOverlayOpacity();
    if (this.points) {
      this.points.visible = visualFade < 0.97;
    }
    const camCue = this.visualEngine.getCameraCue();
    if (camCue && !this.isDragging) {
      this.visualEngine.factory.root.position.set(
        camCue.offset[0] * 0.5,
        camCue.offset[1] * 0.5 + 0.36,
        camCue.offset[2] * 0.5,
      );
      if (!this.userHasZoomed) {
        const baseVisualDist = 8.4 / Math.max(0.65, Math.min(1.8, camCue.zoom));
        this.targetCamDistance = clamp(baseVisualDist, 4.4, 11.8);
      }
    }

    // 7b. Sync GPU-rendered perspective particle ground beneath VISION
    if (this.groundPoints && this.groundMaterial) {
      const groundEnabled = pe.particleGroundEnabled !== false;
      this.groundPoints.visible = groundEnabled;
      if (groundEnabled) {
        const groundAnim = pe.particleGroundAnimation !== false;
        if (groundAnim) {
          this.groundTime += dtSec * (pe.animationSpeed ?? 1.0);
        }
        const gu = this.groundMaterial.uniforms;
        const [gs0, gs1, gs2] = idOut.alchemy.stopRgb;
        gu.uTime.value = this.groundTime;
        gu.uIntensity.value = clamp(pe.particleGroundIntensity ?? 1.0, 0, 2.0);
        gu.uAnimate.value = groundAnim ? 1.0 : 0.0;
        gu.uAudioEnergy.value = outEnergy * speakScale;
        gu.uAudioBass.value = outBass * speakScale;
        gu.uAudioMid.value = outMid * speakScale;
        gu.uListeningGlow.value = this.listeningLevel * listenGlowGain;
        gu.uMicLevel.value = liveMicLevel;
        gu.uThinkingLevel.value = this.thinkingLevel;
        gu.uSpeakingLevel.value = this.speakingLevel;
        gu.uSleepLevel.value = this.sleepLevel;
        gu.uPointerGround.value.copy(this.groundHitWorld);
        gu.uPointerActive.value = this.groundPointerActive;
        gu.uPulseProgress.value = this.clickPulseProgress;
        gu.uPulseStrength.value = this.clickPulseStrength;
        gu.uStop0.value.setRGB(gs0.r, gs0.g, gs0.b);
        gu.uStop1.value.setRGB(gs1.r, gs1.g, gs1.b);
        gu.uStop2.value.setRGB(gs2.r, gs2.g, gs2.b);
        gu.uHighlight.value.setRGB(
          idOut.alchemy.highlightRgb.r,
          idOut.alchemy.highlightRgb.g,
          idOut.alchemy.highlightRgb.b,
        );
      }
    }

    // 8. Sync orbital rings to live Colour Alchemy + assembly state
    const ringAssembly = clamp((this.assemblyLevel - 0.35) / 0.65, 0, 1);
    const showOrbitals =
      pe.enableOrbitals &&
      this.morphAmount < 0.72 &&
      ringAssembly > 0.01 &&
      visualFade < 0.45;
    const [s0, s1, s2] = idOut.alchemy.stopRgb;
    for (let i = 0; i < this.orbitalRings.length; i++) {
      const ring = this.orbitalRings[i];
      ring.mesh.visible = showOrbitals;
      if (!showOrbitals) continue;
      ring.mat.uniforms.uTime.value = sim.time;
      ring.mat.uniforms.uColorA.value.setRGB(s0.r, s0.g, s0.b);
      ring.mat.uniforms.uColorB.value.setRGB(
        i === 0 ? s1.r : s2.r,
        i === 0 ? s1.g : s2.g,
        i === 0 ? s1.b : s2.b,
      );
      ring.mat.uniforms.uOpacity.value =
        (i === 0 ? 0.36 : i === 1 ? 0.26 : 0.18) *
        (1 - this.morphAmount * 0.9) *
        ringAssembly *
        Math.max(0, 1 - visualFade * 1.4);
      const ringScale = 0.85 + 0.15 * ringAssembly;
      ring.mesh.scale.setScalar(ringScale);
      ring.mesh.rotation.y += ring.spin * sim.orbitalSpeed * dtSec;
      ring.mesh.rotation.x = ring.baseTiltX + Math.sin(sim.time * 0.25 + i) * 0.06;
    }

    // 9. Smooth camera orbit, momentum damping, pan & auto-framing distance
    if (!this.isDragging) {
      const momentumFactor = clamp(pe.momentum ?? 0.9, 0, 0.98);
      if (Math.abs(this.yawVel) > 0.001 || Math.abs(this.pitchVel) > 0.001) {
        this.targetYaw += this.yawVel * dtSec;
        this.targetPitch = clamp(this.targetPitch + this.pitchVel * dtSec, -1.25, 1.25);
        const damp = Math.pow(Math.max(0.05, momentumFactor), dtSec * 14);
        this.yawVel *= damp;
        this.pitchVel *= damp;
      } else {
        // Gentle idle turntable for sphere/cosmic forms; keep humans/faces facing user softly!
        const isFrontFacing =
          this.activeMorphShape !== 'atomic_sphere' &&
          (this.activeHasFace || this.activeMorphShape === 'human' || this.activeMorphShape === 'man' || this.activeMorphShape === 'woman');
        if (isFrontFacing) {
          this.targetYaw += Math.sin(sim.time * 0.35) * dtSec * 0.03 * idleScale;
        } else {
          this.targetYaw += dtSec * 0.065 * sim.orbitalSpeed * idleScale;
        }
      }
    }
    this.yaw += (this.targetYaw - this.yaw) * Math.min(1, dtSec * 6.5);
    this.pitch += (this.targetPitch - this.pitch) * Math.min(1, dtSec * 6.5);
    this.panX += (this.targetPanX - this.panX) * Math.min(1, dtSec * 6.5);
    this.panY += (this.targetPanY - this.panY) * Math.min(1, dtSec * 6.5);
    this.stageOffsetY += (this.targetStageOffsetY - this.stageOffsetY) * Math.min(1, dtSec * 5.2);
    this.camDistance += (this.targetCamDistance - this.camDistance) * Math.min(1, dtSec * 5.2);

    this.sphereGroup.rotation.y = this.yaw;
    this.sphereGroup.rotation.x = this.pitch;
    this.sphereGroup.position.set(this.panX, this.panY + this.stageOffsetY, 0);
    this.camera.position.set(0, 0, this.camDistance);

    // 10. Render frame
    this.renderer.render(this.scene, this.camera);

    // 11. Emit honest diagnostics telemetry (~4 Hz max so React never stalls)
    if (nowMs - this.lastTelemetryMs >= 250) {
      this.lastTelemetryMs = nowMs;
      const diag = buildSphereDiagnostics({
        configuredTarget: this.budgetController.getConfiguredTarget(),
        allocatedParticles: this.currentParticleCount,
        activeParticles: this.currentParticleCount,
        renderedParticles: this.renderedParticleCount,
        avgFps: budget.avgFps,
        instantFps: Math.min(240, 1000 / Math.max(1, frameTimeMs)),
        frameTimeMs: budget.avgFrameTimeMs,
        estimatedGpuMemoryBytes: this.gpuResources.getTotalBytes(),
        vramBudgetBytes: this.gpuResources.getBudgetBytes(),
        qualityLevel: this.qualityLevel,
        effectiveQualityTier: this.budgetController.getEffectiveTier(),
        adaptiveEnabled: st.particleEngine.adaptiveRendering,
        backend: 'WebGL2',
        rendererString: this.rendererString,
        isSoftwareGl: this.isSoftwareGl,
        contextLost: this.gpuResources.isContextLost(),
        contextRecoveries: this.gpuResources.getContextRecoveries(),
        activeMorphShape: this.activeMorphShape,
        activeMorphLabel: this.activeMorphLabel,
        morphAmount: this.morphAmount,
        activeAtomicShape: idOut.state.activeShape,
        fourLayer: idOut.fourLayer,
        alchemy: idOut.alchemy,
        audio: {
          source: liveAudio.source,
          micActive: liveAudio.source === 'mic',
          outputActive: liveAudio.source === 'output',
          workletActive: false,
          rms: Number(liveAudio.rms.toFixed(3)),
          peak: Number(liveAudio.peak.toFixed(3)),
          low: Number(liveAudio.low.toFixed(3)),
          mid: Number(liveAudio.mid.toFixed(3)),
          high: Number(liveAudio.high.toFixed(3)),
          voiceActive: liveAudio.voiceActive,
        },
        lastTransformMs: this.lastTransformMs,
      });
      this.lastDiagnostics = diag;

      this.onTelemetry({
        activeParticles: diag.renderedParticles,
        targetCapacity: diag.configuredTarget,
        configuredTarget: diag.configuredTarget,
        allocatedParticles: diag.allocatedParticles,
        renderedParticles: diag.renderedParticles,
        groundParticles:
          st.particleEngine.particleGroundEnabled !== false ? this.groundParticleCount : 0,
        frameTimeMs: diag.frameTimeMs,
        qualityLevel: diag.qualityLevel,
        estimatedGpuMemoryBytes: diag.estimatedGpuMemoryBytes,
        vramBudgetBytes: diag.vramBudgetBytes,
        dominantRasa: diag.dominantRasa,
        secondaryRasa: diag.secondaryRasa,
        fusionLabel: diag.colourAlchemy.fusionLabel,
        motionMode: diag.motionMode,
        fps: Math.round(diag.avgFps),
        backend: diag.backend,
        isSoftwareGl: diag.isSoftwareGl,
        disintegrationAmount: Number(this.curDispersion.toFixed(2)),
        zoomLevel: Number((5.4 / Math.max(1, this.camDistance)).toFixed(2)),
        activeShape: idOut.state.activeShape,
        colorProfile: idOut.state.colorProfile,
        primaryColor: diag.colourAlchemy.dominantHex,
        secondaryColor: diag.colourAlchemy.secondaryHex,
        accentColor: diag.colourAlchemy.accentHex,
        transitionActive: idOut.state.transitioning,
        morphShape: this.activeMorphShape,
        morphLabel: this.activeMorphLabel,
        morphAmount: Number(this.morphAmount.toFixed(2)),
        universeMetrics: this.getUniverseMetrics(),
      });
    }
  }

  public resetCamera(): void {
    this.targetYaw = 0;
    this.targetPitch = 0.06;
    this.yawVel = 0;
    this.pitchVel = 0;
    this.targetPanX = 0;
    this.targetPanY = 0;
    this.userHasZoomed = false;
    this.fitCameraToBounds(this.activeBounds, false);
  }

  public fitCameraToBounds(bounds: ShapeBoundingBox = this.activeBounds, immediate = false): void {
    const scale = clamp(this.stateRef.current.particleEngine.bodyScale ?? 1.0, 0.65, 1.45);
    const scaledBounds: ShapeBoundingBox = {
      min: [bounds.min[0] * scale, bounds.min[1] * scale, bounds.min[2] * scale],
      max: [bounds.max[0] * scale, bounds.max[1] * scale, bounds.max[2] * scale],
      center: [bounds.center[0] * scale, bounds.center[1] * scale, bounds.center[2] * scale],
      size: [bounds.size[0] * scale, bounds.size[1] * scale, bounds.size[2] * scale],
      radius: bounds.radius * scale,
    };
    const fill = this.activeMorphShape === 'atomic_sphere' ? 0.66 : 0.54;
    const dist = computeFramedCameraDistance(scaledBounds, this.camera.fov, this.camera.aspect, fill);
    const vFovRad = (clamp(this.camera.fov, 20, 90) * Math.PI) / 180;
    const visibleHeight = 2 * dist * Math.tan(vFovRad * 0.5);
    // Keep the living body framed cleanly in the clear upper stage above the VISION wordmark & composer
    const stageBias = this.activeMorphShape === 'atomic_sphere' ? 0.14 : 0.17;
    const offsetY = visibleHeight * stageBias - scaledBounds.center[1];
    this.targetCamDistance = dist;
    this.targetStageOffsetY = offsetY;
    if (immediate) {
      this.camDistance = dist;
      this.stageOffsetY = offsetY;
      this.sphereGroup.position.set(this.panX, this.panY + this.stageOffsetY, 0);
      this.camera.position.set(0, 0, dist);
    }
  }

  public triggerEnergyPulse(x = 0, y = 0, z = 0, strength = 1.0): void {
    this.pulseOrigin.set(x, y, z);
    this.clickPulseProgress = 0.01;
    this.clickPulseStrength = clamp(strength, 0.2, 2.0);
  }

  public getCameraState(): {
    yaw: number;
    pitch: number;
    distance: number;
    panX: number;
    panY: number;
    bounds: ShapeBoundingBox;
  } {
    return {
      yaw: this.yaw,
      pitch: this.pitch,
      distance: this.camDistance,
      panX: this.panX,
      panY: this.panY,
      bounds: this.activeBounds,
    };
  }

  public updateQualityPreset(preset: ParticleQualityPreset): void {
    const mapped = mapLegacyPresetToQualityLevel(preset);
    if (mapped === this.qualityLevel) return;
    this.qualityLevel = mapped;
    this.budgetController.setQualityLevel(mapped, this.isSoftwareGl);
    const nextCount = this.budgetController.getAllocatableCount(this.isSoftwareGl);
    this.rebuildParticleSystem(nextCount);
  }

  public setNavarasaOverride(vector: Partial<NavarasaVector> | null, label?: string): void {
    this.identity.applyNavarasaOverride(vector, label);
    this.lastPaletteSig = ''; // force immediate per-particle GPU colour upload next frame
  }

  public setExplicitColorOverride(
    primaryHex: string | null,
    secondaryHex?: string,
    accentHex?: string,
    label?: string,
  ): void {
    this.identity.setExplicitColorOverride(primaryHex, secondaryHex, accentHex, label);
    this.lastPaletteSig = '';
  }

  public getDiagnostics(): SphereDiagnosticsData | null {
    return this.lastDiagnostics;
  }

  public getRenderedParticleCount(): number {
    return this.renderedParticleCount;
  }

  public getActiveMorphShape(): MorphShapeId {
    return this.activeMorphShape;
  }

  public getActiveMorphLabel(): string {
    return this.activeMorphLabel;
  }

  public triggerWingFlap(durationSec = 5.0): void {
    this.flapBoostTimer = Math.max(this.flapBoostTimer, durationSec);
  }

  public getPhysicalSnapshot(listening = false, speaking = false): SpherePhysicalSnapshot {
    return this.identity.getPhysicalSnapshot({
      morphShape: this.activeMorphShape,
      morphLabel: this.activeMorphLabel,
      morphAmount: this.morphAmount,
      listening,
      speaking,
      diagnostics: this.lastDiagnostics ?? undefined,
    });
  }

  public getUniverseMetrics(): ParticleUniverseMetrics {
    const tierRaw = this.budgetController.getEffectiveTier();
    const mappedTier: ParticleUniverseMetrics['qualityTier'] =
      this.qualityLevel === 'adaptive'
        ? 'adaptive'
        : tierRaw === 'performance'
          ? 'eco'
          : tierRaw === 'medium'
            ? 'balanced'
            : tierRaw;
    return {
      universeCapacity: this.budgetController.getConfiguredTarget(),
      allocatedCapacity: this.currentParticleCount,
      residentGpuParticles: this.currentParticleCount,
      activeSimulatedParticles: this.currentParticleCount,
      renderedThisFrame: this.renderedParticleCount,
      totalChunks: 1,
      residentChunks: 1,
      chunkSize: this.currentParticleCount,
      estimatedGpuMemoryBytes: this.gpuResources.getTotalBytes(),
      backend: 'WebGL2',
      qualityTier: mappedTier,
      fps: this.budgetController.getAverageFps(),
      lastTransformMs: this.lastTransformMs,
    };
  }

  public async morphToShape(
    shapeInput: MorphShapeId | string,
    options?: {
      customDescription?: string;
      reason?: string;
      source?: 'user' | 'voice' | 'ai' | 'system';
      keepTalking?: boolean;
      emotion?: EmotionId;
      flapBoost?: boolean;
    },
  ): Promise<{
    ok: boolean;
    shapeId: MorphShapeId;
    label: string;
    bounds?: ShapeBoundingBox;
    source?: string;
    cancelled?: boolean;
    durationMs: number;
    note?: string;
  }> {
    if (this.disposed) {
      return {
        ok: false,
        shapeId: this.activeMorphShape,
        label: this.activeMorphLabel,
        durationMs: 0,
      };
    }

    const resolved = resolveShapeInput(shapeInput, options?.customDescription);
    const shapeId = resolved.shapeId;
    const job = this.transformMemory.beginTransformJob(shapeId);
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();

    if (shapeId === 'atomic_sphere') {
      this.activeMorphShape = 'atomic_sphere';
      this.activeMorphLabel = MORPH_SHAPE_CATALOG.atomic_sphere.label;
      this.activeHeadCenter = [0, 0, 0];
      this.activeHasFace = false;
      this.activeBounds = { ...DEFAULT_SPHERE_BOUNDS };
      this.targetMorphAmount = 0;
      if (this.stateRef.current.particleEngine.autoFraming !== false) {
        this.userHasZoomed = false;
        this.fitCameraToBounds(this.activeBounds, false);
      }
      this.transformMemory.restoreOriginal(
        options?.source ?? 'user',
        options?.reason ?? 'Returned to original atomic form',
        options?.emotion ?? this.stateRef.current.visionEmotion,
      );
      this.transformMemory.finishJob(job.jobId);
      const dt = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
      this.lastTransformMs = dt;
      return {
        ok: true,
        shapeId: 'atomic_sphere',
        label: MORPH_SHAPE_CATALOG.atomic_sphere.label,
        bounds: this.activeBounds,
        source: 'procedural',
        durationMs: dt,
      };
    }

    try {
      const mesh = await this.shapeGenerator.generate(shapeId, {
        customDescription: options?.customDescription ?? resolved.customDescription,
        signal: job.controller.signal,
      });
      if (!this.transformMemory.isCurrentJob(job.jobId) || this.disposed) {
        return {
          ok: false,
          shapeId: this.activeMorphShape,
          label: this.activeMorphLabel,
          cancelled: true,
          durationMs: 0,
        };
      }

      // Sample up to 96K unique surface points for crisp anatomy/silhouettes,
      // mapping ALL rendered particles (up to 1M) smoothly onto those surfaces.
      const sampleCount = this.buffers ? Math.min(this.buffers.count, 96_000) : 24_000;
      const cloud = geometryToParticles(mesh, sampleCount);

      if (this.buffers && this.geometry) {
        this.universeEngine.applyMorphCloud(this.buffers, cloud, false);
        (this.geometry.getAttribute('aMorphPos') as THREE.BufferAttribute).needsUpdate = true;
        (this.geometry.getAttribute('aMorphColor') as THREE.BufferAttribute).needsUpdate = true;
        (this.geometry.getAttribute('aMorphMeta') as THREE.BufferAttribute).needsUpdate = true;
      }

      this.activeMorphShape = shapeId;
      this.activeMorphLabel = cloud.label || resolved.label || MORPH_SHAPE_CATALOG[shapeId]?.label || shapeId;
      this.activeHeadCenter = cloud.headCenter;
      this.activeHasFace = Boolean(MORPH_SHAPE_CATALOG[shapeId]?.hasFaceFeatures);
      this.activeBounds = cloud.boundingBox;
      this.targetMorphAmount = 1.0;

      // Gently turn front-facing shapes toward the user (and dragon to a heroic 3/4 view) & auto-frame
      if (shapeId === 'dragon') {
        this.targetYaw = Math.round(this.targetYaw / (Math.PI * 2)) * (Math.PI * 2) + 0.52;
        this.targetPitch = 0.08;
      } else if (this.activeHasFace || shapeId === 'man' || shapeId === 'woman' || shapeId === 'human' || shapeId === 'robot' || shapeId === 'angel') {
        this.targetYaw = Math.round(this.targetYaw / (Math.PI * 2)) * (Math.PI * 2);
        this.targetPitch = 0.04;
      }
      if (this.stateRef.current.particleEngine.autoFraming !== false) {
        this.userHasZoomed = false;
        this.fitCameraToBounds(cloud.boundingBox, false);
      }

      if (options?.flapBoost || MORPH_SHAPE_CATALOG[shapeId]?.hasWings) {
        this.flapBoostTimer = 5.0;
      }

      const dt = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
      this.lastTransformMs = dt;
      this.transformMemory.commitShape({
        toShape: shapeId,
        label: this.activeMorphLabel,
        source: options?.source ?? 'user',
        reason: options?.reason ?? `Morphed into ${this.activeMorphLabel}`,
        durationMs: dt,
        keepTalking: options?.keepTalking !== false,
        emotionAtTime: options?.emotion ?? this.stateRef.current.visionEmotion,
      });
      this.transformMemory.finishJob(job.jobId);

      return {
        ok: true,
        shapeId,
        label: this.activeMorphLabel,
        bounds: cloud.boundingBox,
        source: cloud.source,
        note: cloud.note,
        durationMs: dt,
      };
    } catch (err) {
      this.transformMemory.finishJob(job.jobId);
      const dt = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
      return {
        ok: false,
        shapeId: this.activeMorphShape,
        label: this.activeMorphLabel,
        durationMs: dt,
        note: err instanceof Error ? err.message : 'Morph failed',
      };
    }
  }

  /** Helper exposed for diagnostics & automated visual verification screenshots. */
  public captureDebugState(): {
    diagnostics: SphereDiagnosticsData | null;
    snapshot: SpherePhysicalSnapshot;
    canvasDataUrl?: string;
  } {
    let canvasDataUrl: string | undefined;
    try {
      canvasDataUrl = this.renderer.domElement.toDataURL('image/png');
    } catch {
      canvasDataUrl = undefined;
    }
    return {
      diagnostics: this.lastDiagnostics,
      snapshot: this.getPhysicalSnapshot(),
      canvasDataUrl,
    };
  }

  public setCameraZoomDelta(deltaDistance: number): void {
    this.userHasZoomed = true;
    this.targetCamDistance = clamp(this.targetCamDistance + deltaDistance, 3.4, 11.5);
  }

  public startVisualExplanation(plan: VisualExplanationPlan, defaultSpeed = 1.0): void {
    this.userHasZoomed = false;
    this.visualEngine.startPlan(plan, defaultSpeed);
    this.wakeRenderLoop();
  }

  public stopVisualExplanation(): void {
    this.visualEngine.stopAndRestoreSphere();
    this.userHasZoomed = false;
    this.fitCameraToBounds(this.activeBounds, false);
    this.wakeRenderLoop();
  }

  public getVisualSnapshot(): VisualPlaybackSnapshot {
    return this.visualEngine.getSnapshot();
  }

  public getProjectedVisualLabels(): ProjectedVisualLabel[] {
    const w = this.container.clientWidth || 640;
    const h = this.container.clientHeight || 480;
    this.visualEngine.factory.root.updateMatrixWorld(true);
    return this.visualEngine.projectLabels(this.camera, w, h);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      if (this.isSoftwareGl) window.clearTimeout(this.rafId);
      else window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    this.cleanupListeners.forEach((fn) => fn());
    this.cleanupListeners = [];

    const canvas = this.renderer.domElement;
    if (this.contextLostHandler) canvas.removeEventListener('webglcontextlost', this.contextLostHandler);
    if (this.contextRestoredHandler) canvas.removeEventListener('webglcontextrestored', this.contextRestoredHandler);

    this.visualEngine.dispose();
    this.geometry?.dispose();
    this.material?.dispose();
    this.groundGeometry?.dispose();
    this.groundMaterial?.dispose();
    this.groundPoints = null;
    for (const r of this.orbitalRings) {
      r.mesh.geometry.dispose();
      r.mat.dispose();
    }
    this.orbitalRings = [];
    this.renderer.dispose();
    this.gpuResources.dispose();
  }
}
