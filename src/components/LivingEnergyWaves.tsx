import { useEffect, useRef } from 'react';
import type {
  AudioAnimationSettings,
  AudioMetricsFrame,
  DisintegrationMode,
  OperationalState,
  VoiceSessionState,
} from '../types/vision';

interface LivingEnergyWavesProps {
  operationalState: OperationalState;
  voiceSessionState?: VoiceSessionState;
  disintegrationMode: DisintegrationMode;
  audioEnergy: number;
  audioBass: number;
  audioMid: number;
  sampleAudio?: () => Readonly<AudioMetricsFrame>;
  audioAnimation?: AudioAnimationSettings;
  colorMain?: string;
  colorOrbital?: string;
  colorWave?: string;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  hueMix: number;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(59, 130, 246, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function LivingEnergyWaves({
  operationalState,
  voiceSessionState = 'idle',
  disintegrationMode,
  audioEnergy,
  audioBass,
  audioMid,
  sampleAudio,
  audioAnimation,
  colorMain = '#2563eb',
  colorOrbital = '#60a5fa',
  colorWave = '#3b82f6',
}: LivingEnergyWavesProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sampleAudioRef = useRef(sampleAudio);
  sampleAudioRef.current = sampleAudio;
  const stateRef = useRef({
    operationalState,
    voiceSessionState,
    disintegrationMode,
    audioEnergy,
    audioBass,
    audioMid,
    audioAnimation,
    colorMain,
    colorOrbital,
    colorWave,
  });

  useEffect(() => {
    stateRef.current = {
      operationalState,
      voiceSessionState,
      disintegrationMode,
      audioEnergy,
      audioBass,
      audioMid,
      audioAnimation,
      colorMain,
      colorOrbital,
      colorWave,
    };
  }, [
    operationalState,
    voiceSessionState,
    disintegrationMode,
    audioEnergy,
    audioBass,
    audioMid,
    audioAnimation,
    colorMain,
    colorOrbital,
    colorWave,
  ]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 800;
    let height = 220;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(10, Math.round(rect.width));
      height = Math.max(10, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Subtle pointer ripple (window listener keeps container pointer-events-none)
    let pointerX = 0.5;
    let pointerActive = 0;
    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top - 120) {
        pointerX = (e.clientX - rect.left) / Math.max(1, rect.width);
        pointerActive = 1.0;
      }
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sparks: Spark[] = [];

    // Pre-seed gentle luminous embers along the bottom wave band
    for (let i = 0; i < 24; i++) {
      sparks.push({
        x: Math.random(),
        y: 0.48 + Math.random() * 0.45,
        vx: (Math.random() - 0.5) * 0.012,
        vy: -(0.014 + Math.random() * 0.025),
        radius: 0.9 + Math.random() * 1.4,
        life: Math.random() * 4,
        maxLife: 3 + Math.random() * 3.5,
        hueMix: Math.random(),
      });
    }

    let smoothEnergy = 0;
    let smoothAmp = 1.0;
    let smoothSpeed = 1.0;
    let smoothOpacity = 1.0;
    let elapsed = 0;
    let last = performance.now();
    let timerId = 0;
    let rafId = 0;
    let disposed = false;

    const layers = [
      { baseY: 0.68, amp: 24, freq: 1.5, speed: 0.55, phase: 0.0, fillAlpha: 0.16, strokeAlpha: 0.66, strokeWidth: 1.7, mix: 'orbital' as const },
      { baseY: 0.74, amp: 29, freq: 1.9, speed: -0.46, phase: 1.7, fillAlpha: 0.13, strokeAlpha: 0.5, strokeWidth: 1.35, mix: 'wave' as const },
      { baseY: 0.62, amp: 20, freq: 2.3, speed: 0.72, phase: 3.1, fillAlpha: 0.08, strokeAlpha: 0.42, strokeWidth: 1.1, mix: 'orbital' as const },
      { baseY: 0.8, amp: 18, freq: 1.25, speed: 0.36, phase: 4.4, fillAlpha: 0.15, strokeAlpha: 0.35, strokeWidth: 1.0, mix: 'main' as const },
      { baseY: 0.71, amp: 14, freq: 2.8, speed: -0.62, phase: 2.2, fillAlpha: 0.0, strokeAlpha: 0.55, strokeWidth: 0.95, mix: 'bright' as const },
      { baseY: 0.77, amp: 12, freq: 3.2, speed: 0.84, phase: 5.0, fillAlpha: 0.0, strokeAlpha: 0.32, strokeWidth: 0.8, mix: 'wave' as const },
    ];

    const sampleWaveY = (
      u: number,
      layer: (typeof layers)[number],
      t: number,
      ampMult: number,
      ripplePower: number,
    ) => {
      const env = Math.sin(u * Math.PI); // gently taper energy toward left/right edges
      const centerBoost = 0.42 + 0.58 * env;
      const w1 = Math.sin(u * Math.PI * 2 * layer.freq + t * layer.speed + layer.phase);
      const w2 = Math.cos(u * Math.PI * 2 * (layer.freq * 0.65) - t * layer.speed * 0.7 + layer.phase * 1.4);
      const w3 = Math.sin(u * Math.PI * 4.1 + t * (layer.speed * 1.35));

      const distToPtr = Math.abs(u - pointerX);
      const ptrWave =
        ripplePower > 0.01
          ? Math.exp(-distToPtr * distToPtr * 42) * Math.sin(t * 4.2 + distToPtr * 24) * 14 * ripplePower
          : 0;

      return (
        height * layer.baseY +
        (w1 * 0.58 + w2 * 0.3 + w3 * 0.12) * layer.amp * ampMult * centerBoost +
        ptrWave
      );
    };

    const draw = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.06, Math.max(0.001, (now - last) / 1000));
      last = now;

      const s = stateRef.current;
      const isSpread = s.disintegrationMode !== 'none';
      const animCfg = s.audioAnimation;
      const live = sampleAudioRef.current?.();
      let liveEnergy = s.audioEnergy;
      let liveBass = s.audioBass;
      let liveMid = s.audioMid;

      if (live) {
        const allow =
          (animCfg?.enabled ?? true) &&
          ((live.source === 'mic' && (animCfg?.micReactive ?? true)) ||
            (live.source === 'output' && (animCfg?.speakerReactive ?? true)));
        if (allow) {
          const sens = animCfg?.sensitivity ?? 1.0;
          const waveGain = animCfg?.waveIntensity ?? 1.0;
          const bandGain = animCfg?.frequencyBandIntensity ?? 1.0;
          liveEnergy = Math.min(1, live.intensity * sens * waveGain);
          liveBass = Math.min(1, live.low * sens * waveGain * bandGain);
          liveMid = Math.min(1, live.mid * sens * waveGain * bandGain);
        } else {
          liveEnergy = 0;
          liveBass = 0;
          liveMid = 0;
        }
      }

      const idleMult = animCfg?.idleIntensity ?? 1.0;
      const vs = s.voiceSessionState;
      const targetSpeed =
        s.operationalState === 'sleep'
          ? 0.28
          : s.operationalState === 'thinking' || vs === 'processing'
            ? 1.85
            : s.operationalState === 'speaking' || vs === 'speaking'
              ? 1.48 + liveEnergy * 1.2 + liveMid * 0.65
              : s.operationalState === 'listening' || vs === 'listening'
                ? 1.22 + liveMid * 0.55
                : vs === 'wake_detected'
                  ? 1.95
                  : vs === 'interrupted'
                    ? 2.2
                    : isSpread
                      ? 1.42
                      : idleMult;

      const targetAmp =
        s.operationalState === 'sleep'
          ? 0.45
          : s.operationalState === 'speaking' || vs === 'speaking'
            ? 1.15 + liveEnergy * 1.3 + liveBass * 0.72
            : s.operationalState === 'thinking' || vs === 'processing'
              ? 1.22
              : s.operationalState === 'listening' || vs === 'listening'
                ? 1.08 + liveEnergy * 0.8 + liveBass * 0.4
                : vs === 'wake_detected'
                  ? 1.45
                  : isSpread
                    ? 1.35
                    : 0.88 + 0.12 * idleMult;

      const targetOpacity = s.operationalState === 'sleep' ? 0.35 : isSpread ? 1.15 : 1.0;

      const k = 1 - Math.exp(-dt * 4.0);
      smoothSpeed += (targetSpeed - smoothSpeed) * k;
      smoothAmp += (targetAmp - smoothAmp) * k;
      smoothOpacity += (targetOpacity - smoothOpacity) * k;
      smoothEnergy += (liveEnergy - smoothEnergy) * (1 - Math.exp(-dt * 12));
      pointerActive = Math.max(0, pointerActive - dt * 0.7);

      if (!reduced) {
        elapsed += dt * smoothSpeed;
      }

      ctx.clearRect(0, 0, width, height);

      // Soft ambient sapphire floor glow rising from bottom edge (contained inside canvas so top edge never clips)
      const floorGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 1.1,
        width * 0.04,
        width * 0.5,
        height * 0.96,
        height * 0.92,
      );
      floorGrad.addColorStop(0, hexToRgba(s.colorMain, 0.24 * smoothOpacity));
      floorGrad.addColorStop(0.5, hexToRgba(s.colorWave, 0.1 * smoothOpacity));
      floorGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, 0, width, height);

      const steps = 68;
      for (const layer of layers) {
        const strokeCol =
          layer.mix === 'bright'
            ? '#bfdbfe'
            : layer.mix === 'orbital'
              ? s.colorOrbital
              : layer.mix === 'main'
                ? s.colorMain
                : s.colorWave;

        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const x = u * width;
          const y = sampleWaveY(u, layer, elapsed, smoothAmp, pointerActive);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }

        if (layer.fillAlpha > 0) {
          ctx.save();
          ctx.lineTo(width, height);
          ctx.lineTo(0, height);
          ctx.closePath();

          const fillGrad = ctx.createLinearGradient(0, height * 0.42, 0, height);
          fillGrad.addColorStop(0, hexToRgba(strokeCol, layer.fillAlpha * smoothOpacity));
          fillGrad.addColorStop(0.6, hexToRgba(s.colorMain, layer.fillAlpha * 0.45 * smoothOpacity));
          fillGrad.addColorStop(1, 'rgba(2, 4, 9, 0)');
          ctx.fillStyle = fillGrad;
          ctx.fill();
          ctx.restore();
        }

        // Re-stroke top glowing silk ribbon line faded at both ends
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const x = u * width;
          const y = sampleWaveY(u, layer, elapsed, smoothAmp, pointerActive);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }

        const crestShift = (Math.sin(elapsed * 0.6 + layer.phase) * 0.14 + 0.5);
        const strokeGrad = ctx.createLinearGradient(0, 0, width, 0);
        strokeGrad.addColorStop(0, hexToRgba(strokeCol, 0));
        strokeGrad.addColorStop(Math.max(0.08, crestShift - 0.34), hexToRgba(strokeCol, layer.strokeAlpha * 0.58 * smoothOpacity));
        strokeGrad.addColorStop(crestShift, hexToRgba(layer.mix === 'bright' ? '#e0f2fe' : '#93c5fd', Math.min(0.95, (layer.strokeAlpha + 0.24 + smoothEnergy * 0.25) * smoothOpacity)));
        strokeGrad.addColorStop(Math.min(0.92, crestShift + 0.34), hexToRgba(strokeCol, layer.strokeAlpha * 0.52 * smoothOpacity));
        strokeGrad.addColorStop(1, hexToRgba(strokeCol, 0));

        ctx.strokeStyle = strokeGrad;
        ctx.lineWidth = layer.strokeWidth + smoothEnergy * 0.85;
        ctx.stroke();
      }

      // Luminous drifting micro-sparks rising gently off the flowing silk crests
      const sparkBoost = isSpread ? 1.5 : 1.0;
      for (const sp of sparks) {
        if (!reduced) {
          sp.life += dt;
          sp.x += sp.vx * dt * smoothSpeed;
          sp.y += sp.vy * dt * (0.7 + smoothSpeed * 0.45);
          if (sp.life >= sp.maxLife || sp.y < 0.06 || sp.x < -0.04 || sp.x > 1.04) {
            sp.x = 0.08 + Math.random() * 0.84;
            sp.y = 0.62 + Math.random() * 0.32;
            sp.vx = (Math.random() - 0.5) * 0.018;
            sp.vy = -(0.02 + Math.random() * 0.04 * sparkBoost);
            sp.life = 0;
            sp.maxLife = 2.6 + Math.random() * 3.4;
          }
        }
        const fade = Math.sin((sp.life / sp.maxLife) * Math.PI);
        const alpha = Math.max(0, fade * (0.42 + smoothEnergy * 0.3) * Math.min(1, smoothOpacity));
        const px = sp.x * width;
        const py = sp.y * height;

        ctx.fillStyle = hexToRgba(sp.hueMix > 0.45 ? '#bae6fd' : s.colorOrbital, alpha);
        ctx.beginPath();
        ctx.arc(px, py, sp.radius * (0.85 + smoothEnergy * 0.45), 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduced) {
        timerId = window.setTimeout(() => {
          rafId = requestAnimationFrame(draw);
        }, 32);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      ro.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-[220px] w-full select-none opacity-35 [mask-image:linear-gradient(to_bottom,transparent_0%,black_40%,black_100%)]"
    />
  );
}
