import { useEffect, useRef } from 'react';
import type { OperationalState } from '../types/vision';

interface MiniSphereProps {
  size?: number;
  accentColor?: string;
  secondaryColor?: string;
  operationalState: OperationalState;
}

interface Dot {
  lat: number;
  lon: number;
  rScale: number;
  size: number;
  phase: number;
}

interface OrbitRing {
  rx: number;
  ry: number;
  tilt: number;
  speed: number;
  phase: number;
  nodeOffset: number;
}

export function MiniSphere({
  size = 76,
  accentColor = '#3b82f6',
  secondaryColor = '#60a5fa',
  operationalState,
}: MiniSphereProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ accentColor, secondaryColor, operationalState });

  useEffect(() => {
    stateRef.current = { accentColor, secondaryColor, operationalState };
  }, [accentColor, secondaryColor, operationalState]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    // Deterministic fibonacci shell dots
    const dotCount = 130;
    const golden = Math.PI * (3 - Math.sqrt(5));
    const dots: Dot[] = [];
    for (let i = 0; i < dotCount; i++) {
      const y = 1 - ((i + 0.5) / dotCount) * 2;
      const lat = Math.asin(Math.max(-1, Math.min(1, y)));
      const lon = golden * i;
      const h = ((Math.sin(i * 19.31 + 7.13) * 43758.5453) % 1 + 1) % 1;
      dots.push({
        lat,
        lon,
        rScale: h > 0.22 ? 0.96 + (h - 0.5) * 0.14 : 0.45 + h * 1.4,
        size: 0.75 + h * 0.95,
        phase: h * Math.PI * 2,
      });
    }

    const rings: OrbitRing[] = [
      { rx: 0.94, ry: 0.34, tilt: -0.45, speed: 0.8, phase: 0.4, nodeOffset: 2.3 },
      { rx: 0.98, ry: 0.31, tilt: 0.52, speed: -0.65, phase: 1.8, nodeOffset: 4.1 },
      { rx: 0.86, ry: 0.28, tilt: 1.12, speed: 0.55, phase: 3.1, nodeOffset: 0.9 },
    ];

    let rafId = 0;
    let last = performance.now();
    let elapsed = 0;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const { accentColor: accent, secondaryColor: secondary, operationalState: op } = stateRef.current;
      const speedMult =
        op === 'sleep' ? 0.2 : op === 'thinking' ? 2.1 : op === 'speaking' ? 1.6 : op === 'listening' ? 1.35 : 1.0;

      if (!reduced) {
        elapsed += dt * speedMult;
      }

      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const sphereR = size * 0.31;

      // Subtle dark sapphire rim halo
      const bgGrad = ctx.createRadialGradient(cx, cy, sphereR * 0.15, cx, cy, sphereR * 1.42);
      bgGrad.addColorStop(0, `${accent}18`);
      bgGrad.addColorStop(0.68, `${accent}24`);
      bgGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bgGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, sphereR * 1.42, 0, Math.PI * 2);
      ctx.fill();

      // Delicate orbital rings + luminous electron nodes
      const orbitBaseR = size * 0.46;
      for (const ring of rings) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ring.tilt + elapsed * 0.08 * Math.sign(ring.speed));

        ctx.strokeStyle = `${secondary}66`;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.ellipse(0, 0, orbitBaseR * ring.rx, orbitBaseR * ring.ry, 0, 0, Math.PI * 2);
        ctx.stroke();

        const angle = elapsed * ring.speed + ring.phase;
        const nx = Math.cos(angle) * orbitBaseR * ring.rx;
        const ny = Math.sin(angle) * orbitBaseR * ring.ry;

        const nodeGrad = ctx.createRadialGradient(nx, ny, 0, nx, ny, 3.6);
        nodeGrad.addColorStop(0, '#e0f2fe');
        nodeGrad.addColorStop(0.45, secondary);
        nodeGrad.addColorStop(1, 'rgba(59,130,246,0)');
        ctx.fillStyle = nodeGrad;
        ctx.beginPath();
        ctx.arc(nx, ny, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Rotated shell pinpoint particles
      const rotY = elapsed * 0.42;
      const rotX = 0.25;
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      const alphaMult = op === 'sleep' ? 0.35 : 1.0;

      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        const cl = Math.cos(d.lat);
        const x0 = cl * Math.cos(d.lon) * d.rScale;
        const y0 = Math.sin(d.lat) * d.rScale;
        const z0 = cl * Math.sin(d.lon) * d.rScale;

        const x1 = x0 * cosY - z0 * sinY;
        const z1 = x0 * sinY + z0 * cosY;
        const y2 = y0 * cosX - z1 * sinX;
        const z2 = y0 * sinX + z1 * cosX;

        const depth = (z2 + 1.2) / 2.4;
        const px = cx + x1 * sphereR;
        const py = cy + y2 * sphereR;
        const twinkle = 0.65 + 0.35 * Math.sin(elapsed * 2.2 + d.phase);
        const alpha = Math.max(0.14, Math.min(0.95, depth * 0.9 * twinkle * alphaMult));

        ctx.fillStyle = z2 > 0.45 && d.size > 1.2 ? '#dbeafe' : z2 > 0 ? secondary : accent;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(px, py, d.size * (0.65 + depth * 0.55), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (!reduced && op !== 'sleep') {
        rafId = window.setTimeout(() => {
          rafId = requestAnimationFrame(render);
        }, 42) as unknown as number;
      }
    };

    if (operationalState !== 'sleep' || reduced) {
      rafId = requestAnimationFrame(render);
    } else {
      // Draw a single static dormant frame and pause loop
      render(performance.now());
    }
    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(rafId);
    };
  }, [size, operationalState]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      aria-hidden="true"
      className="shrink-0"
    />
  );
}
