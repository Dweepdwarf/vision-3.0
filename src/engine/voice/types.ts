/**
 * Explicit 15-state Voice Intelligence state machine types matching the
 * complete VISION Always-On Voice Specification.
 */
export type VoiceFSMState =
  | 'disabled'
  | 'initialising'
  | 'standby'
  | 'wake_detected'
  | 'greeting'
  | 'listening'
  | 'speech_detected'
  | 'transcribing'
  | 'understanding'
  | 'thinking'
  | 'executing_task'
  | 'generating_response'
  | 'speaking'
  | 'interrupted'
  | 'returning_to_listening'
  | 'returning_to_standby'
  | 'error';

export type VoiceOperatingMode = 'always_on_wake' | 'continuous' | 'push_to_talk';

export type WakeEngineKind = 'local_speech_vad' | 'external_openwakeword' | 'external_porcupine' | 'unavailable';

export interface VoicePrivacyStatus {
  micPermission: 'granted' | 'denied' | 'prompt' | 'unavailable';
  micActive: boolean;
  muted: boolean;
  standbyEnabled: boolean;
  localWakeOnly: boolean;
  cloudAudioBytesDuringStandby: number;
  rawRecordingsStored: boolean;
  detectorKind: WakeEngineKind;
  detail: string;
}

export interface AdaptiveVADResult {
  rms: number;
  peak: number;
  noiseFloor: number;
  snrDb: number;
  speechBandRatio: number;
  voiceProbability: number;
  voiceActive: boolean;
  speechOnset: boolean;
  silenceMs: number;
  likelyEcho: boolean;
}

export interface VoiceLatencySnapshot {
  wakeAckLatencyMs: number | null;
  speechOnsetLatencyMs: number | null;
  firstTokenLatencyMs: number | null;
  firstAudioLatencyMs: number | null;
  interruptionLatencyMs: number | null;
  samplesCount: number;
}
