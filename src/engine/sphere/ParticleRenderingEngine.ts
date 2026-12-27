import * as THREE from 'three';

/**
 * Custom GLSL shaders for VISION's one-million-particle living atomic body.
 *
 * Separated composable deformation pipeline:
 * 1. Base geometry (`position` for atomic sphere / `aMorphPos` for any generated shape)
 * 2. Emotional deformation (Navarasa waves, turbulence, orbital circulation, attraction)
 * 3. Audio-reactive deformation (strictly driven by live TTS/mic FFT bands)
 * 4. Shape-aware part animation pivoted around the shape's real `uHeadPivot`
 *    (head/eyes/mouth/ears/wings/petals/upper-body/arms — never applying human mouth
 *    motion to non-facial shapes!)
 * 5. Local 3D mouse interaction (depth-aware attraction, repulsion, trailing velocity
 *    deformation, smooth recovery) + propagating click energy shockwave ring
 * 6. Camera transform (real bounding-volume auto-framing, orbit, pan, zoom, momentum)
 */

export const SPHERE_VERTEX_SHADER = /* glsl */ `
attribute vec3 aColor;       // normalized Uint8 per-particle colour from OKLCH alchemy
attribute vec4 aMeta;        // [seed, layer/3, size/2.5, cluster]
attribute vec3 aMorphPos;    // target morph position (same layout when atomic)
attribute vec3 aMorphColor;  // target anatomical colour (normalized Uint8)
attribute vec2 aMorphMeta;   // [colorBlend (0=emotion, 1=anatomical), partId/24]

uniform float uTime;
uniform float uPixelRatio;
uniform float uBaseSize;
uniform float uBodyScale;
uniform float uOrbitalSpeed;
uniform float uWaveIntensity;
uniform float uWaveSpeed;
uniform float uRadialScale;
uniform float uTurbulence;
uniform float uAttraction;
uniform float uDispersion;
uniform float uFlowIntensity;
uniform float uEnergyLevel;
uniform float uPulseStrength;
uniform float uMorphAmount;
uniform float uColorBlendBoost;
uniform float uAudioEnergy;
uniform float uAudioBass;
uniform float uAudioMid;
uniform float uAudioHigh;
uniform float uIridescence;
uniform float uWaveColourShift;
uniform float uGestureArm;
uniform float uShapeMotionIntensity;
uniform vec3 uHeadPivot;
uniform float uHasFace;       // 1.0 when active shape has facial parts, 0.0 otherwise
uniform vec4 uShapeBias;      // [headYaw, headPitch, eyeBlink, mouthOpen]
uniform vec4 uShapeMotion;    // [wingFlap, petalOpen, bodyBob, earTwitch]
uniform vec4 uShapeExtra;     // [spiralSpin, flameFlicker, breathPhase, planetSpin]

// Local 3D pointer interaction uniforms (works identically on EVERY shape)
uniform vec3 uPointerWorld;
uniform vec3 uPointerVel;
uniform float uPointerActive;
uniform float uPointerRadius;
uniform float uPointerAttract;
uniform float uPointerRepel;
uniform float uPointerDeform;

// Click propagating spherical energy shockwave
uniform vec3 uPulseOrigin;
uniform float uClickPulseProgress; // 0..1 while expanding
uniform float uClickPulseStrength;

uniform vec3 uStop0;
uniform vec3 uStop1;
uniform vec3 uStop2;
uniform vec3 uStop3;
uniform vec3 uHighlight;
uniform float uMotionMode;

varying vec3 vParticleColor;
varying float vAlpha;
varying float vLayer;
varying float vSeed;
varying float vWaveCrest;
varying float vMorphAmount;
varying float vMorphColorBlend;
varying float vPartId;
varying float vDepth;
varying float vRim;
varying float vEnergyBoost;

vec3 swirlField(vec3 p, float t) {
  float sx = sin(p.y * 2.1 + t * 0.9) * cos(p.z * 1.8 - t * 0.65);
  float sy = sin(p.z * 2.2 - t * 0.78) * cos(p.x * 1.9 + t * 0.7);
  float sz = sin(p.x * 2.0 + t * 0.85) * cos(p.y * 2.15 - t * 0.6);
  return vec3(sx, sy, sz);
}

mat2 rot2(float a) {
  float s = sin(a);
  float c = cos(a);
  return mat2(c, -s, s, c);
}

void main() {
  float seed = aMeta.x;
  float layer = aMeta.y * 3.0;       // 0=core, 1=shell, 2=corona, 3=cosmic dust
  float sizeRaw = aMeta.z * 2.5 + 0.35;
  float cluster = aMeta.w;

  float morphColorBlend = aMorphMeta.x;
  float partId = floor(aMorphMeta.y * 24.0 + 0.5);

  vec3 pos = position;
  float rLen = max(0.001, length(pos));
  vec3 radial = pos / rLen;
  vec3 tangent = normalize(cross(radial, abs(radial.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));

  // --- 1. Orbital rotation per layer (inner core counter-rotates subtly) ---
  float rotDir = layer < 0.5 ? -0.35 : layer < 1.5 ? 0.28 : layer < 2.5 ? 0.42 : 0.14;
  float spinAngle = uTime * uOrbitalSpeed * rotDir * (0.75 + seed * 0.55);
  pos.xz = rot2(spinAngle) * pos.xz;
  pos.xy = rot2(spinAngle * 0.22 * (layer - 1.0)) * pos.xy;

  // --- 2. Living radial breathing & harmonic energy waves ---
  float breath = sin(uTime * 1.35 + seed * 1.8) * 0.032 * (0.6 + uPulseStrength * 2.0);
  float waveA = sin(radial.x * 4.4 + radial.y * 3.2 - uTime * uWaveSpeed * 1.9 + seed * 2.4);
  float waveB = cos(radial.z * 5.0 - radial.x * 2.7 + uTime * uWaveSpeed * 1.4);
  float waveCrest = clamp(0.5 + 0.5 * (waveA * 0.6 + waveB * 0.4), 0.0, 1.0);
  float waveDisp = (waveA * 0.6 + waveB * 0.4) * 0.072 * uWaveIntensity * (layer > 0.4 ? 1.0 : 0.45);
  float attrDisp = -uAttraction * 0.18 * (layer > 0.4 ? 1.0 : 0.35);

  // --- 3. Flow & turbulence ---
  vec3 swirl = swirlField(pos * 0.85, uTime * (0.65 + uWaveSpeed * 0.35));
  float turbAmp = (0.018 + uTurbulence * 0.145) * (layer < 0.5 ? 0.45 : layer < 1.5 ? 0.72 : 1.35);
  vec3 flow = tangent * sin(uTime * 0.9 + cluster * 6.283 + seed * 4.0) * 0.042 * uFlowIntensity;

  // --- 4. Controlled disintegration & reconstruction ---
  float disBurst = uDispersion * uDispersion * (0.85 + seed * 2.2) * (layer > 0.4 ? 1.15 : 0.55);
  vec3 disDir = normalize(radial + swirl * 0.85);

  // Audio-reactive ripple on actual atomic sphere vertices
  float audioRipple = (sin(radial.y * 9.0 - uTime * 7.5) * uAudioMid + uAudioBass * 0.68) * 0.095 * (layer > 0.3 ? 1.0 : 0.5);

  // Assemble live atomic sphere position
  float effectiveScale = mix(1.0, uRadialScale, layer < 2.6 ? 1.0 : 0.55);
  pos = pos * effectiveScale + radial * (breath + waveDisp + attrDisp + audioRipple) + swirl * turbAmp + flow + disDir * disBurst;

  // --- 5. Shape-aware morphological animation around the REAL active head pivot ---
  vec3 mPos = aMorphPos;
  if (uMorphAmount > 0.001) {
    float motionScale = clamp(uShapeMotionIntensity, 0.0, 2.0);
    float headYaw = uShapeBias.x * motionScale;
    float headPitch = uShapeBias.y * motionScale;
    float eyeBlink = uShapeBias.z;
    float mouthOpen = uShapeBias.w * uHasFace;
    float wingFlap = uShapeMotion.x * motionScale;
    float petalOpen = uShapeMotion.y * motionScale;
    float bodyBob = uShapeMotion.z * motionScale;
    float earTwitch = uShapeMotion.w * motionScale;

    // Gentle living breathing & vertical sway across morphed body
    mPos.y += bodyBob;
    float torsoBreath = (uShapeExtra.z * 0.015 + uAudioBass * 0.028) * motionScale;
    mPos *= 1.0 + torsoBreath;

    // Upper body subtle lean/emphasis during speech (partId 21)
    if (partId == 21.0) {
      mPos.z += (uAudioMid * 0.024 + torsoBreath * 0.4);
      mPos.xz = rot2(headYaw * 0.25) * mPos.xz;
    }

    // Humanoid expressive arm gestures while speaking (partId 22 left, 23 right)
    if (partId == 22.0 || partId == 23.0) {
      float side = partId == 22.0 ? -1.0 : 1.0;
      vec3 shoulderPivot = vec3(side * 0.46, 0.78, 0.02);
      vec3 localA = mPos - shoulderPivot;
      localA.yz = rot2(-uGestureArm * motionScale * (side > 0.0 ? 1.0 : 0.72)) * localA.yz;
      localA.xy = rot2(uGestureArm * 0.28 * side * motionScale) * localA.xy;
      mPos = shoulderPivot + localA;
    }

    // Head/ear/eye/mouth semantic part animation anchored to shape's true uHeadPivot!
    if (partId >= 1.0 && partId <= 9.0) {
      vec3 localH = mPos - uHeadPivot;
      localH.xz = rot2(headYaw) * localH.xz;
      localH.yz = rot2(headPitch) * localH.yz;
      if ((partId == 4.0 || partId == 5.0) && uHasFace > 0.5) {
        localH.y *= mix(1.0, 0.14, eyeBlink);
      }
      if (partId == 9.0 && uHasFace > 0.5) {
        localH.y -= mouthOpen * 0.048;
        localH.z += mouthOpen * 0.025;
      }
      if (partId == 2.0 || partId == 3.0) {
        float side = partId == 2.0 ? -1.0 : 1.0;
        localH.xy = rot2(earTwitch * side * 0.18) * localH.xy;
      }
      mPos = uHeadPivot + localH;
    }

    // Wing flap (partId 12 left, 13 right)
    if (partId == 12.0 || partId == 13.0) {
      float side = partId == 12.0 ? -1.0 : 1.0;
      float dist = abs(mPos.x);
      mPos.z += sin(wingFlap) * dist * 0.42 * side;
      mPos.y += abs(sin(wingFlap)) * dist * 0.12;
    }

    // Petal / tree canopy gentle sway (partId 14)
    if (partId == 14.0) {
      mPos.xz *= 1.0 + petalOpen * 0.09;
      mPos.x += sin(uTime * 1.1 + mPos.y * 1.4) * 0.022 * motionScale;
      mPos.y += sin(petalOpen * 3.1415) * 0.04;
    }

    // Keep morphed silhouette crisp while shimmering organically like living atoms
    mPos += swirl * (0.006 + uTurbulence * 0.02 + uAudioHigh * 0.018);

    // Apply disintegration burst to morphed forms too when requested
    if (uDispersion > 0.01) {
      vec3 mDir = normalize(mPos + swirl * 0.65 + vec3(0.0001));
      mPos += mDir * disBurst * 0.72;
    }

    float smoothMorph = smoothstep(0.0, 1.0, clamp(uMorphAmount, 0.0, 1.0));
    pos = mix(pos, mPos, smoothMorph);
  }

  // Apply uniform body scale in local object space
  pos *= uBodyScale;

  // --- 6. Local 3D mouse interaction (works identically on EVERY shape without ruining silhouette) ---
  float energyBoost = 0.0;
  if (uPointerActive > 0.005) {
    vec3 toP = pos - uPointerWorld;
    float pDist = length(toP);
    float rad = max(0.25, uPointerRadius);
    float falloff = exp(-(pDist * pDist) / (rad * rad * 0.48));
    if (falloff > 0.002) {
      vec3 pDir = toP / max(0.001, pDist);
      // Controlled balance of attraction (pull gently toward cursor) and repulsion (ripple outward)
      float netRadial = (uPointerRepel * 0.24 - uPointerAttract * 0.16) * falloff * uPointerActive;
      // Trail deformation follows live pointer velocity vector
      vec3 trailOffset = uPointerVel * 0.16 * uPointerDeform * falloff * uPointerActive;
      // Subtle swirl around cursor preserves anatomical silhouette while feeling tactile & fluid
      vec3 curl = cross(pDir, vec3(0.0, 0.0, 1.0)) * 0.06 * uPointerDeform * falloff * uPointerActive;
      pos += pDir * netRadial + trailOffset + curl;
      energyBoost += falloff * uPointerActive * 0.65;
    }
  }

  // --- 7. Propagating 3D click energy shockwave ring ---
  if (uClickPulseStrength > 0.005 && uClickPulseProgress > 0.0 && uClickPulseProgress < 1.0) {
    vec3 fromOrigin = pos - uPulseOrigin;
    float dOrigin = length(fromOrigin);
    float waveRadius = uClickPulseProgress * 4.4;
    float band = exp(-pow((dOrigin - waveRadius) * 2.8, 2.0));
    float fade = 1.0 - uClickPulseProgress;
    float shock = band * fade * uClickPulseStrength;
    vec3 sDir = fromOrigin / max(0.001, dOrigin);
    pos += sDir * shock * 0.26;
    energyBoost += shock * 0.95;
  }

  // --- 8. Colour Alchemy distribution on GPU ---
  float waveBand = sin(radial.x * 2.2 - radial.y * 1.9 + uTime * uWaveSpeed * 0.95 + cluster * 3.2);
  vec3 waveAccent = waveBand > 0.0 ? mix(uStop1, uStop2, waveBand) : mix(uStop1, uStop3, -waveBand);
  vec3 liveAtomicCol = mix(aColor, waveAccent, clamp(uWaveColourShift * 0.34 * waveCrest, 0.0, 0.42));

  float sparkle = pow(waveCrest, 4.0) * (0.14 + uAudioHigh * 0.25 + uEnergyLevel * 0.06) + energyBoost * 0.22;
  liveAtomicCol = mix(liveAtomicCol, uHighlight, clamp(sparkle, 0.0, 0.38));

  if (uIridescence > 0.05 && layer >= 1.0) {
    float iri = 0.5 + 0.5 * sin(radial.x * 3.5 + radial.z * 3.2 + uTime * 0.8 + seed * 6.283);
    vec3 iriCol = mix(uStop2, uStop0, iri);
    liveAtomicCol = mix(liveAtomicCol, iriCol, uIridescence * 0.16 * (layer / 3.0));
  }

  vec3 finalCol = liveAtomicCol;
  if (uMorphAmount > 0.001) {
    float anatLuma = dot(aMorphColor, vec3(0.299, 0.587, 0.114));
    float emotionTintAmt = anatLuma > 0.42 ? 0.28 : 0.12;
    vec3 tintedAnat = mix(aMorphColor, aMorphColor * (0.72 + liveAtomicCol * 0.72), emotionTintAmt);
    float anatMix = smoothstep(0.0, 1.0, uMorphAmount) * clamp(morphColorBlend * uColorBlendBoost, 0.0, 1.0);
    finalCol = mix(liveAtomicCol, tintedAnat, anatMix);
  }

  // Highlight particles Energized by cursor trail or click pulse wave
  if (energyBoost > 0.01) {
    finalCol = mix(finalCol, uHighlight, clamp(energyBoost * 0.42, 0.0, 0.5));
  }

  vParticleColor = finalCol;
  vLayer = layer;
  vSeed = seed;
  vWaveCrest = waveCrest;
  vMorphAmount = uMorphAmount;
  vMorphColorBlend = morphColorBlend;
  vPartId = partId;
  vEnergyBoost = energyBoost;

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  float dist = max(0.5, -mvPosition.z);
  vDepth = dist;

  vec3 viewNormal = normalize(normalMatrix * radial);
  vec3 viewDir = normalize(-mvPosition.xyz);
  vRim = pow(1.0 - abs(dot(viewNormal, viewDir)), 1.7);

  float layerSizeMult = layer < 0.5 ? 1.18 : layer < 1.5 ? 0.96 : layer < 2.5 ? 0.84 : 0.72;
  float audioSizeBoost = 1.0 + uAudioEnergy * 0.22 + waveCrest * 0.16 + energyBoost * 0.35;
  float pointPx = uBaseSize * sizeRaw * layerSizeMult * audioSizeBoost * (4.6 / dist) * uPixelRatio;
  gl_PointSize = clamp(pointPx, 1.0, 28.0 * uPixelRatio);

  float baseAlpha = layer < 0.5 ? 0.68 : layer < 1.5 ? 0.76 : layer < 2.5 ? 0.46 : 0.28;
  float morphAlpha = mix(baseAlpha, morphColorBlend > 0.5 ? 0.93 : 0.82, uMorphAmount);
  vAlpha = morphAlpha * (0.72 + 0.28 * waveCrest + energyBoost * 0.15) * clamp(1.0 - uDispersion * 0.25, 0.45, 1.0);
}
`;

export const SPHERE_FRAGMENT_SHADER = /* glsl */ `
uniform float uBrightness;
uniform float uGlow;
uniform float uDensityAlphaScale;
uniform vec3 uStop0;

varying vec3 vParticleColor;
varying float vAlpha;
varying float vLayer;
varying float vSeed;
varying float vWaveCrest;
varying float vMorphAmount;
varying float vMorphColorBlend;
varying float vPartId;
varying float vDepth;
varying float vRim;
varying float vEnergyBoost;

void main() {
  vec2 cxy = 2.0 * gl_PointCoord - 1.0;
  float r2 = dot(cxy, cxy);
  if (r2 > 1.0) discard;

  float core = exp(-r2 * 5.2);
  float halo = exp(-r2 * 2.1) * 0.36;
  float falloff = core + halo;

  vec3 col = vParticleColor * (0.88 + uBrightness * 0.26 + vEnergyBoost * 0.24);
  col += uStop0 * vRim * (vMorphAmount > 0.2 ? 0.24 : 0.15) * uGlow * 0.58;

  col = col / (1.0 + max(vec3(0.0), col - 0.62) * 0.65);
  col = mix(col, col * 1.18 + vec3(0.06), core * 0.32 * (0.6 + vWaveCrest * 0.4 + vEnergyBoost * 0.3));

  float alpha = falloff * vAlpha * uDensityAlphaScale;
  if (alpha < 0.01) discard;

  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
}
`;

export const ORBIT_RING_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const ORBIT_RING_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uOpacity;
uniform float uSpeed;
uniform float uPhase;

varying vec2 vUv;

void main() {
  float angle = vUv.x * 6.2831853;
  float travel = 0.5 + 0.5 * sin(angle * 2.0 - uTime * uSpeed + uPhase);
  float pulse = pow(0.5 + 0.5 * sin(angle - uTime * (uSpeed * 0.65) + uPhase * 1.7), 3.0);
  vec3 col = mix(uColorA, uColorB, travel);
  float alpha = uOpacity * (0.14 + 0.34 * travel + 0.42 * pulse);
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.85));
}
`;

export function createSphereShaderMaterial(pixelRatio: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: SPHERE_VERTEX_SHADER,
    fragmentShader: SPHERE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(2, pixelRatio) },
      uBaseSize: { value: 1.5 },
      uBodyScale: { value: 1.0 },
      uOrbitalSpeed: { value: 1.0 },
      uWaveIntensity: { value: 1.0 },
      uWaveSpeed: { value: 1.0 },
      uRadialScale: { value: 1.0 },
      uTurbulence: { value: 0.12 },
      uAttraction: { value: 0.15 },
      uDispersion: { value: 0.0 },
      uFlowIntensity: { value: 0.6 },
      uEnergyLevel: { value: 1.0 },
      uPulseStrength: { value: 0.18 },
      uMorphAmount: { value: 0.0 },
      uColorBlendBoost: { value: 1.0 },
      uAudioEnergy: { value: 0.0 },
      uAudioBass: { value: 0.0 },
      uAudioMid: { value: 0.0 },
      uAudioHigh: { value: 0.0 },
      uIridescence: { value: 0.2 },
      uWaveColourShift: { value: 0.4 },
      uGestureArm: { value: 0.0 },
      uShapeMotionIntensity: { value: 1.0 },
      uHeadPivot: { value: new THREE.Vector3(0, 0.52, 0.28) },
      uHasFace: { value: 0.0 },
      uShapeBias: { value: new THREE.Vector4(0, 0, 0, 0) },
      uShapeMotion: { value: new THREE.Vector4(0, 0, 0, 0) },
      uShapeExtra: { value: new THREE.Vector4(0, 0, 0, 0) },
      uPointerWorld: { value: new THREE.Vector3(0, 0, 0) },
      uPointerVel: { value: new THREE.Vector3(0, 0, 0) },
      uPointerActive: { value: 0.0 },
      uPointerRadius: { value: 0.95 },
      uPointerAttract: { value: 0.45 },
      uPointerRepel: { value: 0.65 },
      uPointerDeform: { value: 0.7 },
      uPulseOrigin: { value: new THREE.Vector3(0, 0, 0) },
      uClickPulseProgress: { value: 0.0 },
      uClickPulseStrength: { value: 0.0 },
      uStop0: { value: new THREE.Color('#3b82f6') },
      uStop1: { value: new THREE.Color('#7c3aed') },
      uStop2: { value: new THREE.Color('#22d3ee') },
      uStop3: { value: new THREE.Color('#e0f2fe') },
      uHighlight: { value: new THREE.Color('#f8fafc') },
      uMotionMode: { value: 0 },
      uBrightness: { value: 1.08 },
      uGlow: { value: 1.05 },
      uDensityAlphaScale: { value: 1.0 },
    },
  });
}

export function createOrbitRingMaterial(
  colorA: string,
  colorB: string,
  speed: number,
  phase: number,
  opacity: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: ORBIT_RING_VERTEX_SHADER,
    fragmentShader: ORBIT_RING_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
      uOpacity: { value: opacity },
      uSpeed: { value: speed },
      uPhase: { value: phase },
    },
  });
}
