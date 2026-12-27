import { useEffect, useRef } from 'react';
import {
  AtomicParticleEngine,
  type AtomicEngineState,
} from '../engine/AtomicParticleEngine';
import type { VISIONIdentityController } from '../engine/VISIONIdentityController';
import type { AudioMetricsFrame, EngineTelemetry, ParticleQualityPreset } from '../types/vision';

interface AtomicSphereCanvasProps {
  engineState: AtomicEngineState;
  qualityPreset: ParticleQualityPreset;
  onTelemetry?: (t: EngineTelemetry) => void;
  resetSignal?: number;
  sampleAudio?: () => Readonly<AudioMetricsFrame>;
  identityController?: VISIONIdentityController;
  onEngineReady?: (engine: AtomicParticleEngine | null) => void;
}

export function AtomicSphereCanvas({
  engineState,
  qualityPreset,
  onTelemetry,
  resetSignal,
  sampleAudio,
  identityController,
  onEngineReady,
}: AtomicSphereCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<AtomicEngineState>(engineState);
  const engineRef = useRef<AtomicParticleEngine | null>(null);
  const onTelemetryRef = useRef(onTelemetry);
  const sampleAudioRef = useRef<(() => Readonly<AudioMetricsFrame>) | undefined>(sampleAudio);
  const identityRef = useRef<VISIONIdentityController | undefined>(identityController);
  const onEngineReadyRef = useRef(onEngineReady);

  stateRef.current = engineState;
  onTelemetryRef.current = onTelemetry;
  sampleAudioRef.current = sampleAudio;
  identityRef.current = identityController;
  onEngineReadyRef.current = onEngineReady;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new AtomicParticleEngine(
      container,
      stateRef,
      (t) => {
        onTelemetryRef.current?.(t);
      },
      sampleAudioRef,
      identityRef.current,
    );
    engineRef.current = engine;
    onEngineReadyRef.current?.(engine);

    return () => {
      onEngineReadyRef.current?.(null);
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

  useEffect(() => {
    engineRef.current?.syncVoiceState(engineState.voiceEngineState, engineState.isAwake);
  }, [engineState.voiceEngineState, engineState.isAwake]);

  return (
    <div
      ref={mountRef}
      data-testid="atomic-sphere-canvas"
      className="relative h-full w-full cursor-grab active:cursor-grabbing select-none"
      aria-label="Interactive 3D atomic particle sphere. Drag to orbit, scroll or pinch to zoom."
    />
  );
}
