import { useEffect, useRef } from 'react';
import {
  AtomicParticleEngine,
  type AtomicEngineState,
} from '../engine/AtomicParticleEngine';
import type { EngineTelemetry, ParticleQualityPreset } from '../types/vision';

interface AtomicSphereCanvasProps {
  engineState: AtomicEngineState;
  qualityPreset: ParticleQualityPreset;
  onTelemetry?: (t: EngineTelemetry) => void;
  resetSignal?: number;
}

export function AtomicSphereCanvas({
  engineState,
  qualityPreset,
  onTelemetry,
  resetSignal,
}: AtomicSphereCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<AtomicEngineState>(engineState);
  const engineRef = useRef<AtomicParticleEngine | null>(null);
  const onTelemetryRef = useRef(onTelemetry);

  stateRef.current = engineState;
  onTelemetryRef.current = onTelemetry;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new AtomicParticleEngine(container, stateRef, (t) => {
      onTelemetryRef.current?.(t);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.updateQualityPreset(qualityPreset);
  }, [qualityPreset]);

  useEffect(() => {
    if (resetSignal && resetSignal > 0) {
      engineRef.current?.resetCamera();
    }
  }, [resetSignal]);

  return (
    <div
      ref={mountRef}
      data-testid="atomic-sphere-canvas"
      className="relative h-full w-full cursor-grab active:cursor-grabbing select-none"
      aria-label="Interactive 3D atomic particle sphere. Drag to orbit, scroll or pinch to zoom."
    />
  );
}
