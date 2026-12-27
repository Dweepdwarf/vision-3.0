import { NarrationSynchronizer } from './NarrationSynchronizer';
import type {
  ProjectedVisualLabel,
  VisualExplanationPlan,
  VisualPlaybackSnapshot,
  VisualSceneStep,
} from './types';
import { VisualObjectFactory } from './VisualObjectFactory';
import * as THREE from 'three';

export interface VisualCameraCue {
  zoom: number;
  offset: [number, number, number];
}

/**
 * Orchestrates AI-generated visual explanations alongside the existing
 * Three.js atomic particle sphere — including narration sync, interactive controls,
 * camera cues, and 3D-to-2D projected label coordinates.
 */
export class VISIONVisualExplanationEngine {
  public readonly factory = new VisualObjectFactory();
  public readonly synchronizer = new NarrationSynchronizer();

  private plan: VisualExplanationPlan | null = null;
  private active = false;
  private paused = false;
  private speed = 1.0;
  private sceneElapsed = 0;
  private totalTime = 0;
  private overlayOpacity = 0;
  private activeObjSet = new Set<string>();
  private activeFlowSet = new Set<string>();
  private projVec = new THREE.Vector3();

  private listeners = new Set<(snap: VisualPlaybackSnapshot) => void>();
  private lastEmitAt = 0;

  public subscribe(cb: (snap: VisualPlaybackSnapshot) => void): () => void {
    this.listeners.add(cb);
    cb(this.getSnapshot());
    return () => {
      this.listeners.delete(cb);
    };
  }

  private emit(force = false): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!force && now - this.lastEmitAt < 140) return;
    this.lastEmitAt = now;
    const snap = this.getSnapshot();
    for (const cb of this.listeners) cb(snap);
  }

  public getPlan(): VisualExplanationPlan | null {
    return this.plan;
  }

  public isActive(): boolean {
    return this.active && Boolean(this.plan);
  }

  public getOverlayOpacity(): number {
    return this.overlayOpacity;
  }

  public getActiveScene(): VisualSceneStep | null {
    if (!this.plan) return null;
    const idx = Math.max(0, Math.min(this.plan.scenes.length - 1, this.synchronizer.getCurrentScene()));
    return this.plan.scenes[idx] ?? null;
  }

  public getCameraCue(): VisualCameraCue | null {
    const sc = this.getActiveScene();
    if (!this.active || !sc) return null;
    return {
      zoom: sc.cameraZoom ?? 1.0,
      offset: sc.cameraOffset ?? [0, 0, 0],
    };
  }

  public startPlan(plan: VisualExplanationPlan, defaultSpeed = 1.0): number {
    this.plan = plan;
    this.active = true;
    this.paused = false;
    this.speed = Math.max(0.35, Math.min(2.5, defaultSpeed));
    this.sceneElapsed = 0;
    const gen = this.synchronizer.attachPlan(plan);
    this.factory.loadPlan(plan);
    this.refreshActiveSets();
    this.emit(true);
    return gen;
  }

  public stopAndRestoreSphere(): void {
    this.active = false;
    this.paused = false;
    this.sceneElapsed = 0;
    this.synchronizer.cancel();
    this.activeObjSet.clear();
    this.activeFlowSet.clear();
    this.emit(true);
  }

  public replay(): void {
    if (!this.plan) return;
    this.active = true;
    this.paused = false;
    this.sceneElapsed = 0;
    this.synchronizer.setScene(0);
    this.refreshActiveSets();
    this.emit(true);
  }

  public togglePause(): void {
    if (!this.plan || !this.active) return;
    this.paused = !this.paused;
    this.emit(true);
  }

  public setPaused(paused: boolean): void {
    if (!this.plan || !this.active) return;
    this.paused = paused;
    this.emit(true);
  }

  public setSpeed(speed: number): void {
    this.speed = Math.max(0.35, Math.min(2.5, speed));
    this.emit(true);
  }

  public adjustSpeed(delta: number): void {
    this.setSpeed(Number((this.speed + delta).toFixed(2)));
  }

  public setScene(index: number): void {
    if (!this.plan) return;
    this.synchronizer.setScene(index);
    this.sceneElapsed = 0;
    this.refreshActiveSets();
    this.emit(true);
  }

  public nextScene(): void {
    if (!this.plan) return;
    const next = Math.min(this.plan.scenes.length - 1, this.synchronizer.getCurrentScene() + 1);
    this.setScene(next);
  }

  public prevScene(): void {
    if (!this.plan) return;
    const prev = Math.max(0, this.synchronizer.getCurrentScene() - 1);
    this.setScene(prev);
  }

  public syncSpokenText(text: string): void {
    if (!this.active || !this.plan) return;
    const matched = this.synchronizer.matchSpokenText(text);
    if (matched !== null) {
      this.sceneElapsed = 0;
      this.refreshActiveSets();
      this.emit(true);
    }
  }

  public syncAudioProgress(progress: number): void {
    if (!this.active || !this.plan) return;
    const next = this.synchronizer.syncByProgress(progress);
    if (next !== null) {
      this.sceneElapsed = 0;
      this.refreshActiveSets();
      this.emit(true);
    }
  }

  private refreshActiveSets(): void {
    this.activeObjSet.clear();
    this.activeFlowSet.clear();
    const sc = this.getActiveScene();
    if (!sc) return;
    for (const id of sc.activeObjectIds) this.activeObjSet.add(id);
    for (const id of sc.activeFlowIds) this.activeFlowSet.add(id);
  }

  public update(dt: number, audioEnergy: number): void {
    this.totalTime += dt;

    if (this.active && this.plan && !this.paused) {
      const sc = this.getActiveScene();
      if (sc) {
        this.sceneElapsed += dt * this.speed;
        // Gently auto-advance when user reads silently or finishes current cue window
        if (this.sceneElapsed >= sc.durationSec) {
          if (this.synchronizer.getCurrentScene() < this.plan.scenes.length - 1) {
            this.synchronizer.setScene(this.synchronizer.getCurrentScene() + 1);
            this.sceneElapsed = 0;
            this.refreshActiveSets();
            this.emit(true);
          } else {
            this.sceneElapsed = sc.durationSec;
          }
        }
      }
      this.emit(false);
    }

    this.overlayOpacity = this.factory.update({
      dt,
      time: this.totalTime,
      active: this.active,
      paused: this.paused,
      speed: this.speed,
      audioEnergy,
      activeObjectIds: this.activeObjSet,
      activeFlowIds: this.activeFlowSet,
    });
  }

  public projectLabels(camera: THREE.Camera, width: number, height: number): ProjectedVisualLabel[] {
    if (!this.plan || this.overlayOpacity < 0.08 || width < 10 || height < 10) return [];
    const sc = this.getActiveScene();
    if (!sc) return [];
    const activeIds = new Set(sc.activeLabelIds);
    const out: ProjectedVisualLabel[] = [];

    for (const lbl of this.plan.labels) {
      if (!activeIds.has(lbl.id)) continue;
      this.projVec.set(lbl.position[0], lbl.position[1], lbl.position[2]);
      this.projVec.applyMatrix4(this.factory.root.matrixWorld);
      this.projVec.project(camera);

      const visible = this.projVec.z >= -1 && this.projVec.z <= 1;
      const x = (this.projVec.x * 0.5 + 0.5) * width;
      const y = (-this.projVec.y * 0.5 + 0.5) * height;
      out.push({
        id: lbl.id,
        text: lbl.text,
        subtext: lbl.subtext,
        colorHex: lbl.colorHex,
        x: Math.max(64, Math.min(width - 64, x)),
        y: Math.max(56, Math.min(height - 96, y)),
        visible: visible && x > -20 && x < width + 20 && y > -20 && y < height + 20,
        opacity: this.overlayOpacity,
      });
    }
    return out;
  }

  public getSnapshot(): VisualPlaybackSnapshot {
    if (!this.plan) {
      return {
        active: false,
        planId: null,
        subject: '',
        domain: 'general',
        educationalLevel: 'intermediate',
        summary: '',
        sceneIndex: 0,
        sceneCount: 0,
        sceneTitle: '',
        narrationCue: '',
        paused: false,
        speed: this.speed,
        progress: 0,
        source: 'procedural_model',
        activeObjectsCount: 0,
        activeFlowsCount: 0,
      };
    }
    const sc = this.getActiveScene();
    const duration = sc?.durationSec ?? 6;
    return {
      active: this.active,
      planId: this.plan.id,
      subject: this.plan.subject,
      domain: this.plan.domain,
      educationalLevel: this.plan.educationalLevel,
      summary: this.plan.summary,
      accuracyNote: this.plan.accuracyNote,
      sceneIndex: this.synchronizer.getCurrentScene(),
      sceneCount: this.plan.scenes.length,
      sceneTitle: sc?.title ?? '',
      narrationCue: sc?.narrationCue ?? '',
      paused: this.paused,
      speed: this.speed,
      progress: Math.max(0, Math.min(1, this.sceneElapsed / duration)),
      source: this.plan.source,
      activeObjectsCount: this.activeObjSet.size,
      activeFlowsCount: this.activeFlowSet.size,
    };
  }

  public dispose(): void {
    this.listeners.clear();
    this.synchronizer.cancel();
    this.factory.dispose();
  }
}
