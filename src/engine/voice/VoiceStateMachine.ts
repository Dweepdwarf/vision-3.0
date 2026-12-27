import type { VoiceFSMState } from './types';

export interface VoiceStateChangeEvent {
  from: VoiceFSMState;
  to: VoiceFSMState;
  reason: string;
  at: number;
}

const ALLOWED_TRANSITIONS: Record<VoiceFSMState, ReadonlySet<VoiceFSMState>> = {
  disabled: new Set(['initialising', 'listening', 'error']),
  initialising: new Set(['standby', 'listening', 'disabled', 'error']),
  standby: new Set(['wake_detected', 'listening', 'disabled', 'error']),
  wake_detected: new Set(['greeting', 'listening', 'understanding', 'standby', 'disabled', 'error']),
  greeting: new Set(['listening', 'speech_detected', 'interrupted', 'returning_to_standby', 'disabled', 'error']),
  listening: new Set(['speech_detected', 'transcribing', 'understanding', 'thinking', 'returning_to_standby', 'standby', 'interrupted', 'disabled', 'error']),
  speech_detected: new Set(['transcribing', 'understanding', 'thinking', 'listening', 'interrupted', 'returning_to_standby', 'disabled', 'error']),
  transcribing: new Set(['understanding', 'thinking', 'listening', 'returning_to_standby', 'interrupted', 'disabled', 'error']),
  understanding: new Set(['thinking', 'executing_task', 'generating_response', 'speaking', 'listening', 'returning_to_listening', 'returning_to_standby', 'interrupted', 'disabled', 'error']),
  thinking: new Set(['executing_task', 'generating_response', 'speaking', 'listening', 'returning_to_listening', 'returning_to_standby', 'interrupted', 'disabled', 'error']),
  executing_task: new Set(['thinking', 'generating_response', 'speaking', 'listening', 'returning_to_listening', 'returning_to_standby', 'interrupted', 'disabled', 'error']),
  generating_response: new Set(['speaking', 'listening', 'returning_to_listening', 'interrupted', 'returning_to_standby', 'disabled', 'error']),
  speaking: new Set(['interrupted', 'returning_to_listening', 'listening', 'returning_to_standby', 'standby', 'disabled', 'error']),
  interrupted: new Set(['listening', 'returning_to_listening', 'speech_detected', 'understanding', 'thinking', 'returning_to_standby', 'standby', 'disabled', 'error']),
  returning_to_listening: new Set(['listening', 'speech_detected', 'interrupted', 'returning_to_standby', 'standby', 'disabled', 'error']),
  returning_to_standby: new Set(['standby', 'disabled', 'wake_detected', 'listening', 'error']),
  error: new Set(['initialising', 'standby', 'listening', 'returning_to_listening', 'returning_to_standby', 'disabled']),
};

export type VoiceStateListener = (event: VoiceStateChangeEvent) => void;

/**
 * Explicit, deterministic Voice Intelligence state machine.
 * Enforces valid transitions, exposes observable history, and fences stale
 * callbacks so older speech streams can never corrupt a newer conversation turn.
 */
export class VoiceStateMachine {
  private state: VoiceFSMState = 'disabled';
  private listeners = new Set<VoiceStateListener>();
  private history: VoiceStateChangeEvent[] = [];
  private activeTurnId = 0;

  public getState(): VoiceFSMState {
    return this.state;
  }

  public getTurnId(): number {
    return this.activeTurnId;
  }

  public nextTurnId(): number {
    this.activeTurnId += 1;
    return this.activeTurnId;
  }

  public isActiveConversation(): boolean {
    return (
      this.state === 'wake_detected' ||
      this.state === 'greeting' ||
      this.state === 'listening' ||
      this.state === 'speech_detected' ||
      this.state === 'transcribing' ||
      this.state === 'understanding' ||
      this.state === 'thinking' ||
      this.state === 'executing_task' ||
      this.state === 'generating_response' ||
      this.state === 'speaking' ||
      this.state === 'interrupted' ||
      this.state === 'returning_to_listening'
    );
  }

  public canTransition(next: VoiceFSMState): boolean {
    if (next === this.state) return true;
    return ALLOWED_TRANSITIONS[this.state].has(next);
  }

  public transition(next: VoiceFSMState, reason = ''): boolean {
    if (next === this.state) return true;
    if (!ALLOWED_TRANSITIONS[this.state].has(next)) {
      return false;
    }
    const event: VoiceStateChangeEvent = {
      from: this.state,
      to: next,
      reason,
      at: Date.now(),
    };
    this.state = next;
    this.history = [event, ...this.history].slice(0, 40);
    this.listeners.forEach((fn) => fn(event));
    return true;
  }

  public forceReset(next: VoiceFSMState, reason = 'reset'): void {
    const event: VoiceStateChangeEvent = {
      from: this.state,
      to: next,
      reason,
      at: Date.now(),
    };
    this.state = next;
    this.history = [event, ...this.history].slice(0, 40);
    this.listeners.forEach((fn) => fn(event));
  }

  public getHistory(limit = 16): VoiceStateChangeEvent[] {
    return this.history.slice(0, limit);
  }

  public subscribe(fn: VoiceStateListener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
}
