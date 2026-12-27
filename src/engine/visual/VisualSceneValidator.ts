import type {
  EducationalLevel,
  Vec3,
  VisualDomain,
  VisualExplanationPlan,
  VisualFlowKind,
  VisualFlowSpec,
  VisualLabelSpec,
  VisualObjectShape,
  VisualObjectSpec,
  VisualSceneStep,
} from './types';

const VALID_DOMAINS = new Set<VisualDomain>([
  'biology',
  'physics',
  'chemistry',
  'mathematics',
  'astronomy',
  'geography',
  'technology',
  'computer_science',
  'history',
  'economics',
  'psychology',
  'general',
]);

const VALID_LEVELS = new Set<EducationalLevel>(['beginner', 'intermediate', 'advanced']);

const VALID_SHAPES = new Set<VisualObjectShape>([
  'sphere',
  'ellipsoid',
  'leaf',
  'stem',
  'roots',
  'sun',
  'molecule',
  'heart',
  'chamber',
  'nucleus',
  'electron_cloud',
  'orbit_ring',
  'planet',
  'plane',
  'curve',
  'axis',
  'node',
  'layer',
  'box',
  'torus',
  'cone',
  'cylinder',
  'wave',
  'cloud',
]);

const VALID_FLOW_KINDS = new Set<VisualFlowKind>([
  'stream',
  'orbit',
  'pulse',
  'radiate',
  'converge',
  'oscillate',
  'rise',
  'fall',
  'signal',
]);

const MAX_OBJECTS = 42;
const MAX_FLOWS = 28;
const MAX_LABELS = 28;
const MAX_SCENES = 12;

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

function cleanText(v: unknown, maxLen: number, fallback = ''): string {
  if (typeof v !== 'string') return fallback;
  return v
    .replace(/[<>]/g, '')
    .replace(/javascript:/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function cleanHex(v: unknown, fallback: string): string {
  if (typeof v !== 'string') return fallback;
  const trimmed = v.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  return fallback;
}

function cleanVec3(v: unknown, min = -6, max = 6, fallback: Vec3 = [0, 0, 0]): Vec3 {
  if (!Array.isArray(v) || v.length < 3) return fallback;
  return [
    clampNum(v[0], min, max, fallback[0]),
    clampNum(v[1], min, max, fallback[1]),
    clampNum(v[2], min, max, fallback[2]),
  ];
}

function cleanId(v: unknown, fallback: string): string {
  const s = cleanText(v, 48, fallback).replace(/[^a-zA-Z0-9_-]/g, '_');
  return s || fallback;
}

function cleanSceneIndices(v: unknown, sceneCount: number): number[] {
  if (!Array.isArray(v) || v.length === 0) {
    return Array.from({ length: sceneCount }, (_, i) => i);
  }
  const unique = new Set<number>();
  for (const item of v) {
    if (typeof item === 'number' && Number.isInteger(item) && item >= 0 && item < sceneCount) {
      unique.add(item);
    }
  }
  return unique.size > 0 ? Array.from(unique).sort((a, b) => a - b) : [0];
}

/**
 * VisualAccuracyController + strict schema sanitizer.
 * Never executes arbitrary code; validates every coordinate, scale, color, and scientific accuracy note.
 */
export function validateVisualPlan(
  raw: unknown,
  fallbackSource: 'ai_planned' | 'procedural_model' = 'ai_planned',
): VisualExplanationPlan | null {
  if (!raw || typeof raw !== 'object') return null;
  const input = raw as Record<string, unknown>;

  const subject = cleanText(input.subject, 90);
  if (!subject) return null;

  const domain = VALID_DOMAINS.has(input.domain as VisualDomain)
    ? (input.domain as VisualDomain)
    : 'general';
  const educationalLevel = VALID_LEVELS.has(input.educationalLevel as EducationalLevel)
    ? (input.educationalLevel as EducationalLevel)
    : 'intermediate';

  const rawObjects = Array.isArray(input.objects) ? input.objects.slice(0, MAX_OBJECTS) : [];
  const objects: VisualObjectSpec[] = [];
  const objectIds = new Set<string>();

  for (let i = 0; i < rawObjects.length; i++) {
    const o = rawObjects[i];
    if (!o || typeof o !== 'object') continue;
    const obj = o as Record<string, unknown>;
    const id = cleanId(obj.id, `obj_${i}`);
    if (objectIds.has(id)) continue;
    objectIds.add(id);

    const shape = VALID_SHAPES.has(obj.shape as VisualObjectShape)
      ? (obj.shape as VisualObjectShape)
      : 'sphere';

    let curvePoints: Vec3[] | undefined;
    if (Array.isArray(obj.curvePoints) && obj.curvePoints.length >= 2) {
      curvePoints = obj.curvePoints
        .slice(0, 80)
        .map((pt) => cleanVec3(pt, -5.5, 5.5, [0, 0, 0]));
    }

    objects.push({
      id,
      label: cleanText(obj.label, 52, id),
      role: cleanText(obj.role, 80, 'element'),
      shape,
      position: cleanVec3(obj.position, -5.5, 5.5, [0, 0, 0]),
      scale: cleanVec3(obj.scale, 0.05, 5.0, [0.5, 0.5, 0.5]),
      rotation: obj.rotation ? cleanVec3(obj.rotation, -Math.PI * 2, Math.PI * 2, [0, 0, 0]) : undefined,
      colorHex: cleanHex(obj.colorHex, '#60a5fa'),
      secondaryColorHex: obj.secondaryColorHex ? cleanHex(obj.secondaryColorHex, '#93c5fd') : undefined,
      particleWeight: clampNum(obj.particleWeight, 0.2, 3.0, 1.0),
      opacity: clampNum(obj.opacity, 0.1, 1.0, 0.92),
      glow: clampNum(obj.glow, 0, 1.5, 0.7),
      curvePoints,
      orbitRadius: typeof obj.orbitRadius === 'number' ? clampNum(obj.orbitRadius, 0.2, 5.0, 1.5) : undefined,
      orbitSpeed: typeof obj.orbitSpeed === 'number' ? clampNum(obj.orbitSpeed, -3, 3, 0.4) : undefined,
      pulseRate: typeof obj.pulseRate === 'number' ? clampNum(obj.pulseRate, 0, 5, 0) : undefined,
      pulseOffset: typeof obj.pulseOffset === 'number' ? clampNum(obj.pulseOffset, 0, Math.PI * 2, 0) : undefined,
    });
  }

  if (objects.length === 0) return null;

  const rawScenes = Array.isArray(input.scenes) ? input.scenes.slice(0, MAX_SCENES) : [];
  const scenes: VisualSceneStep[] = [];
  const sceneCount = Math.max(1, rawScenes.length);

  for (let i = 0; i < rawScenes.length; i++) {
    const s = rawScenes[i];
    if (!s || typeof s !== 'object') continue;
    const sc = s as Record<string, unknown>;
    const rawKeywords = Array.isArray(sc.keywords) ? sc.keywords : [];
    const keywords = rawKeywords
      .map((k) => cleanText(k, 32).toLowerCase())
      .filter((k) => k.length >= 2)
      .slice(0, 12);

    scenes.push({
      index: i,
      title: cleanText(sc.title, 60, `Step ${i + 1}`),
      narrationCue: cleanText(sc.narrationCue, 300),
      keywords,
      activeObjectIds: Array.isArray(sc.activeObjectIds)
        ? sc.activeObjectIds
            .map((id) => cleanId(id, ''))
            .filter((id) => objectIds.has(id))
        : Array.from(objectIds),
      activeFlowIds: Array.isArray(sc.activeFlowIds)
        ? sc.activeFlowIds.map((id) => cleanId(id, '')).filter(Boolean)
        : [],
      activeLabelIds: Array.isArray(sc.activeLabelIds)
        ? sc.activeLabelIds.map((id) => cleanId(id, '')).filter(Boolean)
        : [],
      cameraOffset: sc.cameraOffset ? cleanVec3(sc.cameraOffset, -3, 3, [0, 0, 0]) : undefined,
      cameraZoom: typeof sc.cameraZoom === 'number' ? clampNum(sc.cameraZoom, 0.65, 1.8, 1.0) : undefined,
      emphasisColor: sc.emphasisColor ? cleanHex(sc.emphasisColor, '#60a5fa') : undefined,
      durationSec: clampNum(sc.durationSec, 2.5, 22, 6.0),
      pulseOrigin: sc.pulseOrigin ? cleanVec3(sc.pulseOrigin, -5, 5, [0, 0, 0]) : undefined,
    });
  }

  if (scenes.length === 0) {
    scenes.push({
      index: 0,
      title: subject,
      narrationCue: cleanText(input.summary, 280, subject),
      keywords: subject
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length >= 3)
        .slice(0, 6),
      activeObjectIds: Array.from(objectIds),
      activeFlowIds: [],
      activeLabelIds: [],
      durationSec: 8,
    });
  }

  const rawFlows = Array.isArray(input.flows) ? input.flows.slice(0, MAX_FLOWS) : [];
  const flows: VisualFlowSpec[] = [];
  const flowIds = new Set<string>();
  for (let i = 0; i < rawFlows.length; i++) {
    const f = rawFlows[i];
    if (!f || typeof f !== 'object') continue;
    const fl = f as Record<string, unknown>;
    const id = cleanId(fl.id, `flow_${i}`);
    if (flowIds.has(id)) continue;
    flowIds.add(id);

    flows.push({
      id,
      label: cleanText(fl.label, 52, id),
      kind: VALID_FLOW_KINDS.has(fl.kind as VisualFlowKind) ? (fl.kind as VisualFlowKind) : 'stream',
      from: cleanVec3(fl.from, -5.5, 5.5, [-2, 0, 0]),
      to: cleanVec3(fl.to, -5.5, 5.5, [2, 0, 0]),
      controlPoint: fl.controlPoint ? cleanVec3(fl.controlPoint, -5.5, 5.5, [0, 0.8, 0]) : undefined,
      colorHex: cleanHex(fl.colorHex, '#38bdf8'),
      speed: clampNum(fl.speed, 0.2, 3.0, 1.0),
      particleCount: Math.round(clampNum(fl.particleCount, 18, 280, 90)),
      activeScenes: cleanSceneIndices(fl.activeScenes, scenes.length),
      bidirectional: Boolean(fl.bidirectional),
      spread: clampNum(fl.spread, 0.02, 0.8, 0.14),
    });
  }

  const rawLabels = Array.isArray(input.labels) ? input.labels.slice(0, MAX_LABELS) : [];
  const labels: VisualLabelSpec[] = [];
  const labelIds = new Set<string>();
  for (let i = 0; i < rawLabels.length; i++) {
    const l = rawLabels[i];
    if (!l || typeof l !== 'object') continue;
    const lb = l as Record<string, unknown>;
    const id = cleanId(lb.id, `lbl_${i}`);
    if (labelIds.has(id)) continue;
    const text = cleanText(lb.text, 44);
    if (!text) continue;
    labelIds.add(id);

    labels.push({
      id,
      text,
      subtext: lb.subtext ? cleanText(lb.subtext, 56) : undefined,
      position: cleanVec3(lb.position, -5.5, 5.5, [0, 0, 0]),
      colorHex: cleanHex(lb.colorHex, '#e2e8f0'),
      activeScenes: cleanSceneIndices(lb.activeScenes, scenes.length),
      objectId: lb.objectId ? cleanId(lb.objectId, '') : undefined,
    });
  }

  // Enforce valid flow & label IDs inside scenes
  for (const sc of scenes) {
    sc.activeFlowIds =
      sc.activeFlowIds.length > 0
        ? sc.activeFlowIds.filter((id) => flowIds.has(id))
        : flows.filter((f) => f.activeScenes.includes(sc.index)).map((f) => f.id);
    sc.activeLabelIds =
      sc.activeLabelIds.length > 0
        ? sc.activeLabelIds.filter((id) => labelIds.has(id))
        : labels.filter((l) => l.activeScenes.includes(sc.index)).map((l) => l.id);
  }

  // VisualAccuracyController: ensure scientific caveats are transparently attached
  let accuracyNote = input.accuracyNote ? cleanText(input.accuracyNote, 200) : undefined;
  const lowerSubject = subject.toLowerCase();
  if (!accuracyNote && /\b(atom|atomic|electron|proton|neutron|bohr)\b/.test(lowerSubject)) {
    accuracyNote =
      'Electrons occupy quantized probability clouds (orbitals), not exact planetary tracks; shown as a simplified conceptual model.';
  } else if (!accuracyNote && /\b(solar system|planet|orbit)\b/.test(lowerSubject)) {
    accuracyNote =
      'Sizes and orbital distances are compressed for visual clarity; relative orbital ordering and speeds remain illustrative.';
  } else if (!accuracyNote && /\b(heart|blood|circulation|cardiac)\b/.test(lowerSubject)) {
    accuracyNote =
      'Simplified anatomical diagram: red denotes oxygenated blood, blue denotes deoxygenated blood.';
  }

  const finalSceneIndex = clampNum(
    input.finalSceneIndex,
    0,
    scenes.length - 1,
    scenes.length - 1,
  );

  return {
    id: cleanId(input.id, `vis_${Date.now().toString(36)}`),
    subject,
    domain,
    educationalLevel,
    summary: cleanText(input.summary, 320, `Visual explanation of ${subject}.`),
    accuracyNote,
    objects,
    flows,
    labels,
    scenes,
    finalSceneIndex: Math.round(finalSceneIndex),
    source:
      input.source === 'ai_planned' || input.source === 'procedural_model'
        ? input.source
        : fallbackSource,
  };
}
