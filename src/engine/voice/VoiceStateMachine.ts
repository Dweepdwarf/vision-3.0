import type { EmotionId, VoiceEngineState } from '../../types/vision';
import type { VoiceStateListener, VoiceStateSnapshot } from './types';

const ALLOWED_TRANSITIONS: Record<VoiceEngineState, Set<VoiceEngineState>> = {
  STANDBY: new Set(['WAKING', 'AWAKE', 'LISTENING', 'ERROR']),
  WAKING: new Set(['AWAKE', 'LISTENING', 'SPEAKING', 'SLEEPING', 'STANDBY', 'ERROR']),
  AWAKE: new Set(['LISTENING', 'TRANSCRIBING', 'THINKING', 'RESPONDING', 'SPEAKING', 'SLEEPING', 'STANDBY', 'ERROR']),
  LISTENING: new Set(['TRANSCRIBING', 'THINKING', 'SPEAKING', 'AWAKE', 'INTERRUPTED', 'SLEEPING', 'STANDBY', 'ERROR']),
  TRANSCRIBING: new Set(['THINKING', 'LISTENING', 'AWAKE', 'INTERRUPTED', 'SLEEPING', 'STANDBY', 'ERROR']),
  THINKING: new Set(['RESPONDING', 'SPEAKING', 'LISTENING', 'AWAKE', 'INTERRUPTED', 'SLEEPING', 'STANDBY', 'ERROR']),
  RESPONDING: new Set(['SPEAKING', 'LISTENING', 'AWAKE', 'INTERRUPTED', 'SLEEPING', 'STANDBY', 'ERROR']),
  SPEAKING: new Set(['LISTENING', 'AWAKE', 'INTERRUPTED', 'THINKING', 'SLEEPING', 'STANDBY', 'ERROR']),
  INTERRUPTED: new Set(['LISTENING', 'TRANSCRIBING', 'AWAKE', 'THINKING', 'SLEEPING', 'STANDBY', 'ERROR']),
  ERROR: new Set(['AWAKE', 'LISTENING', 'THINKING', 'SPEAKING', 'SLEEPING', 'STANDBY', 'WAKING']),
  SLEEPING: new Set(['STANDBY', 'WAKING', 'AWAKE', 'ERROR']),
};

/**
 * Deterministic 11-state Voice Conversation FSM with monotonic turnId fencing.
 * Guarantees stale async audio/LLM callbacks cannot overwrite newer user turns.
 */
export class VoiceStateMachine {
  private snapshot: VoiceStateSnapshot;
  private listeners = new Set<VoiceStateListener>();

  constructor(initialState: VoiceEngineState = 'AWAKE', defaultEmotion: EmotionId = 'calmness') {
    this.snapshot = {
      state: initialState,
      previousState: initialState,
      turnId: 0,
      isAwake: initialState !== 'STANDBY' && initialState !== 'SLEEPING',
      isDormant: initialState === 'STANDBY' || initialState === 'SLEEPING',
      micActive: false,
      speaking: false,
      transcribing: false,
      thinking: false,
      partialTranscript: '',
      committedTranscript: '',
      lastError: null,
      lastTransitionAt: Date.now(),
      activeEmotion: defaultEmotion,
    };
  }

  public getSnapshot(): Readonly<VoiceStateSnapshot> {
    return this.snapshot;
  }

  public getTurnId(): number {
    return this.snapshot.turnId;
  }

  public isCurrentTurn(turnId: number): boolean {
    return turnId === this.snapshot.turnId;
  }

  /** Starts a fresh conversation turn and invalidates all previous in-flight work. */
  public beginTurn(): number {
    const nextTurnId = this.snapshot.turnId + 1;
    this.snapshot = {
      ...this.snapshot,
      turnId: nextTurnId,
      lastError: null,
    };
    this.emit();
    return nextTurnId;
  }

  public canTransition(to: VoiceEngineState): boolean {
    if (to === this.snapshot.state) return true;
    return ALLOWED_TRANSITIONS[this.snapshot.state]?.has(to) ?? false;
  }

  public transition(
    to: VoiceEngineState,
    patch?: Partial<Pick<VoiceStateSnapshot, 'partialTranscript' | 'committedTranscript' | 'lastError' | 'activeEmotion'>>,
    options?: { force?: boolean; turnId?: number },
  ): boolean {
    if (typeof options?.turnId === 'number' && !this.isCurrentTurn(options.turnId)) {
      return false;
    }
    if (!options?.force && !this.canTransition(to)) {
      return false;
    }
    const prev = this.snapshot.state;
    const isDormant = to === 'STANDBY' || to === 'SLEEPING';
    const nextError =
      patch && 'lastError' in patch
        ? patch.lastError ?? null
        : to === 'ERROR'
          ? this.snapshot.lastError
          : to === 'LISTENING' || to === 'WAKING' || to === 'THINKING' || to === 'SPEAKING' || to === 'STANDBY'
            ? null
            : this.snapshot.lastError;

    this.snapshot = {
      ...this.snapshot,
      state: to,
      previousState: prev,
      isAwake: !isDormant,
      isDormant,
      micActive: to === 'LISTENING' || to === 'TRANSCRIBING',
      speaking: to === 'SPEAKING',
      transcribing: to === 'TRANSCRIBING',
      thinking: to === 'THINKING' || to === 'RESPONDING',
      partialTranscript:
        patch && 'partialTranscript' in patch
          ? patch.partialTranscript ?? ''
          : to === 'STANDBY' || to === 'SLEEPING' || to === 'AWAKE'
            ? ''
            : this.snapshot.partialTranscript,
      committedTranscript:
        patch && 'committedTranscript' in patch
          ? patch.committedTranscript ?? ''
          : to === 'STANDBY' || to === 'SLEEPING'
            ? ''
            : this.snapshot.committedTranscript,
      lastError: nextError,
      activeEmotion: patch?.activeEmotion ?? this.snapshot.activeEmotion,
      lastTransitionAt: Date.now(),
    };
    this.emit();
    return true;
  }

  public updateTranscript(partial: string, committed?: string, turnId?: number): void {
    if (typeof turnId === 'number' && !this.isCurrentTurn(turnId)) return;
    this.snapshot = {
      ...this.snapshot,
      partialTranscript: partial,
      committedTranscript: committed !== undefined ? committed : this.snapshot.committedTranscript,
    };
    this.emit();
  }

  public setEmotion(emotion: EmotionId): void {
    if (this.snapshot.activeEmotion === emotion) return;
    this.snapshot = { ...this.snapshot, activeEmotion: emotion };
    this.emit();
  }

  public interrupt(reason?: string): number {
    const nextTurn = this.beginTurn();
    this.transition(
      'INTERRUPTED',
      {
        partialTranscript: '',
        lastError: reason ?? null,
      },
      { force: true, turnId: nextTurn },
    );
    return nextTurn;
  }

  public subscribe(listener: VoiceStateListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.snapshot;
    this.listeners.forEach((l) => l(snap));
  }
}
