import type {
  EmotionId,
  OperationalState,
  VoiceEngineState,
  VoiceSessionState,
} from '../../types/vision';

export interface VoiceStateSnapshot {
  state: VoiceEngineState;
  previousState: VoiceEngineState;
  turnId: number;
  isAwake: boolean;
  isDormant: boolean;
  micActive: boolean;
  speaking: boolean;
  transcribing: boolean;
  thinking: boolean;
  partialTranscript: string;
  committedTranscript: string;
  lastError: string | null;
  lastTransitionAt: number;
  activeEmotion: EmotionId;
}

export type VoiceStateListener = (snapshot: Readonly<VoiceStateSnapshot>) => void;

export interface WakeWordCapability {
  supported: boolean;
  mode: 'offline_native_required' | 'manual_only';
  statusLabel: string;
  explanation: string;
}

export function mapVoiceEngineToOperationalState(state: VoiceEngineState): OperationalState {
  switch (state) {
    case 'STANDBY':
    case 'SLEEPING':
      return 'sleep';
    case 'LISTENING':
      return 'listening';
    case 'TRANSCRIBING':
      return 'audio_received';
    case 'THINKING':
    case 'RESPONDING':
      return 'thinking';
    case 'SPEAKING':
      return 'speaking';
    case 'WAKING':
    case 'AWAKE':
    case 'INTERRUPTED':
    case 'ERROR':
    default:
      return 'idle';
  }
}

export function mapVoiceEngineToSessionState(state: VoiceEngineState): VoiceSessionState {
  switch (state) {
    case 'WAKING':
      return 'wake_detected';
    case 'LISTENING':
    case 'TRANSCRIBING':
      return 'listening';
    case 'THINKING':
    case 'RESPONDING':
      return 'processing';
    case 'SPEAKING':
      return 'speaking';
    case 'INTERRUPTED':
      return 'interrupted';
    case 'ERROR':
      return 'error';
    case 'STANDBY':
    case 'SLEEPING':
    case 'AWAKE':
    default:
      return 'idle';
  }
}

export function formatVoiceEngineStateLabel(state: VoiceEngineState): string {
  switch (state) {
    case 'STANDBY':
      return 'Standby';
    case 'WAKING':
      return 'Waking…';
    case 'AWAKE':
      return 'Awake';
    case 'LISTENING':
      return 'Listening…';
    case 'TRANSCRIBING':
      return 'Transcribing…';
    case 'THINKING':
      return 'Thinking…';
    case 'RESPONDING':
      return 'Responding…';
    case 'SPEAKING':
      return 'Speaking';
    case 'INTERRUPTED':
      return 'Interrupted';
    case 'ERROR':
      return 'Voice Error';
    case 'SLEEPING':
      return 'Going to Standby…';
  }
}
