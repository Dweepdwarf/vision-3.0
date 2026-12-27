export type VisualMode = 'auto' | 'always' | 'voice_only' | 'manual';

export type VisualDomain =
  | 'biology'
  | 'physics'
  | 'chemistry'
  | 'mathematics'
  | 'astronomy'
  | 'geography'
  | 'technology'
  | 'computer_science'
  | 'history'
  | 'economics'
  | 'psychology'
  | 'general';

export type EducationalLevel = 'beginner' | 'intermediate' | 'advanced';

export type VisualObjectShape =
  | 'sphere'
  | 'ellipsoid'
  | 'leaf'
  | 'stem'
  | 'roots'
  | 'sun'
  | 'molecule'
  | 'heart'
  | 'chamber'
  | 'nucleus'
  | 'electron_cloud'
  | 'orbit_ring'
  | 'planet'
  | 'plane'
  | 'curve'
  | 'axis'
  | 'node'
  | 'layer'
  | 'box'
  | 'torus'
  | 'cone'
  | 'cylinder'
  | 'wave'
  | 'cloud';

export type VisualFlowKind =
  | 'stream'
  | 'orbit'
  | 'pulse'
  | 'radiate'
  | 'converge'
  | 'oscillate'
  | 'rise'
  | 'fall'
  | 'signal';

export type Vec3 = [number, number, number];

export interface VisualObjectSpec {
  id: string;
  label: string;
  role: string;
  shape: VisualObjectShape;
  position: Vec3;
  scale: Vec3;
  rotation?: Vec3;
  colorHex: string;
  secondaryColorHex?: string;
  particleWeight?: number; // 0.2 - 3.0
  opacity?: number; // 0.1 - 1.0
  glow?: number; // 0 - 1.5
  curvePoints?: Vec3[]; // optional explicit curve vertices for math/economics
  orbitRadius?: number;
  orbitSpeed?: number;
  pulseRate?: number;
  pulseOffset?: number;
}

export interface VisualFlowSpec {
  id: string;
  label: string;
  kind: VisualFlowKind;
  from: Vec3;
  to: Vec3;
  controlPoint?: Vec3;
  colorHex: string;
  speed: number; // 0.2 - 3.0
  particleCount: number; // 20 - 300
  activeScenes: number[];
  bidirectional?: boolean;
  spread?: number;
}

export interface VisualLabelSpec {
  id: string;
  text: string;
  subtext?: string;
  position: Vec3;
  colorHex: string;
  activeScenes: number[];
  objectId?: string;
}

export interface VisualSceneStep {
  index: number;
  title: string;
  narrationCue: string;
  keywords: string[];
  activeObjectIds: string[];
  activeFlowIds: string[];
  activeLabelIds: string[];
  cameraOffset?: Vec3;
  cameraZoom?: number; // 0.65 - 1.8
  emphasisColor?: string;
  durationSec: number;
  pulseOrigin?: Vec3;
}

export interface VisualExplanationPlan {
  id: string;
  subject: string;
  domain: VisualDomain;
  educationalLevel: EducationalLevel;
  summary: string;
  accuracyNote?: string;
  objects: VisualObjectSpec[];
  flows: VisualFlowSpec[];
  labels: VisualLabelSpec[];
  scenes: VisualSceneStep[];
  finalSceneIndex: number;
  source: 'ai_planned' | 'procedural_model';
}

export interface ProjectedVisualLabel {
  id: string;
  text: string;
  subtext?: string;
  colorHex: string;
  x: number;
  y: number;
  visible: boolean;
  opacity: number;
}

export interface VisualPlaybackSnapshot {
  active: boolean;
  planId: string | null;
  subject: string;
  domain: VisualDomain;
  educationalLevel: EducationalLevel;
  summary: string;
  accuracyNote?: string;
  sceneIndex: number;
  sceneCount: number;
  sceneTitle: string;
  narrationCue: string;
  paused: boolean;
  speed: number;
  progress: number; // 0..1 across current scene
  source: 'ai_planned' | 'procedural_model';
  activeObjectsCount: number;
  activeFlowsCount: number;
}

export interface VisualControlCommand {
  type:
    | 'stop_restore'
    | 'replay'
    | 'slow_down'
    | 'speed_up'
    | 'zoom_in'
    | 'zoom_out'
    | 'next_scene'
    | 'prev_scene'
    | 'pause'
    | 'resume'
    | 'explain_part'
    | 'none';
  target?: string;
}
