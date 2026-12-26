import * as THREE from 'three';
import {
  COLOR_PRESETS,
  blendPalettes,
  hexToRgb,
} from './colorEngine';
import { resolveEmotionMapping } from './emotionEngine';
import type {
  AppearanceSettings,
  DisintegrationMode,
  EmotionId,
  EmotionSettings,
  EngineTelemetry,
  OperationalState,
  ParticleEngineSettings,
  ParticleQualityPreset,
  ReconstructionMode,
} from '../types/vision';

export interface AtomicEngineState {
  appearance: AppearanceSettings;
  particleEngine: ParticleEngineSettings;
  emotion: EmotionSettings;
  operationalState: OperationalState;
  detectedUserEmotion: EmotionId;
  visionEmotion: EmotionId;
  disintegrationMode: DisintegrationMode;
  reconstructionMode: ReconstructionMode;
  audioEnergy: number;
  audioBass: number;
  audioMid: number;
  audioHigh: number;
}

const PRESET_PARTICLE_COUNTS: Record<ParticleQualityPreset, number> = {
  low: 6_500,
  balanced: 18_000,
  high: 38_000,
  ultra: 72_000,
  adaptive: 28_000,
};

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const ATOM_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aSeed;
  attribute float aLayer; // 0 = core, 1 = shell, 2 = corona, 3 = orbital dust
  attribute vec3 aRadial;
  attribute vec3 aTangent;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uPointScale;
  uniform float uVelocity;
  uniform float uBrightness;
  uniform float uGlow;
  uniform float uDisintegration;
  uniform float uDisintegrationStyle; // 0 gentle, 1 explosive, 2 vortex
  uniform float uAudioEnergy;
  uniform float uAudioBass;
  uniform float uAudioHigh;
  uniform float uWaveAmp;
  uniform float uWaveSpeed;
  uniform float uInwardPull;
  uniform float uPulsePhase;
  uniform float uSleepFade;

  varying float vLayer;
  varying float vEnergy;
  varying float vSeed;
  varying float vDepth;
  varying float vDisintegrate;
  varying float vWaveCrest;

  void main() {
    vec3 p = position;
    float r = length(p);
    float seed = aSeed * 6.2831853;

    // Flowing harmonic waves passing through the 3D atomic lattice
    float wavePhase = p.x * 2.3 + p.y * 1.6 - p.z * 1.9 + uTime * uWaveSpeed * 1.45;
    float wave = sin(wavePhase + seed * 0.25) * cos(p.y * 2.1 - uTime * uWaveSpeed * 0.95);
    float audioBoost = 1.0 + uAudioEnergy * 1.4 + uAudioBass * 0.85;

    // Independent atomic drift (layer 3 roams widely across the full workspace page)
    float ambientDriftAmp = aLayer > 2.5 ? 0.42 : (0.018 + aLayer * 0.012);
    vec3 drift = vec3(
      sin(uTime * uVelocity * (aLayer > 2.5 ? 0.24 : 0.8) + seed + p.y * 1.4),
      cos(uTime * uVelocity * (aLayer > 2.5 ? 0.19 : 0.7) + seed * 1.3 + p.z * 1.3),
      sin(uTime * uVelocity * (aLayer > 2.5 ? 0.22 : 0.76) + seed * 0.7 + p.x * 1.2)
    ) * ambientDriftAmp * (0.7 + uVelocity * 0.4);

    p += drift;
    p += aRadial * wave * 0.06 * uWaveAmp * audioBoost;

    // Listening / Audio Received inward pull (keep ambient page dust gently roaming)
    float inward = clamp(uInwardPull, 0.0, 0.36);
    if (aLayer < 2.5) {
      p *= (1.0 - inward * (0.25 + 0.22 * aLayer));
    }

    // Radial energy pulse travelling outward through the sphere
    float shellPulse = sin(r * 5.8 - uPulsePhase * 3.6);
    float pulseGlow = pow(max(0.0, shellPulse), 5.0) * (0.4 + uAudioEnergy * 0.9);
    p += aRadial * pulseGlow * 0.032;

    // GPU-side disintegration & full-page spreading physics
    float d = clamp(uDisintegration, 0.0, 1.0);
    float stagger = smoothstep(0.0, 1.0, clamp((d * 1.35) - aSeed * 0.35, 0.0, 1.0));
    float curvedD = stagger * stagger * (3.0 - 2.0 * stagger);

    // Wide screen-space XY dispersion so atoms gracefully spread into every corner of the page
    vec3 spreadBias = vec3(2.35, 1.85, 1.15);
    vec3 radialOut = (aRadial * spreadBias) * (1.45 + aSeed * 2.5) * (1.0 + uDisintegrationStyle * 0.22);
    vec3 pageFloat = vec3(
      sin(uTime * 0.28 + seed * 5.0),
      cos(uTime * 0.24 + seed * 3.7),
      sin(uTime * 0.2 + seed * 2.3)
    ) * curvedD * 0.45;
    vec3 vortexSpin = vec3(0.0);
    if (uDisintegrationStyle > 1.5) {
      float swirl = curvedD * (2.6 + aSeed * 3.0);
      float cs = cos(swirl);
      float sn = sin(swirl);
      p.xz = mat2(cs, -sn, sn, cs) * p.xz;
      vortexSpin = aTangent * curvedD * (1.6 + aSeed * 2.1);
    } else if (uDisintegrationStyle > 0.5) {
      radialOut *= (1.22 + 0.48 * sin(seed * 3.0));
      vortexSpin = aTangent * curvedD * 0.95 * sin(seed);
    } else {
      vortexSpin = aTangent * curvedD * 0.72 * (0.5 + sin(uTime * 0.35 + seed) * 0.5);
    }

    p += (radialOut * curvedD) + vortexSpin + pageFloat;

    // Smooth layered rotation (inner core spins slightly faster than outer halo)
    float rotSpeed = aLayer < 0.5 ? 0.14 : (aLayer < 1.5 ? 0.09 : 0.05);
    float rotAngle = uTime * rotSpeed * uVelocity;
    float rc = cos(rotAngle);
    float rs = sin(rotAngle);
    p.xz = mat2(rc, -rs, rs, rc) * p.xz;

    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    float dist = max(1.2, -mvPosition.z);

    // Razor-crisp luminous pinpoint atoms on the spherical membrane
    float layerScale = aLayer < 0.5 ? 0.78 : (aLayer < 1.5 ? 0.88 : (aLayer < 2.5 ? 0.96 : 0.65));
    float pointSize = aSize * layerScale * uPointScale * uPixelRatio * (1.0 + uAudioHigh * 0.4 + curvedD * 0.3);
    gl_PointSize = clamp((pointSize * 19.5) / dist, 1.35, 7.8);

    gl_Position = projectionMatrix * mvPosition;

    vLayer = aLayer;
    vSeed = aSeed;
    vWaveCrest = clamp(0.5 + 0.5 * wave, 0.0, 1.0);
    vDepth = clamp(1.18 - (dist - 3.8) / 7.5, 0.25, 1.0);
    vDisintegrate = curvedD;
    vEnergy = clamp(
      (0.62 + pulseGlow * 0.8 + vWaveCrest * 0.34 + uAudioEnergy * 0.55) *
        uBrightness *
        (0.7 + uGlow * 0.32) *
        (1.0 - uSleepFade * 0.72),
      0.08,
      1.75
    );
  }
`;

const ATOM_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColorMain;
  uniform vec3 uColorCore;
  uniform vec3 uColorGlow;
  uniform vec3 uColorDisint;
  uniform float uGlow;

  varying float vLayer;
  varying float vEnergy;
  varying float vSeed;
  varying float vDepth;
  varying float vDisintegrate;
  varying float vWaveCrest;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // Crisp pinpoint nucleus + tight electric halo
    float core = exp(-d * d * 36.0);
    float halo = exp(-d * d * 9.5) * (0.32 + uGlow * 0.16);
    float shape = core * 1.05 + halo * 0.36;

    // Deep sapphire to electric cyan/blue depth (richer blue, less white washout)
    vec3 col = mix(uColorMain * 1.15, uColorGlow * 1.35, smoothstep(0.0, 2.0, vLayer) * 0.65);
    col = mix(col, uColorGlow * 1.4, vWaveCrest * 0.35);
    col = mix(col, uColorDisint, vDisintegrate * 0.55);

    // Subtle crisp ice-blue pinpoint glint inside only the brightest membrane atoms
    float centerHot = smoothstep(0.62, 0.99, core) * (vLayer < 1.6 ? 0.36 : 0.24);
    vec3 finalColor = mix(col, uColorCore, centerHot) * (0.95 + vEnergy * 0.72);

    float layerAlpha = vLayer < 0.5 ? 0.26 : (vLayer < 1.5 ? 0.74 : (vLayer < 2.5 ? 0.66 : 0.32));
    float sparkle = 0.62 + 0.38 * sin(vSeed * 47.0);
    float alpha = shape * layerAlpha * vDepth * sparkle * min(1.22, vEnergy);

    gl_FragColor = vec4(finalColor, clamp(alpha, 0.0, 0.88));
  }
`;

const WAVE_RIBBON_VERTEX = /* glsl */ `
  attribute float aProgress;
  uniform float uTime;
  uniform float uWaveAmp;
  uniform float uWaveSpeed;
  uniform float uAudioEnergy;
  uniform float uDisintegration;
  uniform float uRibbonIndex;

  varying float vProgress;
  varying float vWaveCrest;

  void main() {
    vec3 p = position;
    float ph = aProgress * 6.2831853;
    float speed = uTime * uWaveSpeed * (0.9 + uRibbonIndex * 0.14);
    float amp = (0.11 + uAudioEnergy * 0.22) * uWaveAmp;

    float harmonic = sin(ph * (3.0 + mod(uRibbonIndex, 3.0)) - speed) * 0.65 +
                     cos(ph * 5.0 + speed * 1.35 + uRibbonIndex) * 0.35;

    float radialScale = 1.0 + uDisintegration * (1.2 + uRibbonIndex * 0.25);
    vec3 normalDir = normalize(p + vec3(0.0001));
    p = p * radialScale + normalDir * harmonic * amp;
    p.y += sin(ph * 2.0 + speed * 0.8 + uRibbonIndex * 1.7) * amp * 0.7;

    vProgress = aProgress;
    vWaveCrest = 0.5 + 0.5 * harmonic;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const WAVE_RIBBON_FRAGMENT = /* glsl */ `
  uniform vec3 uColorWave;
  uniform vec3 uColorCore;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uRibbonIndex;
  uniform float uAudioEnergy;

  varying float vProgress;
  varying float vWaveCrest;

  void main() {
    float flow = sin((vProgress * 6.2831853) * 2.0 - uTime * (1.8 + uRibbonIndex * 0.25));
    float head = smoothstep(-0.35, 1.0, flow);
    vec3 col = mix(uColorWave, uColorCore, head * 0.55 + vWaveCrest * 0.25);
    float alpha = (0.16 + head * 0.55 + uAudioEnergy * 0.22) * uOpacity;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.85));
  }
`;

export class AtomicParticleEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private rootGroup: THREE.Group;
  private particlePoints!: THREE.Points;
  private particleMat!: THREE.ShaderMaterial;
  private orbitalGroup: THREE.Group;
  private waveGroup: THREE.Group;
  private coreGlowMesh!: THREE.Mesh;
  private coreGlowMat!: THREE.ShaderMaterial;
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private lastTimestamp = 0;
  private elapsed = 0;
  private fpsSamples: number[] = [];
  private lastTelemetryTime = 0;

  // Interactive camera / zoom state (sized cleanly for full-bleed workspace canvas so all 6 orbital rings fit gracefully)
  private targetCameraZ = 8.35;
  private currentCameraZ = 8.35;
  private targetRotX = 0.14;
  private targetRotY = 0;
  private currentRotX = 0.14;
  private currentRotY = 0;
  private isDragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private pinchStartDist = 0;
  private pinchStartZ = 8.35;

  // Smoothly interpolated visual parameters
  private currentDisintegration = 0;
  private currentSleepFade = 0;
  private currentInwardPull = 0;
  private currentBrightness = 1.1;
  private currentVelocity = 1.0;
  private currentOrbitalSpeed = 1.0;
  private currentWaveAmp = 1.0;
  private currentWaveSpeed = 1.0;
  private currentGlow = 1.15;
  private currentAudio = 0;
  private pulsePhase = 0;

  // Reusable math objects (zero GC in loop)
  private readonly _colMain = new THREE.Color('#3b82f6');
  private readonly _colCore = new THREE.Color('#e0f2fe');
  private readonly _colGlow = new THREE.Color('#2563eb');
  private readonly _colWave = new THREE.Color('#60a5fa');
  private readonly _colOrbital = new THREE.Color('#60a5fa');
  private readonly _colDisint = new THREE.Color('#38bdf8');
  private readonly _targetCol = new THREE.Color();

  private activeParticleCount = 0;
  private stateRef: { current: AtomicEngineState };
  private onTelemetry?: (t: EngineTelemetry) => void;
  private shellMeshLines!: THREE.LineSegments;
  private shellMeshMat!: THREE.LineBasicMaterial;
  private orbitalLines: Array<{
    mat: THREE.ShaderMaterial;
    group: THREE.Group;
    speed: number;
    axis: THREE.Vector3;
    nodes: Array<{
      angle: number;
      speed: number;
      rx: number;
      rz: number;
      index: number;
    }>;
    nodePositions: Float32Array;
    nodeGeo: THREE.BufferGeometry;
    nodeMat: THREE.ShaderMaterial;
  }> = [];
  private waveLines: Array<{
    mat: THREE.ShaderMaterial;
    group: THREE.Group;
    speed: number;
  }> = [];

  constructor(
    container: HTMLElement,
    stateRef: { current: AtomicEngineState },
    onTelemetry?: (t: EngineTelemetry) => void,
  ) {
    this.container = container;
    this.stateRef = stateRef;
    this.onTelemetry = onTelemetry;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(10, container.clientWidth);
    const height = Math.max(10, container.clientHeight);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 80);
    this.camera.position.set(0, 0, this.currentCameraZ);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.setClearColor(0x000000, 0);

    container.appendChild(this.renderer.domElement);

    this.rootGroup = new THREE.Group();
    this.rootGroup.position.y = 0.92;
    this.orbitalGroup = new THREE.Group();
    this.waveGroup = new THREE.Group();
    this.scene.add(this.rootGroup);
    this.rootGroup.add(this.orbitalGroup);
    this.rootGroup.add(this.waveGroup);

    this.buildCoreGlow();
    this.buildShellConstellation();
    this.buildParticleSystem(this.resolveParticleCount(stateRef.current.particleEngine.qualityPreset));
    this.buildOrbitalSystem();
    this.buildFlowingEnergyWaves();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindInteractions();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);

    this.lastTimestamp = performance.now();
    this.tick(this.lastTimestamp);
  }

  private resolveParticleCount(preset: ParticleQualityPreset): number {
    const base = PRESET_PARTICLE_COUNTS[preset] ?? 28_000;
    if (this.isSoftwareGl) {
      // Visually rich yet responsive under CPU SwiftShader rendering
      return Math.min(base, 14_000);
    }
    return base;
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private buildCoreGlow(): void {
    // Hollow-depth Fresnel rim glow: darker sapphire center, luminous electric-blue shell edge
    const geo = new THREE.SphereGeometry(1.13, 36, 36);
    this.coreGlowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColorInner: { value: new THREE.Color('#2563eb') },
        uColorOuter: { value: new THREE.Color('#60a5fa') },
        uIntensity: { value: 0.42 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColorInner;
        uniform vec3 uColorOuter;
        uniform float uIntensity;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          vec3 v = normalize(vViewPos);
          float facing = max(0.0, dot(v, vNormal));
          float rim = pow(1.0 - facing, 2.8);
          float inner = pow(facing, 1.6) * 0.08;
          float alpha = (rim * 0.34 + inner) * uIntensity;
          vec3 col = mix(uColorInner, uColorOuter, rim);
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.42));
        }
      `,
    });
    this.coreGlowMesh = new THREE.Mesh(geo, this.coreGlowMat);
    this.rootGroup.add(this.coreGlowMesh);
  }

  private buildShellConstellation(): void {
    // Delicate neural/atomic connecting segments right along the spherical membrane
    const nodeCount = this.isSoftwareGl ? 170 : 260;
    const pts: THREE.Vector3[] = [];
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const radius = 1.13;

    for (let i = 0; i < nodeCount; i++) {
      const y = 1 - ((i + 0.5) / nodeCount) * 2;
      const rRing = Math.sqrt(Math.max(0, 1 - y * y));
      const jitter = ((Math.sin(i * 47.13 + 12.7) * 43758.5453) % 1 + 1) % 1;
      const theta = goldenAngle * i + (jitter - 0.5) * 0.22;
      const rr = radius + (jitter - 0.5) * 0.055;
      pts.push(new THREE.Vector3(Math.cos(theta) * rRing * rr, y * rr, Math.sin(theta) * rRing * rr));
    }

    const lineCoords: number[] = [];
    const maxDistSq = this.isSoftwareGl ? 0.34 * 0.34 : 0.27 * 0.27;
    for (let i = 0; i < pts.length; i++) {
      let connections = 0;
      for (let j = i + 1; j < pts.length; j++) {
        if (pts[i].distanceToSquared(pts[j]) < maxDistSq) {
          lineCoords.push(
            pts[i].x, pts[i].y, pts[i].z,
            pts[j].x, pts[j].y, pts[j].z,
          );
          connections++;
          if (connections >= 4) break;
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(lineCoords, 3));
    this.shellMeshMat = new THREE.LineBasicMaterial({
      color: this._colOrbital.clone(),
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.shellMeshLines = new THREE.LineSegments(geo, this.shellMeshMat);
    this.rootGroup.add(this.shellMeshLines);
  }

  private buildParticleSystem(count: number): void {
    if (this.particlePoints) {
      this.rootGroup.remove(this.particlePoints);
      this.particlePoints.geometry.dispose();
    }

    this.activeParticleCount = count;
    const positions = new Float32Array(count * 3);
    const radials = new Float32Array(count * 3);
    const tangents = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const seeds = new Float32Array(count);
    const layers = new Float32Array(count);

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < count; i++) {
      const rand = ((Math.sin(i * 12.9898 + 78.233) * 43758.5453) % 1 + 1) % 1;
      const rand2 = ((Math.sin(i * 93.9898 + 19.133) * 28461.2319) % 1 + 1) % 1;
      const rand3 = ((Math.sin(i * 41.2312 + 57.991) * 19283.7192) % 1 + 1) % 1;

      // Bias heavily toward a razor-crisp luminous spherical shell with sparse inner sparks
      const layerPick = ((Math.sin(i * 71.331 + 11.71) * 58123.19) % 1 + 1) % 1;
      let layer = 1;
      let radius = 1.13;
      let size = 1.0;

      if (layerPick < 0.11) {
        // Sparse deep interior nucleus nodes (keeps center hollow & readable)
        layer = 0;
        radius = Math.pow(rand, 0.7) * 0.72;
        size = 0.62 + rand2 * 0.65;
      } else if (layerPick < 0.78) {
        // Razor-sharp outer electric-blue atomic shell membrane
        layer = 1;
        const tight = rand > 0.18;
        radius = tight ? 1.13 + (rand2 - 0.5) * 0.075 : 0.88 + rand2 * 0.28;
        size = rand3 > 0.9 ? 1.25 + rand2 * 0.65 : 0.52 + rand3 * 0.72;
      } else if (layerPick < 0.88) {
        // Crisp outer rim halo sparks
        layer = 2;
        radius = 1.18 + rand * 0.12;
        size = 0.6 + rand2 * 0.9;
      } else {
        // Ambient wandering cosmic atoms roaming softly across the entire workspace page
        layer = 3;
        radius = 1.85 + rand * 3.45;
        size = 0.42 + rand2 * 0.72;
      }

      const y = 1 - ((i + 0.5) / count) * 2;
      const rRing = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i + (rand2 - 0.5) * 0.28;

      const nx = Math.cos(theta) * rRing;
      const ny = y;
      const nz = Math.sin(theta) * rRing;

      const px = nx * radius;
      const py = ny * radius;
      const pz = nz * radius;

      const i3 = i * 3;
      positions[i3] = px;
      positions[i3 + 1] = py;
      positions[i3 + 2] = pz;

      radials[i3] = nx;
      radials[i3 + 1] = ny;
      radials[i3 + 2] = nz;

      // Orthogonal tangent vector for vortex swirl dispersion
      const tx = -nz;
      const ty = (rand3 - 0.5) * 0.35;
      const tz = nx;
      const tLen = Math.hypot(tx, ty, tz) || 1;
      tangents[i3] = tx / tLen;
      tangents[i3 + 1] = ty / tLen;
      tangents[i3 + 2] = tz / tLen;

      sizes[i] = size;
      seeds[i] = rand;
      layers[i] = layer;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aRadial', new THREE.BufferAttribute(radials, 3));
    geometry.setAttribute('aTangent', new THREE.BufferAttribute(tangents, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geometry.setAttribute('aLayer', new THREE.BufferAttribute(layers, 1));
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 8);

    if (!this.particleMat) {
      this.particleMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: this.renderer.getPixelRatio() },
          uPointScale: { value: 1.0 },
          uVelocity: { value: 1.0 },
          uBrightness: { value: 1.1 },
          uGlow: { value: 1.15 },
          uDisintegration: { value: 0 },
          uDisintegrationStyle: { value: 0 },
          uAudioEnergy: { value: 0 },
          uAudioBass: { value: 0 },
          uAudioHigh: { value: 0 },
          uWaveAmp: { value: 1.0 },
          uWaveSpeed: { value: 1.0 },
          uInwardPull: { value: 0 },
          uPulsePhase: { value: 0 },
          uSleepFade: { value: 0 },
          uColorMain: { value: this._colMain.clone() },
          uColorCore: { value: this._colCore.clone() },
          uColorGlow: { value: this._colGlow.clone() },
          uColorDisint: { value: this._colDisint.clone() },
        },
        vertexShader: ATOM_VERTEX_SHADER,
        fragmentShader: ATOM_FRAGMENT_SHADER,
      });
    }

    this.particlePoints = new THREE.Points(geometry, this.particleMat);
    this.particlePoints.frustumCulled = false;
    this.rootGroup.add(this.particlePoints);
  }

  private buildOrbitalSystem(): void {
    // 6 clean, symmetrical, dramatic tilted elliptical orbital rings matching the reference sphere
    const orbitalSpecs = [
      { rx: 2.38, rz: 0.78, rotX: 0.34, rotY: 0.08, rotZ: -0.34, speed: 0.19, nodeCount: 2 },
      { rx: 2.26, rz: 0.72, rotX: -0.28, rotY: 0.16, rotZ: 0.36, speed: -0.17, nodeCount: 2 },
      { rx: 1.98, rz: 0.88, rotX: 0.56, rotY: -0.22, rotZ: 0.72, speed: 0.15, nodeCount: 1 },
      { rx: 2.02, rz: 0.82, rotX: -0.48, rotY: 0.25, rotZ: -0.78, speed: -0.16, nodeCount: 1 },
      { rx: 1.72, rz: 0.64, rotX: 0.18, rotY: 0.32, rotZ: 1.24, speed: 0.22, nodeCount: 1 },
      { rx: 2.52, rz: 0.66, rotX: 0.08, rotY: -0.1, rotZ: -0.08, speed: -0.11, nodeCount: 2 },
    ];

    const nodeVertexShader = /* glsl */ `
      uniform float uPixelRatio;
      uniform float uScale;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        float dist = max(1.2, -mvPosition.z);
        gl_PointSize = clamp((130.0 * uScale * uPixelRatio) / dist, 7.0, 26.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `;

    const nodeFragmentShader = /* glsl */ `
      uniform vec3 uColorNode;
      uniform vec3 uColorCore;
      uniform float uOpacity;
      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;
        float core = exp(-d * d * 48.0);
        float halo = exp(-d * d * 10.5) * 0.55;
        vec3 col = mix(uColorNode, uColorCore, core);
        float alpha = (core * 1.1 + halo) * uOpacity;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }
    `;

    orbitalSpecs.forEach((spec, i) => {
      const segments = 180;
      const positions = new Float32Array((segments + 1) * 3);
      const progress = new Float32Array(segments + 1);

      for (let s = 0; s <= segments; s++) {
        const u = s / segments;
        const theta = u * Math.PI * 2;
        positions[s * 3] = Math.cos(theta) * spec.rx;
        positions[s * 3 + 1] = 0;
        positions[s * 3 + 2] = Math.sin(theta) * spec.rz;
        progress[s] = u;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('aProgress', new THREE.BufferAttribute(progress, 1));

      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColorWave: { value: this._colOrbital.clone() },
          uColorCore: { value: this._colCore.clone() },
          uTime: { value: 0 },
          uOpacity: { value: 0.44 + (i % 2) * 0.1 },
          uRibbonIndex: { value: i },
          uAudioEnergy: { value: 0 },
          uWaveAmp: { value: 0.08 },
          uWaveSpeed: { value: 0.7 },
          uDisintegration: { value: 0 },
        },
        vertexShader: WAVE_RIBBON_VERTEX,
        fragmentShader: WAVE_RIBBON_FRAGMENT,
      });

      const line = new THREE.Line(geo, mat);
      const group = new THREE.Group();
      group.rotation.set(spec.rotX, spec.rotY, spec.rotZ);
      group.add(line);

      // Luminous star-like orbital electron nodes riding along each ring
      const nodePositions = new Float32Array(spec.nodeCount * 3);
      const nodes = Array.from({ length: spec.nodeCount }, (_, idx) => ({
        angle: (i * 1.17 + idx * Math.PI * 0.92) % (Math.PI * 2),
        speed: spec.speed * (2.6 + idx * 0.35),
        rx: spec.rx,
        rz: spec.rz,
        index: idx,
      }));
      nodes.forEach((n, idx) => {
        nodePositions[idx * 3] = Math.cos(n.angle) * n.rx;
        nodePositions[idx * 3 + 1] = 0;
        nodePositions[idx * 3 + 2] = Math.sin(n.angle) * n.rz;
      });
      const nodeGeo = new THREE.BufferGeometry();
      nodeGeo.setAttribute('position', new THREE.BufferAttribute(nodePositions, 3));
      const nodeMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uPixelRatio: { value: this.renderer.getPixelRatio() },
          uScale: { value: 1.0 },
          uColorNode: { value: this._colOrbital.clone() },
          uColorCore: { value: this._colCore.clone() },
          uOpacity: { value: 0.9 },
        },
        vertexShader: nodeVertexShader,
        fragmentShader: nodeFragmentShader,
      });
      const nodePoints = new THREE.Points(nodeGeo, nodeMat);
      nodePoints.frustumCulled = false;
      group.add(nodePoints);

      this.orbitalGroup.add(group);

      this.orbitalLines.push({
        mat,
        group,
        speed: spec.speed,
        axis: new THREE.Vector3(Math.sin(i * 0.8), 1, Math.cos(i * 0.8)).normalize(),
        nodes,
        nodePositions,
        nodeGeo,
        nodeMat,
      });
    });
  }

  private buildFlowingEnergyWaves(): void {
    // Subtle inner atmospheric ribbons complementing the crisp orbital rings
    const waveCount = 3;
    for (let w = 0; w < waveCount; w++) {
      const segments = 160;
      const positions = new Float32Array((segments + 1) * 3);
      const progress = new Float32Array(segments + 1);
      const baseRadius = 1.16 + w * 0.14;

      for (let s = 0; s <= segments; s++) {
        const u = s / segments;
        const a = u * Math.PI * 2;
        positions[s * 3] = Math.cos(a) * baseRadius;
        positions[s * 3 + 1] = Math.sin(a * (2 + (w % 2))) * 0.22;
        positions[s * 3 + 2] = Math.sin(a) * baseRadius * 0.92;
        progress[s] = u;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('aProgress', new THREE.BufferAttribute(progress, 1));

      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColorWave: { value: this._colWave.clone() },
          uColorCore: { value: this._colCore.clone() },
          uTime: { value: 0 },
          uOpacity: { value: 0.28 - w * 0.05 },
          uRibbonIndex: { value: w + 1.5 },
          uAudioEnergy: { value: 0 },
          uWaveAmp: { value: 0.65 },
          uWaveSpeed: { value: 1.0 },
          uDisintegration: { value: 0 },
        },
        vertexShader: WAVE_RIBBON_VERTEX,
        fragmentShader: WAVE_RIBBON_FRAGMENT,
      });

      const line = new THREE.Line(geo, mat);
      const group = new THREE.Group();
      group.rotation.set(w * 0.58, w * 0.95, w * 0.36);
      group.add(line);
      this.waveGroup.add(group);
      this.waveLines.push({
        mat,
        group,
        speed: (w % 2 === 0 ? 1 : -1) * (0.16 + w * 0.04),
      });
    }
  }

  public resetCamera(): void {
    this.targetCameraZ = 8.35;
    this.targetRotX = 0.14;
    this.targetRotY = 0;
  }

  public updateQualityPreset(preset: ParticleQualityPreset): void {
    const target = this.resolveParticleCount(preset);
    if (Math.abs(target - this.activeParticleCount) > 500) {
      this.buildParticleSystem(target);
    }
  }

  private bindInteractions(): void {
    const dom = this.renderer.domElement;

    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('touchstart', this.onTouchStart, { passive: true });
    dom.addEventListener('touchmove', this.onTouchMove, { passive: false });
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const sens = this.stateRef.current.particleEngine.zoomSensitivity || 1.0;
    this.targetCameraZ = THREE.MathUtils.clamp(
      this.targetCameraZ + e.deltaY * 0.0028 * sens,
      2.3,
      9.6,
    );
  };

  private onPointerDown = (e: PointerEvent) => {
    this.isDragging = true;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.dragStartX;
    const dy = e.clientY - this.dragStartY;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.targetRotY += dx * 0.0065;
    this.targetRotX = THREE.MathUtils.clamp(this.targetRotX + dy * 0.005, -1.1, 1.1);
  };

  private onPointerUp = () => {
    this.isDragging = false;
  };

  private onTouchStart = (e: TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      this.pinchStartDist = Math.hypot(dx, dy);
      this.pinchStartZ = this.targetCameraZ;
    }
  };

  private onTouchMove = (e: TouchEvent) => {
    if (e.touches.length === 2 && this.pinchStartDist > 0) {
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const scale = this.pinchStartDist / Math.max(10, dist);
      const sens = this.stateRef.current.particleEngine.zoomSensitivity || 1.0;
      this.targetCameraZ = THREE.MathUtils.clamp(
        this.pinchStartZ * Math.pow(scale, sens),
        2.3,
        9.6,
      );
    }
  };

  private handleResize(): void {
    const width = Math.max(10, this.container.clientWidth);
    const height = Math.max(10, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 85);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 8);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 8);
  }

  private tick = (now: number) => {
    if (this.disposed) return;

    const rawDt = Math.min(0.08, Math.max(0.001, (now - this.lastTimestamp) / 1000));
    this.lastTimestamp = now;
    const state = this.stateRef.current;
    const animSpeed = state.particleEngine.animationSpeed || 1.0;
    this.elapsed += rawDt * animSpeed;

    // Resolve emotion + user palette blending
    const activeEmotionId = state.emotion.manualEmotion ?? state.visionEmotion;
    const emotionMap = resolveEmotionMapping(activeEmotionId, state.emotion.customOverrides);
    const emotionEnabled = state.emotion.animationEnabled;
    const emotionIntensity = emotionEnabled ? state.emotion.intensity : 0;

    const basePalette =
      state.appearance.palette ?? COLOR_PRESETS[state.appearance.preset]?.palette ?? COLOR_PRESETS.electric_blue.palette;

    const blendedPalette =
      state.appearance.emotionColorOverride && emotionEnabled
        ? blendPalettes(
            basePalette,
            {
              mainParticles: emotionMap.primaryColor,
              particleGlow: emotionMap.secondaryColor,
              energyWaves: emotionMap.waveColor,
              orbitalTrails: emotionMap.primaryColor,
            },
            Math.min(0.85, state.appearance.colorBlending * emotionIntensity),
          )
        : basePalette;

    const colorAlpha = 1 - Math.exp(-state.appearance.transitionSpeed * rawDt);
    const lerpCol = (target: THREE.Color, hex: string) => {
      const rgb = hexToRgb(hex);
      this._targetCol.setRGB(rgb.r / 255, rgb.g / 255, rgb.b / 255);
      target.lerp(this._targetCol, colorAlpha);
    };

    lerpCol(this._colMain, blendedPalette.mainParticles);
    lerpCol(this._colCore, blendedPalette.particleCores);
    lerpCol(this._colGlow, blendedPalette.particleGlow);
    lerpCol(this._colOrbital, blendedPalette.orbitalTrails);
    lerpCol(this._colWave, blendedPalette.energyWaves);
    lerpCol(this._colDisint, blendedPalette.disintegration);

    // Determine operational targets
    const op = state.operationalState;
    let targetDisint = 0;
    let disintStyle = 0;
    switch (state.disintegrationMode) {
      case 'partial':
        targetDisint = 0.28;
        disintStyle = 0;
        break;
      case 'gentle':
        targetDisint = 0.65;
        disintStyle = 0;
        break;
      case 'full':
        targetDisint = 0.96;
        disintStyle = 0;
        break;
      case 'explosive':
        targetDisint = 1.0;
        disintStyle = 1;
        break;
      case 'vortex':
        targetDisint = 0.95;
        disintStyle = 2;
        break;
      default:
        targetDisint = 0;
    }

    // Zoom-out subtle cosmic dispersion
    if (this.currentCameraZ > 7.2 && state.disintegrationMode === 'none') {
      targetDisint = Math.max(targetDisint, THREE.MathUtils.clamp((this.currentCameraZ - 7.2) / 3.2, 0, 0.55));
    }

    let targetSleep = 0;
    let targetInward = 0;
    let opBrightness = 1.0;
    let opVelocity = 1.0;
    let opWaveAmp = 1.0;

    if (op === 'sleep') {
      targetSleep = 1.0;
      targetDisint = Math.max(targetDisint, 0.72);
      opBrightness = 0.36;
      opVelocity = 0.25;
      opWaveAmp = 0.2;
    } else if (op === 'listening') {
      targetInward = 0.24;
      opBrightness = 1.24;
      opWaveAmp = 1.3;
    } else if (op === 'audio_received') {
      targetInward = 0.36;
      opBrightness = 1.32;
      opVelocity = 1.4;
      opWaveAmp = 1.4;
    } else if (op === 'thinking') {
      targetDisint = Math.max(targetDisint, 0.16);
      disintStyle = 2;
      opVelocity = 1.45;
      opWaveAmp = 1.25;
      this.pulsePhase += rawDt * 2.2;
    } else if (op === 'speaking') {
      opBrightness = 1.22 + state.audioEnergy * 0.55;
      opWaveAmp = 1.28 + state.audioEnergy * 0.95;
      opVelocity = 1.18 + state.audioEnergy * 0.55;
    }

    const disintSpeed =
      targetDisint > this.currentDisintegration
        ? state.particleEngine.disintegrationSpeed * 1.8
        : state.particleEngine.reconstructionSpeed * (state.reconstructionMode === 'rapid' ? 3.2 : state.reconstructionMode === 'slow' ? 0.9 : 1.7);

    const damp = (cur: number, tgt: number, k: number) => THREE.MathUtils.damp(cur, tgt, k, rawDt);

    this.currentDisintegration = damp(this.currentDisintegration, targetDisint, disintSpeed);
    this.currentSleepFade = damp(this.currentSleepFade, targetSleep, state.particleEngine.sleepTransitionSpeed * 2.0);
    this.currentInwardPull = damp(this.currentInwardPull, targetInward, 4.5);
    this.currentAudio = damp(this.currentAudio, state.audioEnergy, 12.0);

    const emotionB = 1 + (emotionMap.brightness - 1) * emotionIntensity;
    const emotionV = 1 + (emotionMap.velocity - 1) * emotionIntensity;
    const emotionO = 1 + (emotionMap.orbitalSpeed - 1) * emotionIntensity;
    const emotionWa = 1 + (emotionMap.waveAmplitude - 1) * emotionIntensity;
    const emotionWs = 1 + (emotionMap.waveSpeed - 1) * emotionIntensity;
    const emotionG = 1 + (emotionMap.glow - 1) * emotionIntensity;

    this.currentBrightness = damp(this.currentBrightness, state.appearance.brightness * emotionB * opBrightness, 3.2);
    this.currentVelocity = damp(this.currentVelocity, emotionV * opVelocity, 3.2);
    this.currentOrbitalSpeed = damp(this.currentOrbitalSpeed, emotionO * opVelocity, 3.2);
    this.currentWaveAmp = damp(this.currentWaveAmp, state.appearance.waveIntensity * emotionWa * opWaveAmp, 3.4);
    this.currentWaveSpeed = damp(this.currentWaveSpeed, emotionWs, 3.2);
    this.currentGlow = damp(this.currentGlow, state.appearance.glowIntensity * emotionG, 3.2);

    this.pulsePhase += rawDt * (0.65 + this.currentAudio * 1.4);

    // Smooth camera and rotation
    this.currentCameraZ = damp(this.currentCameraZ, this.targetCameraZ, 6.0);
    if (!this.isDragging) {
      this.targetRotY += rawDt * 0.045 * this.currentOrbitalSpeed;
    }
    this.currentRotX = damp(this.currentRotX, this.targetRotX, 5.5);
    this.currentRotY = damp(this.currentRotY, this.targetRotY, 5.5);

    this.camera.position.z = this.currentCameraZ;
    // Assembled sphere sits cleanly above the VISION wordmark; spreading centers across the whole card
    const targetHeroY = THREE.MathUtils.lerp(0.92, 0.0, this.currentDisintegration);
    this.rootGroup.position.y = damp(this.rootGroup.position.y, targetHeroY, 4.0);
    this.rootGroup.rotation.x = this.currentRotX;
    this.rootGroup.rotation.y = this.currentRotY;

    // Update particle uniforms
    const u = this.particleMat.uniforms;
    u.uTime.value = this.elapsed;
    u.uPointScale.value = state.appearance.particleSize;
    u.uVelocity.value = this.currentVelocity;
    u.uBrightness.value = this.currentBrightness;
    u.uGlow.value = this.currentGlow;
    u.uDisintegration.value = this.currentDisintegration;
    u.uDisintegrationStyle.value = disintStyle;
    u.uAudioEnergy.value = this.currentAudio;
    u.uAudioBass.value = state.audioBass;
    u.uAudioHigh.value = state.audioHigh;
    u.uWaveAmp.value = this.currentWaveAmp;
    u.uWaveSpeed.value = this.currentWaveSpeed;
    u.uInwardPull.value = this.currentInwardPull;
    u.uPulsePhase.value = this.pulsePhase;
    u.uSleepFade.value = this.currentSleepFade;
    u.uColorMain.value.copy(this._colMain);
    u.uColorCore.value.copy(this._colCore);
    u.uColorGlow.value.copy(this._colGlow);
    u.uColorDisint.value.copy(this._colDisint);

    // Update core atmospheric rim glow
    this.coreGlowMat.uniforms.uColorInner.value.copy(this._colMain);
    this.coreGlowMat.uniforms.uColorOuter.value.copy(this._colOrbital);
    this.coreGlowMat.uniforms.uIntensity.value =
      Math.max(0.05, 0.4 * this.currentGlow * (1 - this.currentDisintegration * 0.78) * (1 - this.currentSleepFade * 0.85));

    // Update delicate shell constellation mesh (dissolves smoothly into pure atoms as sphere spreads)
    const shellScale = 1 - this.currentInwardPull * 0.34 + this.currentDisintegration * 0.25;
    this.shellMeshLines.scale.setScalar(shellScale);
    this.shellMeshLines.rotation.y += rawDt * 0.08 * this.currentVelocity;
    this.shellMeshMat.color.copy(this._colOrbital);
    this.shellMeshMat.opacity = Math.max(
      0,
      (0.14 + this.currentAudio * 0.14) *
        Math.max(0, 1 - this.currentDisintegration * 2.4) *
        (1 - this.currentSleepFade * 0.85),
    );

    // Update orbitals & orbiting luminous electron nodes
    this.orbitalGroup.visible = state.particleEngine.enableOrbitals;
    if (this.orbitalGroup.visible) {
      for (const orb of this.orbitalLines) {
        orb.group.rotateOnAxis(orb.axis, rawDt * orb.speed * this.currentOrbitalSpeed * 0.18);
        orb.mat.uniforms.uTime.value = this.elapsed;
        orb.mat.uniforms.uColorWave.value.copy(this._colOrbital);
        orb.mat.uniforms.uColorCore.value.copy(this._colCore);
        orb.mat.uniforms.uAudioEnergy.value = this.currentAudio;
        orb.mat.uniforms.uWaveAmp.value = 0.04 + this.currentAudio * 0.18;
        orb.mat.uniforms.uWaveSpeed.value = this.currentWaveSpeed * 0.65;
        orb.mat.uniforms.uDisintegration.value = this.currentDisintegration;
        orb.mat.uniforms.uOpacity.value = Math.max(
          0,
          (0.46 + this.currentGlow * 0.14) * (1 - this.currentSleepFade * 0.92),
        );

        // Advance luminous electron spark nodes smoothly along each elliptical orbit
        for (const n of orb.nodes) {
          n.angle += rawDt * n.speed * this.currentOrbitalSpeed;
          const expand = 1 + this.currentDisintegration * 1.1;
          orb.nodePositions[n.index * 3] = Math.cos(n.angle) * n.rx * expand;
          orb.nodePositions[n.index * 3 + 1] = 0;
          orb.nodePositions[n.index * 3 + 2] = Math.sin(n.angle) * n.rz * expand;
        }
        (orb.nodeGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        orb.nodeMat.uniforms.uColorNode.value.copy(this._colOrbital);
        orb.nodeMat.uniforms.uColorCore.value.copy(this._colCore);
        orb.nodeMat.uniforms.uScale.value = 0.9 + this.currentAudio * 0.45;
        orb.nodeMat.uniforms.uOpacity.value = Math.max(
          0,
          0.95 * (1 - this.currentSleepFade * 0.9),
        );
      }
    }

    // Update subtle inner energy ribbons
    this.waveGroup.visible = state.particleEngine.enableWaves;
    if (this.waveGroup.visible) {
      for (const wv of this.waveLines) {
        wv.group.rotation.y += rawDt * wv.speed * this.currentWaveSpeed * 0.45;
        wv.group.rotation.x += rawDt * wv.speed * 0.12;
        wv.mat.uniforms.uTime.value = this.elapsed;
        wv.mat.uniforms.uColorWave.value.copy(this._colWave);
        wv.mat.uniforms.uColorCore.value.copy(this._colCore);
        wv.mat.uniforms.uAudioEnergy.value = this.currentAudio;
        wv.mat.uniforms.uWaveAmp.value = this.currentWaveAmp * 0.65;
        wv.mat.uniforms.uWaveSpeed.value = this.currentWaveSpeed;
        wv.mat.uniforms.uDisintegration.value = this.currentDisintegration;
        wv.mat.uniforms.uOpacity.value = Math.max(
          0,
          (0.24 + this.currentGlow * 0.12) * (1 - this.currentSleepFade * 0.92),
        );
      }
    }

    this.renderer.render(this.scene, this.camera);

    // Throttled telemetry (~2Hz max, never 60Hz React updates)
    const instFps = Math.min(120, Math.round(1 / rawDt));
    this.fpsSamples.push(instFps);
    if (this.fpsSamples.length > 20) this.fpsSamples.shift();
    if (this.onTelemetry && now - this.lastTelemetryTime > 650) {
      this.lastTelemetryTime = now;
      const avgFps = Math.round(
        this.fpsSamples.reduce((a, b) => a + b, 0) / Math.max(1, this.fpsSamples.length),
      );
      this.onTelemetry({
        activeParticles: this.activeParticleCount,
        targetCapacity: state.particleEngine.targetCapacity,
        fps: avgFps,
        backend: 'WebGL2',
        isSoftwareGl: this.isSoftwareGl,
        disintegrationAmount: Number(this.currentDisintegration.toFixed(2)),
        zoomLevel: Number((5.4 / this.currentCameraZ).toFixed(2)),
      });
    }

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick(performance.now()));
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('touchstart', this.onTouchStart);
    dom.removeEventListener('touchmove', this.onTouchMove);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);

    this.particlePoints.geometry.dispose();
    this.particleMat.dispose();
    this.coreGlowMesh.geometry.dispose();
    this.coreGlowMat.dispose();
    this.shellMeshLines.geometry.dispose();
    this.shellMeshMat.dispose();
    for (const o of this.orbitalLines) {
      o.mat.dispose();
      o.nodeGeo.dispose();
      o.nodeMat.dispose();
      o.group.traverse((obj) => {
        if (obj instanceof THREE.Line) obj.geometry.dispose();
      });
    }
    for (const w of this.waveLines) {
      w.mat.dispose();
      w.group.traverse((obj) => {
        if (obj instanceof THREE.Line) obj.geometry.dispose();
      });
    }
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
