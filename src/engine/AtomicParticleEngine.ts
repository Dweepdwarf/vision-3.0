import * as THREE from 'three';
import { hexToRgb } from './colorEngine';
import { VISIONIdentityController } from './VISIONIdentityController';
import {
  GPUResourceManager,
  MORPH_SHAPE_CATALOG,
  PART_ID,
  ParticleLODController,
  ParticleStreamingEngine,
  ParticleUniverseManager,
  PerformanceBudgetController,
  ProceduralMotionEngine,
  ShapeGenerationEngine,
  SpeechSynchronizedMotion,
  TransformationMemory,
  geometryToParticles,
  mapPresetToTier,
  type MorphShapeId,
  type ParticleUniverseMetrics,
} from './morphology';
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
  OperationalState,
  ParticleEngineSettings,
  ParticleQualityPreset,
  ReconstructionMode,
  VoiceSessionState,
} from '../types/vision';

export interface AtomicEngineState {
  appearance: AppearanceSettings;
  particleEngine: ParticleEngineSettings;
  emotion: EmotionSettings;
  operationalState: OperationalState;
  voiceSessionState?: VoiceSessionState;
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

  // Infinite morphology GPU target & continuity attributes (reused in-place!)
  attribute vec3 aFromPos;
  attribute vec3 aFromColor;
  attribute float aFromColorBlend;
  attribute float aFromSize;
  attribute vec3 aTargetPos;
  attribute vec3 aTargetNormal;
  attribute vec3 aTargetColor;
  attribute float aTargetColorBlend;
  attribute float aPartId;
  attribute float aTargetSize;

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
  uniform float uAudioMid;
  uniform float uAudioHigh;
  uniform float uWaveAmp;
  uniform float uWaveSpeed;
  uniform float uInwardPull;
  uniform float uPulsePhase;
  uniform float uSleepFade;
  uniform vec4 uShapeWeights0; // x=atomic_core, y=expanded, z=condensed, w=vortex
  uniform vec4 uShapeWeights1; // x=radiant, y=exploratory, z=dispersed, w=reconstruction
  uniform float uMovementIntensity;
  uniform float uStability;
  uniform float uDensity;
  uniform float uWaveStructure;

  // Morph & semantic part procedural motion uniforms
  uniform float uMorphAmount; // 0 = living atomic sphere, 1 = morphed body
  uniform float uMorphProgress; // 0 = from snapshot, 1 = target cloud
  uniform vec3 uHeadCenter;
  uniform float uHeadYaw;
  uniform float uHeadPitch;
  uniform float uHeadRoll;
  uniform float uEyeBlink;
  uniform float uMouthOpen;
  uniform float uWingFlap;
  uniform float uPetalOpen;
  uniform float uBreath;
  uniform float uBodyBob;
  uniform float uBodyBounce;
  uniform float uEarTwitch;
  uniform float uSpiralSpin;
  uniform float uPlanetSpin;
  uniform float uFlameFlicker;

  varying float vLayer;
  varying float vEnergy;
  varying float vSeed;
  varying float vDepth;
  varying float vDisintegrate;
  varying float vWaveCrest;
  varying vec3 vMorphColor;
  varying float vMorphColorBlend;
  varying float vMorphAmount;
  varying float vPartId;

  mat2 rot2(float a) {
    float c = cos(a);
    float s = sin(a);
    return mat2(c, -s, s, c);
  }

  void main() {
    vec3 p = position;
    float r = max(0.001, length(p));
    float seed = aSeed * 6.2831853;

    // 8-shape real 3D particle morphology (blended continuously on the GPU)
    float wExp = uShapeWeights0.y;
    float wCon = uShapeWeights0.z;
    float wVor = uShapeWeights0.w;
    float wRad = uShapeWeights1.x;
    float wExpL = uShapeWeights1.y;
    float wDis = uShapeWeights1.z;
    float wRec = uShapeWeights1.w;

    // 1. Expanded: wider layered distribution, open energy halo
    vec3 pExpanded = p * (1.28 + aLayer * 0.12) + aRadial * (0.14 * sin(seed * 3.0 + uTime * 0.5) * aLayer);

    // 2. Condensed: tight concentrated nucleus and pulled-in outer field
    float conScale = aLayer > 2.5 ? 0.72 : (aLayer < 0.5 ? 0.68 : 0.74);
    vec3 pCondensed = p * conScale;

    // 3. Vortex: coherent helical spiral rotating around vertical axis
    float swirlAngle = (1.6 - p.y * 1.15) * 1.25 + uTime * 0.55 + aSeed * 0.45;
    float vs = sin(swirlAngle);
    float vc = cos(swirlAngle);
    vec3 pVortex = p;
    pVortex.xz = mat2(vc, -vs, vs, vc) * pVortex.xz;
    float waist = 0.72 + 0.34 * abs(p.y);
    pVortex.xz *= waist;
    pVortex.y *= 1.16;
    pVortex += aTangent * (0.16 * sin(p.y * 4.0 + uTime * 1.4 + seed));

    // 4. Radiant: harmonic corona rays expanding outward while preserving core identity
    float rayLobe = pow(abs(sin(aRadial.x * 5.0 + seed * 0.5) * cos(aRadial.y * 5.0 - uTime * 0.6)), 1.5);
    vec3 pRadiant = p * (1.14 + 0.1 * aLayer) + aRadial * (rayLobe * 0.46 + 0.08 * sin(uTime * 2.2 + seed * 2.0));

    // 5. Exploratory: asymmetrical organic probe paths and uneven orbital drift
    float probe = sin(uTime * 0.7 + seed * 4.2) * cos(uTime * 0.53 + p.x * 2.3);
    vec3 pExploratory = p * (1.06 + 0.16 * probe) + vec3(
      sin(uTime * 0.62 + seed * 7.0) * 0.22,
      cos(uTime * 0.48 + seed * 5.0 + p.z * 1.8) * 0.26,
      sin(uTime * 0.54 + seed * 3.0 + p.y * 1.6) * 0.22
    ) * (0.45 + 0.55 * aLayer * 0.5);

    // 6. Dispersed: controlled 3D separation keeping core silhouette recognisable
    vec3 disOffset = aRadial * (0.52 + aSeed * 1.35) + aTangent * (0.28 * sin(seed * 3.0 + uTime * 0.35));
    vec3 pDispersed = aLayer < 0.5 ? p * 1.12 + disOffset * 0.25 : p * 1.18 + disOffset * (aLayer > 2.5 ? 1.15 : 0.78);

    // 7. Reconstruction: converging cleanly onto structured latitude/longitude rings
    float ringBand = floor((p.y + 1.2) * 4.0) / 4.0 - 1.0;
    float targetY = mix(p.y, ringBand * 0.96, 0.52);
    vec3 pRecon = vec3(p.x, targetY, p.z);
    pRecon = normalize(pRecon) * mix(r, 1.12, aLayer < 1.5 ? 0.55 : 0.18);
    float rConv = sin(uTime * 2.0 + seed * 4.0) * 0.025;
    pRecon += aRadial * rConv;

    // Blend all 8 atomic shapes cleanly
    float wCore = uShapeWeights0.x;
    vec3 pAtomic = p * wCore +
        pExpanded * wExp +
        pCondensed * wCon +
        pVortex * wVor +
        pRadiant * wRad +
        pExploratory * wExpL +
        pDispersed * wDis +
        pRecon * wRec;

    // Stability dampens jitter; low stability adds subtle organic turbulence
    float jitterScale = (1.0 - clamp(uStability, 0.1, 1.0)) * 0.085;
    float moveScale = clamp(uMovementIntensity, 0.2, 2.2);

    // Flowing harmonic waves passing through the 3D atomic lattice
    float freq = 1.9 + uWaveStructure * 0.9;
    float wavePhase = pAtomic.x * freq + pAtomic.y * (freq * 0.7) - pAtomic.z * (freq * 0.85) + uTime * uWaveSpeed * 1.45;
    float wave = sin(wavePhase + seed * 0.25) * cos(pAtomic.y * (freq * 0.9) - uTime * uWaveSpeed * 0.95);
    float bassExpand = min(0.2, uAudioBass * 0.16);
    float midVibe = sin(uTime * 11.0 + seed * 24.0 + pAtomic.y * 4.5) * uAudioMid * 0.038;
    float highShimmer = sin(uTime * 22.0 + seed * 53.0) * uAudioHigh * 0.022;
    float audioBoost = 1.0 + uAudioEnergy * 1.25 + uAudioBass * 0.72;

    float ambientDriftAmp = aLayer > 2.5 ? 0.44 : (0.016 + aLayer * 0.012 + jitterScale);
    vec3 drift = vec3(
      sin(uTime * uVelocity * (aLayer > 2.5 ? 0.24 : 0.82) + seed + pAtomic.y * 1.4),
      cos(uTime * uVelocity * (aLayer > 2.5 ? 0.19 : 0.72) + seed * 1.3 + pAtomic.z * 1.3),
      sin(uTime * uVelocity * (aLayer > 2.5 ? 0.22 : 0.78) + seed * 0.7 + pAtomic.x * 1.2)
    ) * ambientDriftAmp * (0.55 + moveScale * 0.45);

    pAtomic += drift;
    if (aLayer < 2.5) {
      pAtomic *= (1.0 + bassExpand * (0.45 + aLayer * 0.3));
    }
    pAtomic += aRadial * (wave * 0.062 * uWaveAmp * audioBoost + midVibe + highShimmer * aLayer * 0.5);

    // Listening / Audio Received inward pull
    float inward = clamp(uInwardPull, 0.0, 0.36);
    if (aLayer < 2.5) {
      pAtomic *= (1.0 - inward * (0.25 + 0.22 * aLayer));
    }

    // Radial energy pulse travelling outward through the atomic sphere
    float shellPulse = sin(r * 5.8 - uPulsePhase * 3.6);
    float pulseGlow = pow(max(0.0, shellPulse), 5.0) * (0.4 + uAudioEnergy * 0.9);
    pAtomic += aRadial * pulseGlow * 0.036;

    // Smooth layered rotation on atomic sphere
    float rotSpeed = aLayer < 0.5 ? 0.14 : (aLayer < 1.5 ? 0.09 : 0.05);
    pAtomic.xz = rot2(uTime * rotSpeed * uVelocity) * pAtomic.xz;

    // ------------------------------------------------------------------
    // INFINITE MORPHOLOGY: semantic target cloud + per-part animation
    // ------------------------------------------------------------------
    float mAmt = clamp(uMorphAmount, 0.0, 1.0);
    float mProg = smoothstep(0.0, 1.0, clamp(uMorphProgress, 0.0, 1.0));
    vec3 mp = aTargetPos;
    float pid = aPartId;

    // Subtle organic breathing on body, dark markings, limbs, tail
    if (pid < 0.5 || abs(pid - 10.0) < 0.4 || abs(pid - 18.0) < 0.4 || abs(pid - 11.0) < 0.4) {
      float bScale = 1.0 + uBreath * 0.028 + uAudioBass * 0.032;
      mp.x *= bScale;
      mp.z *= bScale;
      mp.y += uBreath * 0.012;
    }

    // Head group (head, ears, eyes, patches, nose, mouth) rotates together around uHeadCenter
    bool isHeadPart = (pid > 0.6 && pid < 9.4);
    if (isHeadPart) {
      vec3 local = mp - uHeadCenter;

      // Ear twitch for panda/animals
      if (abs(pid - 2.0) < 0.4) {
        local.xy = rot2(uEarTwitch) * local.xy;
      } else if (abs(pid - 3.0) < 0.4) {
        local.xy = rot2(-uEarTwitch) * local.xy;
      }

      // Crisp eye blinking (squash eye Y toward eye center height)
      if (abs(pid - 4.0) < 0.4 || abs(pid - 5.0) < 0.4) {
        float eyeRelY = local.y - 0.08;
        local.y = 0.08 + eyeRelY * (1.0 - clamp(uEyeBlink, 0.0, 0.96) * 0.92);
        local.x *= (1.0 + uEyeBlink * 0.14);
      }

      // Speech-synchronized mouth articulation (strictly driven by live audio!)
      if (abs(pid - 9.0) < 0.4) {
        float open = clamp(uMouthOpen, 0.0, 1.0);
        local.y -= open * (0.048 + 0.025 * (1.0 - clamp(abs(local.x) / 0.16, 0.0, 1.0)));
        local.x *= (1.0 + open * 0.18);
      }

      local.yz = rot2(uHeadPitch) * local.yz;
      local.xz = rot2(uHeadYaw) * local.xz;
      local.xy = rot2(uHeadRoll) * local.xy;
      mp = uHeadCenter + local;
    }

    // Articulated left/right wing flapping around spine hinge
    if (abs(pid - 12.0) < 0.4 || abs(pid - 13.0) < 0.4) {
      float side = abs(pid - 12.0) < 0.4 ? -1.0 : 1.0;
      float hingeX = side * 0.08;
      float dx = mp.x - hingeX;
      float angle = uWingFlap * 0.72 * side;
      float c = cos(angle);
      float s = sin(angle);
      mp.x = hingeX + dx * c;
      mp.z += abs(dx) * s * 0.85;
      mp.y += abs(dx) * s * 0.25;
    }

    // Blooming flower petals open/close smoothly
    if (abs(pid - 14.0) < 0.4) {
      float rad = length(mp.xz);
      float tilt = (uPetalOpen - 0.5) * 0.46;
      mp.y -= rad * tilt * 0.55;
      mp.xz *= (1.0 + (uPetalOpen - 0.5) * 0.24);
    }

    // Differential galactic spiral arm rotation
    if (abs(pid - 16.0) < 0.4) {
      float armR = length(mp.xz);
      float ang = uSpiralSpin * (1.15 - min(0.55, armR * 0.24));
      mp.xz = rot2(ang) * mp.xz;
    }

    // Ringed planet gentle axial tilt spin on rings & halo
    if (abs(pid - 15.0) < 0.4) {
      mp.xz = rot2(uPlanetSpin * 0.35) * mp.xz;
    }
    if (abs(pid - 17.0) < 0.4) {
      mp.xz = rot2(uTime * 0.22) * mp.xz;
    }

    // Living flame upward flicker
    if (abs(pid - 20.0) < 0.4) {
      float hNorm = clamp((mp.y + 0.8) / 2.2, 0.0, 1.0);
      mp.x += sin(uTime * 7.2 + mp.y * 4.5 + seed * 3.0) * 0.14 * hNorm * uFlameFlicker;
      mp.z += cos(uTime * 6.4 + mp.y * 3.8 + seed * 2.0) * 0.11 * hNorm * uFlameFlicker;
      mp.y += (uFlameFlicker - 0.5) * 0.18 * hNorm;
    }

    // Gentle whole-body bob & emotional joyful bounce while keeping feet grounded feel
    mp.y += uBodyBob + uBodyBounce;

    // Subtle organic fur/energy sparkle micro-drift on morphed atoms (tiny so panda stays crisp!)
    mp += aTargetNormal * (0.008 * sin(uTime * 2.3 + seed * 6.0) * (1.0 + uAudioHigh * 1.4));

    // Smooth identity-preserving curl transition from aFromPos -> animated mp
    float arc = sin(mProg * 3.14159265);
    vec3 curl = aTangent * arc * (0.28 + aSeed * 0.22);
    vec3 morphedFromToTarget = mix(aFromPos, mp, mProg) + curl;

    // Blend seamlessly between atomic sphere and morphed body
    p = mix(pAtomic, morphedFromToTarget, mAmt);

    // GPU-side disintegration & full-page spreading physics
    float d = clamp(uDisintegration, 0.0, 1.0);
    float stagger = smoothstep(0.0, 1.0, clamp((d * 1.35) - aSeed * 0.35, 0.0, 1.0));
    float curvedD = stagger * stagger * (3.0 - 2.0 * stagger);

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
      p.xz = rot2(swirl) * p.xz;
      vortexSpin = aTangent * curvedD * (1.6 + aSeed * 2.1);
    } else if (uDisintegrationStyle > 0.5) {
      radialOut *= (1.22 + 0.48 * sin(seed * 3.0));
      vortexSpin = aTangent * curvedD * 0.95 * sin(seed);
    } else {
      vortexSpin = aTangent * curvedD * 0.72 * (0.5 + sin(uTime * 0.35 + seed) * 0.5);
    }
    p += (radialOut * curvedD) + vortexSpin + pageFloat;

    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    float dist = max(1.2, -mvPosition.z);

    // Slightly fuller plush pinpoint atoms when morphed into recognisable creatures/objects
    float densityScale = clamp(0.84 + uDensity * 0.16, 0.72, 1.18);
    float layerScale = aLayer < 0.5 ? 0.78 : (aLayer < 1.5 ? 0.88 : (aLayer < 2.5 ? 0.96 : 0.65));
    float atomicSize = aSize * layerScale * densityScale;
    float targetSizeScale = mix(aFromSize, aTargetSize, mProg);
    float morphSize = max(0.88, targetSizeScale) * 1.38;
    float effectiveSize = mix(atomicSize, morphSize, mAmt);

    float pointSize = effectiveSize * uPointScale * uPixelRatio * (1.0 + uAudioHigh * 0.32 + curvedD * 0.3 + wRad * 0.14);
    gl_PointSize = clamp((pointSize * mix(19.5, 25.0, mAmt)) / dist, 1.45, mix(8.2, 10.5, mAmt));

    gl_Position = projectionMatrix * mvPosition;

    vLayer = aLayer;
    vSeed = aSeed;
    vWaveCrest = clamp(0.5 + 0.5 * wave, 0.0, 1.0);
    vDepth = clamp(1.18 - (dist - 3.8) / 7.5, 0.25, 1.0);
    vDisintegrate = curvedD;
    vMorphAmount = mAmt;
    vMorphColor = mix(aFromColor, aTargetColor, mProg);
    vMorphColorBlend = mix(aFromColorBlend, aTargetColorBlend, mProg);
    vPartId = pid;
    vEnergy = clamp(
      (0.62 + pulseGlow * 0.82 + vWaveCrest * 0.36 + wRad * 0.18 + uAudioEnergy * 0.55) *
        uBrightness *
        (0.7 + uGlow * 0.32) *
        (1.0 - uSleepFade * 0.72),
      0.08,
      1.82
    );
  }
`;

const ATOM_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColorMain;
  uniform vec3 uColorSecondary;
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
  varying vec3 vMorphColor;
  varying float vMorphColorBlend;
  varying float vMorphAmount;
  varying float vPartId;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // Crisp pinpoint nucleus + tight luminous halo
    float core = exp(-d * d * mix(36.0, 18.0, vMorphAmount * vMorphColorBlend));
    float halo = exp(-d * d * 9.5) * (0.32 + uGlow * 0.16);
    float shape = core * 1.05 + halo * 0.36;

    // Atomic identity colour
    float gradMix = smoothstep(0.15, 0.88, vSeed) * 0.42;
    vec3 atomicCol = mix(uColorMain * 1.15, uColorSecondary * 1.25, gradMix);
    atomicCol = mix(atomicCol, uColorGlow * 1.32, smoothstep(0.0, 2.0, vLayer) * 0.52);
    atomicCol = mix(atomicCol, uColorSecondary * 1.38, vWaveCrest * 0.3);
    atomicCol = mix(atomicCol, uColorDisint, vDisintegrate * 0.55);

    float centerHot = smoothstep(0.62, 0.99, core) * (vLayer < 1.6 ? 0.36 : 0.24);
    vec3 atomicFinal = mix(atomicCol, uColorCore, centerHot) * (0.95 + vEnergy * 0.72);

    // Anatomical fur/surface colour (crisp contrast for black & white panda!)
    float lum = dot(vMorphColor, vec3(0.299, 0.587, 0.114));
    vec3 morphCol = vMorphColor;
    // Give dark panda fur a subtle sapphire rim sheen so ears & eye patches stand out on matte black
    if (lum < 0.22) {
      morphCol = mix(morphCol, morphCol + uColorMain * 0.14, 0.35 + (1.0 - d * 2.0) * 0.18);
    } else {
      morphCol *= (0.94 + min(0.22, vEnergy * 0.12));
    }

    // Bright eye sparkle boost
    bool isEye = abs(vPartId - 4.0) < 0.4 || abs(vPartId - 5.0) < 0.4;
    if (isEye && vMorphAmount > 0.25) {
      morphCol = mix(morphCol, vec3(0.95, 0.99, 1.0), 0.72);
    }

    float anatMix = clamp(vMorphAmount * vMorphColorBlend, 0.0, 1.0);
    vec3 finalColor = mix(atomicFinal, morphCol, anatMix);

    float layerAlpha = vLayer < 0.5 ? 0.28 : (vLayer < 1.5 ? 0.76 : (vLayer < 2.5 ? 0.66 : 0.34));
    float sparkle = 0.62 + 0.38 * sin(vSeed * 47.0);
    float atomicAlpha = shape * layerAlpha * vDepth * sparkle * min(1.22, vEnergy);
    float morphAlpha = clamp((core * 1.15 + halo * 0.42) * (lum < 0.22 ? 0.96 : 0.9), 0.0, 0.96);

    float alpha = mix(atomicAlpha, morphAlpha, anatMix);
    gl_FragColor = vec4(finalColor, clamp(alpha, 0.0, 0.96));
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
  private currentAudioBass = 0;
  private currentAudioMid = 0;
  private currentAudioHigh = 0;
  private currentVoicePulse = 0;
  private pulsePhase = 0;

  // Reusable math objects (zero GC in loop)
  private readonly _colMain = new THREE.Color('#3b82f6');
  private readonly _colSecondary = new THREE.Color('#7c3aed');
  private readonly _colCore = new THREE.Color('#e0f2fe');
  private readonly _colGlow = new THREE.Color('#6d28d9');
  private readonly _colWave = new THREE.Color('#7c3aed');
  private readonly _colOrbital = new THREE.Color('#60a5fa');
  private readonly _colDisint = new THREE.Color('#38bdf8');
  private readonly _targetCol = new THREE.Color();

  private activeParticleCount = 0;
  private stateRef: { current: AtomicEngineState };
  private sampleAudioRef: { current?: () => Readonly<AudioMetricsFrame> };
  private identityController: VISIONIdentityController;
  private onTelemetry?: (t: EngineTelemetry) => void;

  // Infinite Morphology & One-Billion-Particle Architecture subsystems
  private readonly shapeGenerator = new ShapeGenerationEngine();
  private readonly universeManager = new ParticleUniverseManager();
  private readonly gpuResources = new GPUResourceManager();
  private readonly streamingEngine = new ParticleStreamingEngine();
  private readonly lodController = new ParticleLODController();
  private readonly budgetController = new PerformanceBudgetController('balanced');
  private readonly motionEngine = new ProceduralMotionEngine();
  private readonly speechMotion = new SpeechSynchronizedMotion();
  private readonly transformMemory = new TransformationMemory();

  // Reusable GPU morph target typed-array views
  private basePositionsArr!: Float32Array;
  private fromPosArr!: Float32Array;
  private fromColorArr!: Float32Array;
  private fromColorBlendArr!: Float32Array;
  private fromSizeArr!: Float32Array;
  private targetPosArr!: Float32Array;
  private targetNormalArr!: Float32Array;
  private targetColorArr!: Float32Array;
  private targetColorBlendArr!: Float32Array;
  private partIdArr!: Float32Array;
  private targetSizeArr!: Float32Array;

  // Live morph animation state
  private targetMorphAmount = 0;
  private currentMorphAmount = 0;
  private targetMorphProgress = 1;
  private currentMorphProgress = 1;
  private currentHeadCenter = new THREE.Vector3(0, 0.58, 0.1);
  private targetHasAnatomicalColors = false;
  private lastTransformMs = 0;
  private latestRenderedCount = 0;
  private shellMeshLines!: THREE.LineSegments;
  private shellMeshMat!: THREE.LineBasicMaterial;
  private orbitalLines: Array<{
    mat: THREE.ShaderMaterial;
    group: THREE.Group;
    baseRotX: number;
    baseRotY: number;
    baseRotZ: number;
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
    sampleAudioRef?: { current?: () => Readonly<AudioMetricsFrame> },
    identityController?: VISIONIdentityController,
  ) {
    this.container = container;
    this.stateRef = stateRef;
    this.sampleAudioRef = sampleAudioRef ?? {};
    this.identityController = identityController ?? new VISIONIdentityController();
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
    this.budgetController.setTier(mapPresetToTier(stateRef.current.particleEngine.qualityPreset));
    this.buildParticleSystem(this.resolveParticleCount(stateRef.current.particleEngine.qualityPreset));
    this.buildOrbitalSystem();
    this.buildFlowingEnergyWaves();

    // Real WebGPU feature probe (falls back honestly to WebGL2 if unavailable)
    void this.universeManager.probeWebGPUSupport();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindInteractions();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);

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

  private handleContextRestored = () => {
    if (this.disposed) return;
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.handleResize();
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

    // Allocate reusable infinite-morphology target & continuity buffers once per system size
    this.basePositionsArr = positions;
    this.fromPosArr = new Float32Array(positions);
    this.fromColorArr = new Float32Array(count * 3);
    this.fromColorBlendArr = new Float32Array(count);
    this.fromSizeArr = new Float32Array(sizes);
    this.targetPosArr = new Float32Array(positions);
    this.targetNormalArr = new Float32Array(radials);
    this.targetColorArr = new Float32Array(count * 3);
    this.targetColorBlendArr = new Float32Array(count);
    this.partIdArr = new Float32Array(count);
    this.partIdArr.fill(PART_ID.body);
    this.targetSizeArr = new Float32Array(sizes);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aRadial', new THREE.BufferAttribute(radials, 3));
    geometry.setAttribute('aTangent', new THREE.BufferAttribute(tangents, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geometry.setAttribute('aLayer', new THREE.BufferAttribute(layers, 1));

    geometry.setAttribute('aFromPos', new THREE.BufferAttribute(this.fromPosArr, 3));
    geometry.setAttribute('aFromColor', new THREE.BufferAttribute(this.fromColorArr, 3));
    geometry.setAttribute('aFromColorBlend', new THREE.BufferAttribute(this.fromColorBlendArr, 1));
    geometry.setAttribute('aFromSize', new THREE.BufferAttribute(this.fromSizeArr, 1));
    geometry.setAttribute('aTargetPos', new THREE.BufferAttribute(this.targetPosArr, 3));
    geometry.setAttribute('aTargetNormal', new THREE.BufferAttribute(this.targetNormalArr, 3));
    geometry.setAttribute('aTargetColor', new THREE.BufferAttribute(this.targetColorArr, 3));
    geometry.setAttribute('aTargetColorBlend', new THREE.BufferAttribute(this.targetColorBlendArr, 1));
    geometry.setAttribute('aPartId', new THREE.BufferAttribute(this.partIdArr, 1));
    geometry.setAttribute('aTargetSize', new THREE.BufferAttribute(this.targetSizeArr, 1));
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 8);

    const totalVertexBytes =
      positions.byteLength +
      radials.byteLength +
      tangents.byteLength +
      sizes.byteLength +
      seeds.byteLength +
      layers.byteLength +
      this.fromPosArr.byteLength +
      this.fromColorArr.byteLength +
      this.fromColorBlendArr.byteLength +
      this.fromSizeArr.byteLength +
      this.targetPosArr.byteLength +
      this.targetNormalArr.byteLength +
      this.targetColorArr.byteLength +
      this.targetColorBlendArr.byteLength +
      this.partIdArr.byteLength +
      this.targetSizeArr.byteLength;
    this.gpuResources.recordAllocation('particle_vertex_buffers', totalVertexBytes);
    this.latestRenderedCount = count;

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
          uAudioMid: { value: 0 },
          uAudioHigh: { value: 0 },
          uWaveAmp: { value: 1.0 },
          uWaveSpeed: { value: 1.0 },
          uInwardPull: { value: 0 },
          uPulsePhase: { value: 0 },
          uSleepFade: { value: 0 },
          uShapeWeights0: { value: new THREE.Vector4(1, 0, 0, 0) },
          uShapeWeights1: { value: new THREE.Vector4(0, 0, 0, 0) },
          uMovementIntensity: { value: 1.0 },
          uStability: { value: 0.94 },
          uDensity: { value: 1.0 },
          uWaveStructure: { value: 0.9 },
          uColorMain: { value: this._colMain.clone() },
          uColorSecondary: { value: this._colSecondary.clone() },
          uColorCore: { value: this._colCore.clone() },
          uColorGlow: { value: this._colGlow.clone() },
          uColorDisint: { value: this._colDisint.clone() },
          // Infinite morphology uniforms
          uMorphAmount: { value: 0 },
          uMorphProgress: { value: 1 },
          uHeadCenter: { value: this.currentHeadCenter.clone() },
          uHeadYaw: { value: 0 },
          uHeadPitch: { value: 0 },
          uHeadRoll: { value: 0 },
          uEyeBlink: { value: 0 },
          uMouthOpen: { value: 0 },
          uWingFlap: { value: 0 },
          uPetalOpen: { value: 0.5 },
          uBreath: { value: 0 },
          uBodyBob: { value: 0 },
          uBodyBounce: { value: 0 },
          uEarTwitch: { value: 0 },
          uSpiralSpin: { value: 0 },
          uPlanetSpin: { value: 0 },
          uFlameFlicker: { value: 0.5 },
        },
        vertexShader: ATOM_VERTEX_SHADER,
        fragmentShader: ATOM_FRAGMENT_SHADER,
      });
    }

    this.particlePoints = new THREE.Points(geometry, this.particleMat);
    this.particlePoints.frustumCulled = false;
    this.rootGroup.add(this.particlePoints);

    // If a morph shape is already active when quality preset changes, re-stream seamlessly
    const activeMorph = this.transformMemory.getCurrentShape();
    if (activeMorph !== 'atomic_sphere' && !this.disposed) {
      void this.morphToShape(activeMorph, {
        customDescription: this.transformMemory.getCustomDescription(),
        reason: 'Re-sampled for quality tier change',
        source: 'system',
      });
    }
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
        baseRotX: spec.rotX,
        baseRotY: spec.rotY,
        baseRotZ: spec.rotZ,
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
    this.budgetController.setTier(mapPresetToTier(preset));
    const target = this.resolveParticleCount(preset);
    if (Math.abs(target - this.activeParticleCount) > 500) {
      this.buildParticleSystem(target);
    }
  }

  public getActiveMorphShape(): MorphShapeId {
    return this.transformMemory.getCurrentShape();
  }

  public getActiveMorphLabel(): string {
    return this.transformMemory.getCurrentLabel();
  }

  public triggerWingFlap(): void {
    this.motionEngine.triggerFlapBoost(1.5);
  }

  public getUniverseMetrics(): ParticleUniverseMetrics {
    const allocatedCapacity = Math.max(
      this.activeParticleCount,
      this.gpuResources.getSnapshot().pooledCapacity,
    );
    return this.universeManager.buildMetrics({
      allocatedCapacity,
      residentGpuParticles: this.activeParticleCount,
      activeSimulatedParticles: this.activeParticleCount,
      renderedThisFrame: this.latestRenderedCount,
      estimatedGpuMemoryBytes: this.gpuResources.getTotalBytes(),
      qualityTier: this.budgetController.getTier(),
      fps: this.budgetController.getAverageFps(),
      lastTransformMs: this.lastTransformMs,
    });
  }

  /**
   * Smoothly morphs VISION's actual atomic particle body into any supported
   * shape without spawning unrelated objects or interrupting speech/listening.
   * Uses monotonic job-ID cancellation so rapid shape requests abort stale work cleanly.
   */
  public async morphToShape(
    shapeId: MorphShapeId,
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
    cancelled?: boolean;
    durationMs: number;
    note?: string;
  }> {
    if (this.disposed) {
      return {
        ok: false,
        shapeId: this.transformMemory.getCurrentShape(),
        label: this.transformMemory.getCurrentLabel(),
        durationMs: 0,
      };
    }

    const job = this.transformMemory.beginTransformJob(shapeId);
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();

    if (shapeId === 'atomic_sphere') {
      this.streamingEngine.cancelActive();
      this.targetMorphAmount = 0;
      this.targetHasAnatomicalColors = false;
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
        durationMs: dt,
      };
    }

    try {
      const mesh = await this.shapeGenerator.generate(shapeId, {
        customDescription: options?.customDescription,
        signal: job.controller.signal,
      });
      if (!this.transformMemory.isCurrentJob(job.jobId) || this.disposed) {
        return {
          ok: false,
          shapeId: this.transformMemory.getCurrentShape(),
          label: this.transformMemory.getCurrentLabel(),
          cancelled: true,
          durationMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0,
        };
      }

      const cloud = geometryToParticles(mesh, this.activeParticleCount, {
        signal: job.controller.signal,
      });
      if (!this.transformMemory.isCurrentJob(job.jobId) || this.disposed) {
        return {
          ok: false,
          shapeId: this.transformMemory.getCurrentShape(),
          label: this.transformMemory.getCurrentLabel(),
          cancelled: true,
          durationMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0,
        };
      }

      // Snapshot current displayed positions/colors into aFrom* for continuity!
      const wasAtomic = this.currentMorphAmount < 0.08;
      const pMix = THREE.MathUtils.clamp(this.currentMorphProgress, 0, 1);
      for (let i = 0; i < this.activeParticleCount; i++) {
        const i3 = i * 3;
        if (wasAtomic) {
          this.fromPosArr[i3] = this.basePositionsArr[i3];
          this.fromPosArr[i3 + 1] = this.basePositionsArr[i3 + 1];
          this.fromPosArr[i3 + 2] = this.basePositionsArr[i3 + 2];
          this.fromColorArr[i3] = this._colMain.r;
          this.fromColorArr[i3 + 1] = this._colMain.g;
          this.fromColorArr[i3 + 2] = this._colMain.b;
          this.fromColorBlendArr[i] = 0;
          this.fromSizeArr[i] = 1.0;
        } else {
          this.fromPosArr[i3] = this.fromPosArr[i3] + (this.targetPosArr[i3] - this.fromPosArr[i3]) * pMix;
          this.fromPosArr[i3 + 1] = this.fromPosArr[i3 + 1] + (this.targetPosArr[i3 + 1] - this.fromPosArr[i3 + 1]) * pMix;
          this.fromPosArr[i3 + 2] = this.fromPosArr[i3 + 2] + (this.targetPosArr[i3 + 2] - this.fromPosArr[i3 + 2]) * pMix;
          this.fromColorArr[i3] = this.fromColorArr[i3] + (this.targetColorArr[i3] - this.fromColorArr[i3]) * pMix;
          this.fromColorArr[i3 + 1] = this.fromColorArr[i3 + 1] + (this.targetColorArr[i3 + 1] - this.fromColorArr[i3 + 1]) * pMix;
          this.fromColorArr[i3 + 2] = this.fromColorArr[i3 + 2] + (this.targetColorArr[i3 + 2] - this.fromColorArr[i3 + 2]) * pMix;
          this.fromColorBlendArr[i] =
            this.fromColorBlendArr[i] +
            (this.targetColorBlendArr[i] - this.fromColorBlendArr[i]) * pMix;
          this.fromSizeArr[i] = this.fromSizeArr[i] + (this.targetSizeArr[i] - this.fromSizeArr[i]) * pMix;
        }
      }

      const streamRes = await this.streamingEngine.streamCloudIntoBuffers(
        cloud,
        {
          positions: this.targetPosArr,
          normals: this.targetNormalArr,
          colors: this.targetColorArr,
          colorBlend: this.targetColorBlendArr,
          partIds: this.partIdArr,
          sizes: this.targetSizeArr,
        },
        {
          chunkSize: this.isSoftwareGl ? 14_000 : 12_288,
          signal: job.controller.signal,
          yieldBetweenChunks: !this.isSoftwareGl && this.activeParticleCount > 24_000,
        },
      );

      if (!streamRes.completed || !this.transformMemory.isCurrentJob(job.jobId) || this.disposed) {
        return {
          ok: false,
          shapeId: this.transformMemory.getCurrentShape(),
          label: this.transformMemory.getCurrentLabel(),
          cancelled: true,
          durationMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0,
        };
      }

      const geo = this.particlePoints.geometry;
      (geo.attributes.aFromPos as THREE.BufferAttribute).needsUpdate = true;
      (geo.attributes.aFromColor as THREE.BufferAttribute).needsUpdate = true;
      (geo.attributes.aFromColorBlend as THREE.BufferAttribute).needsUpdate = true;
      (geo.attributes.aFromSize as THREE.BufferAttribute).needsUpdate = true;
      (geo.attributes.aTargetPos as THREE.BufferAttribute).needsUpdate = true;
      (geo.attributes.aTargetNormal as THREE.BufferAttribute).needsUpdate = true;
      (geo.attributes.aTargetColor as THREE.BufferAttribute).needsUpdate = true;
      (geo.attributes.aTargetColorBlend as THREE.BufferAttribute).needsUpdate = true;
      (geo.attributes.aPartId as THREE.BufferAttribute).needsUpdate = true;
      (geo.attributes.aTargetSize as THREE.BufferAttribute).needsUpdate = true;

      this.currentHeadCenter.set(cloud.headCenter[0], cloud.headCenter[1], cloud.headCenter[2]);
      this.currentMorphProgress = 0;
      this.targetMorphProgress = 1;
      this.targetMorphAmount = 1;
      this.targetHasAnatomicalColors = Boolean(MORPH_SHAPE_CATALOG[shapeId]?.hasAnatomicalColors);

      // Face the transformed character directly toward the viewer smoothly
      this.targetRotY = 0;
      this.targetRotX = shapeId === 'galaxy' ? 0.52 : shapeId === 'planet' ? 0.22 : 0.08;

      if (options?.flapBoost) {
        this.motionEngine.triggerFlapBoost(1.5);
      }

      const durationMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
      this.lastTransformMs = durationMs;
      this.transformMemory.commitShape({
        toShape: shapeId,
        source: options?.source ?? 'user',
        reason: options?.reason ?? `Transformed into ${cloud.label}`,
        durationMs,
        keepTalking: options?.keepTalking,
        emotionAtTime: options?.emotion ?? this.stateRef.current.visionEmotion,
        customDescription: options?.customDescription,
        label: cloud.label,
      });
      this.transformMemory.finishJob(job.jobId);

      return {
        ok: true,
        shapeId,
        label: cloud.label,
        durationMs,
        note: cloud.note,
      };
    } catch (err) {
      this.transformMemory.finishJob(job.jobId);
      const isAbort = err instanceof Error && err.name === 'AbortError';
      return {
        ok: false,
        shapeId: this.transformMemory.getCurrentShape(),
        label: this.transformMemory.getCurrentLabel(),
        cancelled: isAbort,
        durationMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0,
        note: err instanceof Error ? err.message : 'Transformation failed gracefully',
      };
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

    // Unified identity & emotion/cognitive/audio state step (zero DOM deps, smooth damped interpolation)
    const activeEmotionId = state.emotion.manualEmotion ?? state.visionEmotion;
    const emotionWeights: EmotionWeight[] =
      state.emotion.manualEmotion
        ? [{ id: state.emotion.manualEmotion, weight: 1 }]
        : state.emotionWeights && state.emotionWeights.length > 0
          ? state.emotionWeights
          : [{ id: activeEmotionId, weight: 1 }];

    const liveAudio = this.sampleAudioRef.current?.();
    const voiceState: VoiceSessionState = state.voiceSessionState ?? 'idle';
    const audioAnim = state.audioAnimation ?? {
      enabled: true,
      micReactive: true,
      speakerReactive: true,
      sensitivity: 1.0,
      particleIntensity: 1.0,
      waveIntensity: 1.0,
      frequencyBandIntensity: 1.0,
      idleIntensity: 1.0,
    };

    const effectiveAudioFrame: AudioMetricsFrame | undefined = liveAudio
      ? liveAudio
      : state.audioEnergy > 0.001 || state.audioBass > 0.001 || state.audioMid > 0.001
        ? {
            rms: state.audioEnergy,
            peak: state.audioEnergy,
            low: state.audioBass,
            mid: state.audioMid,
            high: state.audioHigh,
            intensity: state.audioEnergy,
            voiceActive: state.audioEnergy > 0.05,
            speechOnset: false,
            silenceMs: 0,
            source: 'output',
          }
        : undefined;

    const idStep = this.identityController.step(rawDt, {
      emotions: emotionWeights,
      emotionAnimationEnabled: state.emotion.animationEnabled,
      emotionIntensity: state.emotion.intensity,
      emotionColorOverride: state.appearance.emotionColorOverride,
      colorBlending: state.appearance.colorBlending,
      customEmotionOverrides: state.emotion.customOverrides,
      operationalState: state.operationalState,
      voiceSessionState: voiceState,
      explicitCognitiveActivity: state.cognitiveActivity,
      appearanceBrightness: state.appearance.brightness,
      appearanceGlow: state.appearance.glowIntensity,
      appearanceWaveIntensity: state.appearance.waveIntensity,
      audioFrame: effectiveAudioFrame,
      audioAnimation: audioAnim,
    });

    const phys = idStep.state;
    const idAudio = idStep.audio;

    // Smooth layered colours from unified identity palette
    const colorAlpha = 1 - Math.exp(-Math.max(1.2, state.appearance.transitionSpeed) * rawDt);
    const lerpCol = (target: THREE.Color, hex: string) => {
      const rgb = hexToRgb(hex);
      this._targetCol.setRGB(rgb.r / 255, rgb.g / 255, rgb.b / 255);
      target.lerp(this._targetCol, colorAlpha);
    };

    lerpCol(this._colMain, phys.palette.mainParticles);
    lerpCol(this._colSecondary, phys.palette.energyWaves);
    lerpCol(this._colCore, phys.palette.particleCores);
    lerpCol(this._colGlow, phys.palette.particleGlow);
    lerpCol(this._colOrbital, phys.palette.orbitalTrails);
    lerpCol(this._colWave, phys.palette.energyWaves);
    lerpCol(this._colDisint, phys.palette.disintegration);

    // Subtle warning tint only on active voice error state
    if (voiceState === 'error') {
      lerpCol(this._colMain, '#f97316');
      lerpCol(this._colGlow, '#ef4444');
    }

    // Disintegration & full-page spreading physics combined with identity dispersion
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
        targetDisint = Math.max(0, phys.dispersion * 0.42);
    }

    if (this.currentCameraZ > 7.2 && state.disintegrationMode === 'none') {
      targetDisint = Math.max(targetDisint, THREE.MathUtils.clamp((this.currentCameraZ - 7.2) / 3.2, 0, 0.55));
    }

    const damp = (cur: number, tgt: number, k: number) => THREE.MathUtils.damp(cur, tgt, k, rawDt);

    this.currentAudio = damp(this.currentAudio, idAudio.overallIntensity, 14.0);
    this.currentAudioBass = damp(this.currentAudioBass, idAudio.coreExpansion, 12.0);
    this.currentAudioMid = damp(this.currentAudioMid, idAudio.orbitalDrive, 15.0);
    this.currentAudioHigh = damp(this.currentAudioHigh, idAudio.highShimmer, 16.0);
    this.currentVoicePulse = idAudio.speechPulse;

    const targetSleep = op === 'sleep' ? 1.0 : 0.0;
    if (op === 'sleep') {
      targetDisint = Math.max(targetDisint, 0.68);
    } else if (voiceState === 'interrupted') {
      targetDisint = Math.max(targetDisint, 0.08);
      disintStyle = 1;
    } else if (phys.activeShape === 'vortex') {
      disintStyle = 2;
    }

    const disintSpeed =
      targetDisint > this.currentDisintegration
        ? state.particleEngine.disintegrationSpeed * 1.8
        : state.particleEngine.reconstructionSpeed *
          (state.reconstructionMode === 'rapid' ? 3.2 : state.reconstructionMode === 'slow' ? 0.9 : 1.7) *
          (0.75 + phys.reconstruction * 0.25);

    this.currentDisintegration = damp(this.currentDisintegration, targetDisint, disintSpeed);
    this.currentSleepFade = damp(this.currentSleepFade, targetSleep, state.particleEngine.sleepTransitionSpeed * 2.0);
    this.currentInwardPull = damp(this.currentInwardPull, idStep.inwardPull, 4.5);

    this.currentBrightness = damp(this.currentBrightness, phys.brightness, 5.0);
    this.currentVelocity = damp(this.currentVelocity, phys.particleVelocity, 4.6);
    this.currentOrbitalSpeed = damp(this.currentOrbitalSpeed, phys.orbitalSpeed, 4.6);
    this.currentWaveAmp = damp(this.currentWaveAmp, phys.waveIntensity, 4.6);
    this.currentWaveSpeed = damp(this.currentWaveSpeed, phys.waveSpeed, 4.4);
    this.currentGlow = damp(this.currentGlow, phys.glowIntensity, 4.6);

    this.pulsePhase += rawDt * (idStep.pulseRate + this.currentAudio * 1.45 + this.currentAudioBass * 0.65);

    // Smooth camera and rotation (slow auto-orbit gently pauses on frontal characters like panda)
    const activeMorphShape = this.transformMemory.getCurrentShape();
    const isMorphed = this.currentMorphAmount > 0.08;
    const isFrontalCharacter =
      activeMorphShape === 'panda' ||
      activeMorphShape === 'face' ||
      activeMorphShape === 'silhouette' ||
      activeMorphShape === 'cat' ||
      activeMorphShape === 'dog';

    this.currentCameraZ = damp(this.currentCameraZ, this.targetCameraZ, 6.0);
    if (!this.isDragging) {
      if (isFrontalCharacter && this.targetMorphAmount > 0.5) {
        // Gentle living sway facing the viewer so panda eyes/face stay always readable
        const gentleFaceYaw = Math.sin(this.elapsed * 0.35) * 0.14;
        this.targetRotY = damp(this.targetRotY, gentleFaceYaw, 2.0);
      } else {
        this.targetRotY += rawDt * 0.045 * this.currentOrbitalSpeed;
      }
    }
    this.currentRotX = damp(this.currentRotX, this.targetRotX, 5.5);
    this.currentRotY = damp(this.currentRotY, this.targetRotY, 5.5);

    this.camera.position.z = this.currentCameraZ;
    const targetHeroY = THREE.MathUtils.lerp(
      isFrontalCharacter && isMorphed ? 0.52 : 0.92,
      0.0,
      this.currentDisintegration,
    );
    this.rootGroup.position.y = damp(this.rootGroup.position.y, targetHeroY, 4.0);
    this.rootGroup.rotation.x = this.currentRotX;
    this.rootGroup.rotation.y = this.currentRotY;

    // Smooth morph transitions & shape-aware procedural animations + speech lip-sync
    this.currentMorphAmount = damp(this.currentMorphAmount, this.targetMorphAmount, 2.8);
    this.currentMorphProgress = damp(this.currentMorphProgress, this.targetMorphProgress, 3.0);

    // Switch blending cleanly so dark panda ears/eye patches/limbs read crisply on matte black
    const wantNormalBlend = this.currentMorphAmount > 0.12 && this.targetHasAnatomicalColors;
    const desiredBlending = wantNormalBlend ? THREE.NormalBlending : THREE.AdditiveBlending;
    if (this.particleMat.blending !== desiredBlending) {
      this.particleMat.blending = desiredBlending;
      this.particleMat.needsUpdate = true;
    }

    const speechDelta = this.speechMotion.step(
      effectiveAudioFrame,
      rawDt,
      voiceState === 'speaking' || op === 'speaking',
    );
    const activeProfile =
      MORPH_SHAPE_CATALOG[activeMorphShape]?.motionProfile ?? 'atomic';
    const motionFrame = this.motionEngine.step({
      profile: activeProfile,
      time: this.elapsed,
      dtSec: rawDt,
      emotion: phys.primaryEmotion,
      speech: speechDelta,
      listening: voiceState === 'listening' || op === 'listening',
    });

    // Update particle shader uniforms including real 8-shape weight vectors + morph uniforms
    const pGain = audioAnim.particleIntensity;
    const u = this.particleMat.uniforms;
    const { w0, w1 } = idStep.encodedShapeWeights;
    u.uTime.value = this.elapsed;
    u.uPointScale.value = state.appearance.particleSize;
    u.uVelocity.value = this.currentVelocity;
    u.uBrightness.value = this.currentBrightness;
    u.uGlow.value = this.currentGlow;
    u.uDisintegration.value = this.currentDisintegration;
    u.uDisintegrationStyle.value = disintStyle;
    u.uAudioEnergy.value = this.currentAudio * pGain;
    u.uAudioBass.value = this.currentAudioBass * pGain;
    u.uAudioMid.value = this.currentAudioMid * pGain;
    u.uAudioHigh.value = this.currentAudioHigh * pGain;
    u.uWaveAmp.value = this.currentWaveAmp;
    u.uWaveSpeed.value = this.currentWaveSpeed;
    u.uInwardPull.value = this.currentInwardPull;
    u.uPulsePhase.value = this.pulsePhase;
    u.uSleepFade.value = this.currentSleepFade;
    u.uShapeWeights0.value.set(w0[0], w0[1], w0[2], w0[3]);
    u.uShapeWeights1.value.set(w1[0], w1[1], w1[2], w1[3]);
    u.uMovementIntensity.value = phys.movementIntensity;
    u.uStability.value = phys.physicalStability;
    u.uDensity.value = phys.particleDensity;
    u.uWaveStructure.value = phys.waveStructure;
    u.uColorMain.value.copy(this._colMain);
    u.uColorSecondary.value.copy(this._colSecondary);
    u.uColorCore.value.copy(this._colCore);
    u.uColorGlow.value.copy(this._colGlow);
    u.uColorDisint.value.copy(this._colDisint);

    u.uMorphAmount.value = this.currentMorphAmount;
    u.uMorphProgress.value = this.currentMorphProgress;
    u.uHeadCenter.value.copy(this.currentHeadCenter);
    u.uHeadYaw.value = motionFrame.headYaw;
    u.uHeadPitch.value = motionFrame.headPitch;
    u.uHeadRoll.value = motionFrame.headRoll;
    u.uEyeBlink.value = motionFrame.eyeBlink;
    u.uMouthOpen.value = motionFrame.mouthOpen;
    u.uWingFlap.value = motionFrame.wingFlap;
    u.uPetalOpen.value = motionFrame.petalOpen;
    u.uBreath.value = motionFrame.breathPhase;
    u.uBodyBob.value = motionFrame.bodyBob;
    u.uBodyBounce.value = motionFrame.bodyBounce;
    u.uEarTwitch.value = motionFrame.earTwitch;
    u.uSpiralSpin.value = motionFrame.spiralSpin;
    u.uPlanetSpin.value = motionFrame.planetSpin;
    u.uFlameFlicker.value = motionFrame.flameFlicker;

    // Fade core sphere glow & constellation mesh cleanly out when morphed into a character/object
    const morphFade = 1 - THREE.MathUtils.clamp(this.currentMorphAmount * 1.15, 0, 1);
    const formScale = THREE.MathUtils.clamp(phys.particleDistribution, 0.72, 1.38);
    this.coreGlowMesh.scale.setScalar(formScale * (1 - this.currentInwardPull * 0.25));
    this.coreGlowMat.uniforms.uColorInner.value.copy(this._colMain);
    this.coreGlowMat.uniforms.uColorOuter.value.copy(this._colOrbital);
    this.coreGlowMat.uniforms.uIntensity.value = Math.max(
      0.0,
      0.4 *
        morphFade *
        this.currentGlow *
        (1 - this.currentDisintegration * 0.72) *
        (1 - this.currentSleepFade * 0.85),
    );

    const shellScale = formScale * (1 - this.currentInwardPull * 0.34) + this.currentDisintegration * 0.25;
    this.shellMeshLines.scale.setScalar(shellScale);
    this.shellMeshLines.rotation.y += rawDt * 0.08 * this.currentVelocity;
    this.shellMeshMat.color.copy(this._colOrbital);
    this.shellMeshMat.opacity = Math.max(
      0,
      (0.14 + this.currentAudio * 0.14) *
        morphFade *
        Math.max(0, 1 - this.currentDisintegration * 2.2) *
        (1 - this.currentSleepFade * 0.85) *
        (0.55 + phys.physicalStability * 0.45),
    );

    // Gently soften & widen orbitals when morphed so they frame rather than obscure the panda/shape
    const orbMorphOpacity = THREE.MathUtils.lerp(1.0, 0.28, this.currentMorphAmount);
    const orbMorphScale = THREE.MathUtils.lerp(1.0, 1.24, this.currentMorphAmount);
    this.orbitalGroup.visible = state.particleEngine.enableOrbitals;
    if (this.orbitalGroup.visible) {
      const orbScale = (0.84 + formScale * 0.16) * orbMorphScale;
      const tiltVar = phys.orbitalConfig;
      this.orbitalLines.forEach((orb, idx) => {
        orb.group.scale.setScalar(orbScale);
        orb.group.rotateOnAxis(orb.axis, rawDt * orb.speed * this.currentOrbitalSpeed * 0.18);
        if (tiltVar > 0.12) {
          orb.group.rotation.x += Math.sin(this.elapsed * 0.55 + idx * 1.4) * rawDt * tiltVar * 0.18;
        }
        orb.mat.uniforms.uTime.value = this.elapsed;
        orb.mat.uniforms.uColorWave.value.copy(this._colOrbital);
        orb.mat.uniforms.uColorCore.value.copy(this._colCore);
        orb.mat.uniforms.uAudioEnergy.value = this.currentAudio;
        orb.mat.uniforms.uWaveAmp.value = 0.04 + this.currentAudio * 0.18 + tiltVar * 0.05;
        orb.mat.uniforms.uWaveSpeed.value = this.currentWaveSpeed * 0.65;
        orb.mat.uniforms.uDisintegration.value = this.currentDisintegration;
        orb.mat.uniforms.uOpacity.value = Math.max(
          0,
          (0.46 + this.currentGlow * 0.14) * orbMorphOpacity * (1 - this.currentSleepFade * 0.92),
        );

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
        orb.nodeMat.uniforms.uScale.value = 0.9 + this.currentAudio * 0.45 + this.currentVoicePulse * 0.25;
        orb.nodeMat.uniforms.uOpacity.value = Math.max(
          0,
          0.95 * orbMorphOpacity * (1 - this.currentSleepFade * 0.9),
        );
      });
    }

    // Update subtle inner energy ribbons (softly faded when transformed)
    this.waveGroup.visible = state.particleEngine.enableWaves;
    if (this.waveGroup.visible) {
      for (const wv of this.waveLines) {
        wv.group.scale.setScalar(formScale * orbMorphScale);
        wv.group.rotation.y += rawDt * wv.speed * this.currentWaveSpeed * 0.45;
        wv.group.rotation.x += rawDt * wv.speed * 0.12;
        wv.mat.uniforms.uTime.value = this.elapsed;
        wv.mat.uniforms.uColorWave.value.copy(this._colWave);
        wv.mat.uniforms.uColorCore.value.copy(this._colCore);
        wv.mat.uniforms.uAudioEnergy.value = this.currentAudio;
        wv.mat.uniforms.uWaveAmp.value = this.currentWaveAmp * 0.65 * (0.75 + phys.waveStructure * 0.25);
        wv.mat.uniforms.uWaveSpeed.value = this.currentWaveSpeed;
        wv.mat.uniforms.uDisintegration.value = this.currentDisintegration;
        wv.mat.uniforms.uOpacity.value = Math.max(
          0,
          (0.24 + this.currentGlow * 0.12) * morphFade * (1 - this.currentSleepFade * 0.92),
        );
      }
    }

    // Real LOD drawRange enforcement & adaptive FPS budget recording
    const instFps = Math.min(120, Math.round(1 / rawDt));
    const budgetState = this.budgetController.recordFrame(instFps, this.isSoftwareGl);
    const lod = this.lodController.compute({
      residentCount: this.activeParticleCount,
      activeSimulatedCount: this.activeParticleCount,
      cameraDistance: this.currentCameraZ,
      budgetFactor: budgetState.budgetFactor,
      isMorphing: this.currentMorphProgress < 0.98,
      inFrustum: true,
    });
    this.latestRenderedCount = lod.renderedThisFrame;
    this.particlePoints.geometry.setDrawRange(0, lod.renderedThisFrame);

    this.renderer.render(this.scene, this.camera);

    // Throttled telemetry (~1.5Hz max, never 60Hz React updates)
    this.fpsSamples.push(instFps);
    if (this.fpsSamples.length > 20) this.fpsSamples.shift();
    if (this.onTelemetry && now - this.lastTelemetryTime > 650) {
      this.lastTelemetryTime = now;
      const avgFps = Math.round(
        this.fpsSamples.reduce((a, b) => a + b, 0) / Math.max(1, this.fpsSamples.length),
      );
      const universeMetrics = this.getUniverseMetrics();
      this.onTelemetry({
        activeParticles: this.activeParticleCount,
        targetCapacity: universeMetrics.universeCapacity,
        fps: avgFps,
        backend: universeMetrics.backend,
        isSoftwareGl: this.isSoftwareGl,
        disintegrationAmount: Number(this.currentDisintegration.toFixed(2)),
        zoomLevel: Number((5.4 / this.currentCameraZ).toFixed(2)),
        activeShape: phys.activeShape,
        colorProfile: phys.colorProfile,
        primaryColor: phys.primaryColor,
        secondaryColor: phys.secondaryColor,
        transitionActive: phys.transitioning || this.currentMorphProgress < 0.95,
        morphShape: activeMorphShape,
        morphLabel: this.transformMemory.getCurrentLabel(),
        morphAmount: Number(this.currentMorphAmount.toFixed(2)),
        universeMetrics,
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
    this.streamingEngine.cancelActive();
    this.transformMemory.cancelActiveJob();
    this.gpuResources.dispose();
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
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);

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
