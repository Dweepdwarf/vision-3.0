import type {
  VisualControlCommand,
  VisualExplanationPlan,
  VisualMode,
} from './types';
import { validateVisualPlan } from './VisualSceneValidator';

/**
 * Interprets interactive user commands referring to an active visual explanation scene.
 */
export function detectVisualControlCommand(text: string): VisualControlCommand {
  const q = text.trim().toLowerCase().replace(/[?!.,]+$/g, '');
  if (!q) return { type: 'none' };

  if (
    /\b(stop|cancel|close|end|clear|dismiss|exit)\b.*\b(animation|visual|visualisation|visualization|demo|diagram|scene|explanation)\b/.test(
      q,
    ) ||
    /\breturn to (the )?(original )?(sphere|atom|atomic sphere|orb)\b/.test(q) ||
    /\bback to (the )?(original )?(sphere|atom|orb)\b/.test(q) ||
    /\breset (the )?(sphere|visual|animation)\b/.test(q)
  ) {
    return { type: 'stop_restore' };
  }

  if (/\b(show|play|run|watch)\s+(that|it|this)\s+again\b|\breplay\b|\brestart animation\b/.test(q)) {
    return { type: 'replay' };
  }
  if (/\bslow(er|\s+it\s+down|\s+down)\b/.test(q)) {
    return { type: 'slow_down' };
  }
  if (/\bspeed\s+(it\s+)?up\b|\bfaster\b/.test(q)) {
    return { type: 'speed_up' };
  }
  if (/\bzoom\s+in\b|\bcloser\b/.test(q)) {
    return { type: 'zoom_in' };
  }
  if (/\bzoom\s+out\b|\bstep\s+back\b/.test(q)) {
    return { type: 'zoom_out' };
  }
  if (/\b(next step|next scene|show (the )?next|continue animation)\b/.test(q)) {
    return { type: 'next_scene' };
  }
  if (/\b(previous step|prev step|go back a step|last step)\b/.test(q)) {
    return { type: 'prev_scene' };
  }
  if (/\bpause\s+(the\s+)?(animation|visual|demo|scene)\b|^pause$/.test(q)) {
    return { type: 'pause' };
  }
  if (/\bresume\s+(the\s+)?(animation|visual|demo|scene)\b|^resume$/.test(q)) {
    return { type: 'resume' };
  }

  const partMatch = q.match(/what does (?:the |this )?([a-z0-9\s-]+?) represent|explain (?:the |this )?part(?: about ([a-z0-9\s-]+))?/);
  if (partMatch) {
    return { type: 'explain_part', target: (partMatch[1] || partMatch[2] || '').trim() || undefined };
  }

  return { type: 'none' };
}

/**
 * Decides whether VISION should create a visual particle explanation for this request.
 * Respects user VisualMode and never forces animations onto casual greetings or lookups.
 */
export function shouldAutoVisualize(userText: string, mode: VisualMode): boolean {
  if (mode === 'voice_only') return false;
  const q = userText.trim().toLowerCase();
  if (!q || q.length < 6) return false;

  const explicitVisualRequest =
    /\b(visuali[sz]e|show me|animate|demonstrate|illustrate|diagram of|draw|model of|walk me through visually)\b/.test(
      q,
    );

  if (mode === 'manual') {
    return explicitVisualRequest;
  }

  // Skip small talk, weather/news/navigation, or simple confirmations
  if (
    /^(hi|hello|hey|good (morning|afternoon|evening)|thanks|thank you|ok|okay|yes|no|stop|who are you|what time|open |go to |search google|navigate to )\b/.test(
      q,
    ) &&
    !explicitVisualRequest
  ) {
    return false;
  }

  const explanatoryIntent =
    /\b(explain|how does|how do|how is|what is|teach me|describe how|mechanism of|process of|cycle of|structure of|difference between|compare)\b/.test(
      q,
    );

  if (mode === 'always') {
    return explicitVisualRequest || explanatoryIntent;
  }

  // Auto mode: visualize genuinely visual/scientific/conceptual topics
  const visualConceptCue =
    /\b(photosynthesis|gravity|gravitational|heart|blood|circulation|atom|atomic|electron|proton|neutron|solar system|planet|orbit|quadratic|parabola|equation|graph|neural network|machine learning|gradient|supply and demand|demand and supply|equilibrium|economics|classical conditioning|pavlov|dna|helix|cell|mitosis|wave|quantum|black hole|relativity|water cycle|carbon cycle|volcano|earthquake|circuit|algorithm|sorting|recursion|binary tree|blockchain|encryption|thermodynamics|entropy|magnet|electromagnetic|evolution|ecosystem|brain|synapse|neuron|immune|digestion|respiration|eclipse|galaxy|star)\b/.test(
      q,
    );

  return explicitVisualRequest || (explanatoryIntent && visualConceptCue) || visualConceptCue;
}

/**
 * Extracts a clean subject phrase from a user question.
 */
export function extractExplanationSubject(userText: string): string {
  const cleaned = userText
    .trim()
    .replace(/^(hey\s+|okay\s+|please\s+)?vision[,\s]+/i, '')
    .replace(
      /^(can you |could you |please )?(explain( how)?|show me how|show me|visuali[sz]e|animate|demonstrate|illustrate|teach me about|describe how|how does|how do|what is)( the| a| an)?\s+/i,
      '',
    )
    .replace(/\s+(works?|functions?|happens?|learns?|pumps? blood)\s*[?.!]*$/i, '')
    .replace(/[?.!]+$/g, '')
    .trim();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : userText.trim().slice(0, 60);
}

/**
 * Builds rich, scientifically accurate, multi-scene particle explanation plans
 * immediately on the client (also used seamlessly if no AI key is configured
 * or the cloud JSON planner times out).
 */
export function buildStructuredPlanForTopic(rawText: string): VisualExplanationPlan {
  const q = rawText.toLowerCase();

  // 1. Photosynthesis (7-scene scientific demonstration)
  if (/photosynthesis|chlorophyll|calvin cycle/.test(q)) {
    return validateVisualPlan(
      {
        id: 'plan_photosynthesis',
        subject: 'Photosynthesis',
        domain: 'biology',
        educationalLevel: 'intermediate',
        summary: 'Plants convert sunlight, water, and carbon dioxide into glucose and oxygen.',
        accuracyNote: 'Simplified educational overview showing light-driven inputs and net chemical products: 6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂.',
        objects: [
          { id: 'leaf', label: 'Leaf & Chloroplasts', role: 'site of photosynthesis', shape: 'leaf', position: [0, 0.35, 0], scale: [1.35, 1.15, 0.9], colorHex: '#22c55e', secondaryColorHex: '#86efac', particleWeight: 1.9, glow: 0.9 },
          { id: 'stem', label: 'Stem (Xylem)', role: 'water transport', shape: 'stem', position: [0, -0.95, 0], scale: [0.32, 0.85, 0.32], colorHex: '#15803d', secondaryColorHex: '#4ade80', particleWeight: 0.8 },
          { id: 'roots', label: 'Roots', role: 'water uptake', shape: 'roots', position: [0, -1.65, 0], scale: [1.0, 0.72, 0.7], colorHex: '#78563c', secondaryColorHex: '#a16207', particleWeight: 0.9 },
          { id: 'sun', label: 'Sunlight', role: 'solar energy source', shape: 'sun', position: [-2.4, 1.75, -0.3], scale: [0.85, 0.85, 0.85], colorHex: '#facc15', secondaryColorHex: '#38bdf8', particleWeight: 1.1, glow: 1.2 },
          { id: 'glucose', label: 'Glucose (C₆H₁₂O₆)', role: 'stored chemical energy', shape: 'molecule', position: [0.05, 0.38, 0.25], scale: [0.85, 0.85, 0.6], colorHex: '#f59e0b', secondaryColorHex: '#fef08a', particleWeight: 1.2, glow: 1.0 },
        ],
        flows: [
          { id: 'sunlight_flow', label: 'Photons / Sunlight', kind: 'stream', from: [-2.0, 1.45, -0.1], to: [-0.25, 0.55, 0], controlPoint: [-1.1, 1.25, 0.2], colorHex: '#fde047', speed: 1.45, particleCount: 110, activeScenes: [1, 6], spread: 0.24 },
          { id: 'water_flow', label: 'Water (H₂O)', kind: 'stream', from: [0, -2.0, 0], to: [0, 0.2, 0], controlPoint: [0.1, -0.9, 0.15], colorHex: '#38bdf8', speed: 1.1, particleCount: 100, activeScenes: [2, 6], spread: 0.18 },
          { id: 'co2_flow', label: 'Carbon Dioxide (CO₂)', kind: 'converge', from: [2.25, 1.1, 0.2], to: [0.65, 0.45, 0.1], controlPoint: [1.55, 0.9, 0.3], colorHex: '#cbd5e1', speed: 0.95, particleCount: 95, activeScenes: [3, 6], spread: 0.3 },
          { id: 'oxygen_flow', label: 'Oxygen (O₂)', kind: 'radiate', from: [0.4, 0.75, 0.1], to: [2.2, 1.85, 0.2], controlPoint: [1.2, 1.55, 0.1], colorHex: '#67e8f9', speed: 1.2, particleCount: 105, activeScenes: [5, 6], spread: 0.28 },
        ],
        labels: [
          { id: 'lbl_leaf', text: 'Leaf & Chloroplasts', position: [-0.2, 1.25, 0], colorHex: '#86efac', activeScenes: [0, 6] },
          { id: 'lbl_sun', text: 'Sunlight Energy', subtext: 'Blue & gold photons', position: [-2.4, 2.45, 0], colorHex: '#fde047', activeScenes: [1, 6] },
          { id: 'lbl_h2o', text: 'Water (H₂O)', subtext: 'From roots via xylem', position: [-0.95, -1.65, 0], colorHex: '#38bdf8', activeScenes: [2, 6] },
          { id: 'lbl_co2', text: 'Carbon Dioxide (CO₂)', subtext: 'Enters via stomata', position: [2.05, 1.0, 0], colorHex: '#cbd5e1', activeScenes: [3, 6] },
          { id: 'lbl_glu', text: 'Glucose (C₆H₁₂O₆)', subtext: 'Chemical energy stored', position: [-0.05, -0.35, 0.4], colorHex: '#fbbf24', activeScenes: [4, 6] },
          { id: 'lbl_o2', text: 'Oxygen (O₂)', subtext: 'Released to air', position: [1.95, 1.95, 0], colorHex: '#67e8f9', activeScenes: [5, 6] },
        ],
        scenes: [
          { index: 0, title: 'Plant & Leaf Structure', narrationCue: 'Photosynthesis takes place primarily inside the chloroplasts of green leaves.', keywords: ['photosynthesis', 'leaf', 'chloroplast', 'plant', 'structure'], activeObjectIds: ['leaf', 'stem', 'roots'], activeFlowIds: [], activeLabelIds: ['lbl_leaf'], cameraZoom: 1.0, durationSec: 5.5 },
          { index: 1, title: 'Sunlight Absorption', narrationCue: 'Electric-blue and golden light particles deliver solar energy to the leaf.', keywords: ['sunlight', 'light', 'sun', 'energy', 'photon', 'absorb'], activeObjectIds: ['leaf', 'stem', 'roots', 'sun'], activeFlowIds: ['sunlight_flow'], activeLabelIds: ['lbl_sun'], cameraZoom: 0.96, durationSec: 6.0, pulseOrigin: [-2.4, 1.75, 0] },
          { index: 2, title: 'Water Uptake', narrationCue: 'Water travels upward from the roots through the stem into the leaf.', keywords: ['water', 'h2o', 'root', 'roots', 'xylem', 'upward'], activeObjectIds: ['leaf', 'stem', 'roots', 'sun'], activeFlowIds: ['water_flow'], activeLabelIds: ['lbl_h2o'], cameraOffset: [0, -0.3, 0], cameraZoom: 1.02, durationSec: 5.8 },
          { index: 3, title: 'Carbon Dioxide Intake', narrationCue: 'Carbon dioxide diffuses into the leaf from the surrounding atmosphere.', keywords: ['carbon dioxide', 'co2', 'atmosphere', 'air', 'stomata'], activeObjectIds: ['leaf', 'stem', 'roots', 'sun'], activeFlowIds: ['co2_flow'], activeLabelIds: ['lbl_co2'], cameraZoom: 1.0, durationSec: 5.5 },
          { index: 4, title: 'Glucose Formation', narrationCue: 'Inside chloroplasts, atoms rearrange to build energy-rich glucose molecules.', keywords: ['glucose', 'sugar', 'c6h12o6', 'molecule', 'rearrange', 'form'], activeObjectIds: ['leaf', 'glucose'], activeFlowIds: [], activeLabelIds: ['lbl_glu'], cameraZoom: 1.25, durationSec: 6.2, pulseOrigin: [0, 0.35, 0] },
          { index: 5, title: 'Oxygen Release', narrationCue: 'Oxygen separates as a byproduct and flows outward into the air.', keywords: ['oxygen', 'o2', 'release', 'released', 'byproduct', 'outward'], activeObjectIds: ['leaf', 'stem', 'roots', 'sun', 'glucose'], activeFlowIds: ['oxygen_flow'], activeLabelIds: ['lbl_o2'], cameraZoom: 0.98, durationSec: 5.5 },
          { index: 6, title: 'Complete Process', narrationCue: 'Sunlight, water, and carbon dioxide continuously power glucose and oxygen production.', keywords: ['complete', 'overall', 'summary', 'together', 'cycle'], activeObjectIds: ['leaf', 'stem', 'roots', 'sun', 'glucose'], activeFlowIds: ['sunlight_flow', 'water_flow', 'co2_flow', 'oxygen_flow'], activeLabelIds: ['lbl_leaf', 'lbl_sun', 'lbl_h2o', 'lbl_co2', 'lbl_glu', 'lbl_o2'], cameraZoom: 0.92, durationSec: 8.0 },
        ],
        finalSceneIndex: 6,
      },
      'procedural_model',
    )!;
  }

  // 2. Gravity
  if (/gravity|gravitational|spacetime|curvature/.test(q)) {
    return validateVisualPlan(
      {
        id: 'plan_gravity',
        subject: 'Gravity & Orbital Motion',
        domain: 'physics',
        educationalLevel: 'intermediate',
        summary: 'Mass curves spacetime and attracts nearby objects along curved gravitational trajectories.',
        accuracyNote: 'The warped grid illustrates gravitational potential curvature; real spacetime curves in four dimensions.',
        objects: [
          { id: 'field_grid', label: 'Spacetime Well', role: 'gravitational potential field', shape: 'plane', position: [0, -0.85, 0], scale: [2.6, 1, 2.6], colorHex: '#3b82f6', particleWeight: 1.1, opacity: 0.65 },
          { id: 'mass_core', label: 'Massive Body', role: 'central mass', shape: 'sun', position: [0, -0.05, 0], scale: [1.05, 1.05, 1.05], colorHex: '#f59e0b', secondaryColorHex: '#60a5fa', particleWeight: 1.8, glow: 1.2 },
          { id: 'orbit_inner', label: 'Inner Orbit', role: 'curved trajectory', shape: 'orbit_ring', position: [0, 0.0, 0], scale: [1.55, 1, 1.55], colorHex: '#38bdf8', particleWeight: 0.7 },
          { id: 'orbit_outer', label: 'Outer Orbit', role: 'wider trajectory', shape: 'orbit_ring', position: [0, 0.05, 0], scale: [2.35, 1, 2.35], colorHex: '#818cf8', particleWeight: 0.75 },
          { id: 'body_a', label: 'Planet A', role: 'orbiting mass', shape: 'planet', position: [1.55, 0, 0], scale: [0.34, 0.34, 0.34], colorHex: '#38bdf8', orbitRadius: 1.55, orbitSpeed: 0.9, particleWeight: 0.8 },
          { id: 'body_b', label: 'Planet B', role: 'distant mass', shape: 'planet', position: [-2.35, 0.05, 0], scale: [0.46, 0.46, 0.46], colorHex: '#a78bfa', orbitRadius: 2.35, orbitSpeed: 0.45, particleWeight: 0.9 },
        ],
        flows: [
          { id: 'pull_in', label: 'Gravitational Pull', kind: 'converge', from: [2.2, 0.6, 0.4], to: [0.35, 0.0, 0], controlPoint: [1.2, 0.3, 0.1], colorHex: '#60a5fa', speed: 1.1, particleCount: 110, activeScenes: [1, 3], spread: 0.45 },
          { id: 'pull_well', label: 'Field Gradient', kind: 'converge', from: [-2.1, -0.1, -0.4], to: [-0.35, -0.1, 0], colorHex: '#fbbf24', speed: 1.0, particleCount: 90, activeScenes: [1, 2, 3], spread: 0.35 },
        ],
        labels: [
          { id: 'lbl_mass', text: 'Central Mass (M)', subtext: 'Creates deeper curvature', position: [0, 0.95, 0], colorHex: '#fbbf24', activeScenes: [0, 1, 2, 3] },
          { id: 'lbl_grid', text: 'Gravitational Field', subtext: 'F = G·m₁m₂ / r²', position: [-1.8, -1.0, 0.4], colorHex: '#60a5fa', activeScenes: [1, 3] },
          { id: 'lbl_orbit', text: 'Curved Trajectory', subtext: 'Closer orbits move faster', position: [1.65, 0.5, 0], colorHex: '#7dd3fc', activeScenes: [2, 3] },
        ],
        scenes: [
          { index: 0, title: 'Objects in Space', narrationCue: 'Every object with mass exerts an attractive gravitational influence.', keywords: ['mass', 'space', 'object', 'gravity'], activeObjectIds: ['mass_core', 'body_a', 'body_b'], activeFlowIds: [], activeLabelIds: ['lbl_mass'], durationSec: 5.5 },
          { index: 1, title: 'Gravitational Field', narrationCue: 'The central massive body creates a gravitational field pulling inward.', keywords: ['field', 'pull', 'attract', 'curvature', 'spacetime'], activeObjectIds: ['field_grid', 'mass_core', 'body_a', 'body_b'], activeFlowIds: ['pull_in', 'pull_well'], activeLabelIds: ['lbl_mass', 'lbl_grid'], cameraZoom: 0.94, durationSec: 6.2 },
          { index: 2, title: 'Curved Orbits', narrationCue: 'Smaller bodies move along curved trajectories faster when closer to the mass.', keywords: ['orbit', 'trajectory', 'curved', 'planet', 'faster'], activeObjectIds: ['field_grid', 'mass_core', 'orbit_inner', 'orbit_outer', 'body_a', 'body_b'], activeFlowIds: ['pull_well'], activeLabelIds: ['lbl_mass', 'lbl_orbit'], cameraZoom: 0.92, durationSec: 6.5 },
          { index: 3, title: 'Inverse-Square Balance', narrationCue: 'Balance between forward velocity and gravity keeps planetary systems stable.', keywords: ['balance', 'law', 'distance', 'inverse', 'stable'], activeObjectIds: ['field_grid', 'mass_core', 'orbit_inner', 'orbit_outer', 'body_a', 'body_b'], activeFlowIds: ['pull_in', 'pull_well'], activeLabelIds: ['lbl_mass', 'lbl_grid', 'lbl_orbit'], cameraZoom: 0.9, durationSec: 7.0 },
        ],
        finalSceneIndex: 3,
      },
      'procedural_model',
    )!;
  }

  // 3. Human Heart
  if (/heart|blood|circulation|cardiac|ventricle|atrium/.test(q)) {
    return validateVisualPlan(
      {
        id: 'plan_heart',
        subject: 'Human Heart & Circulation',
        domain: 'biology',
        educationalLevel: 'intermediate',
        summary: 'Four rhythmic chambers pump deoxygenated blood to the lungs and oxygenated blood to the body.',
        accuracyNote: 'Simplified anatomical diagram: red denotes oxygenated blood, blue denotes deoxygenated blood.',
        objects: [
          { id: 'heart_shell', label: 'Myocardium (Heart)', role: 'muscular pump', shape: 'heart', position: [0, 0.1, 0], scale: [1.55, 1.55, 1.1], colorHex: '#ef4444', secondaryColorHex: '#3b82f6', particleWeight: 2.0, pulseRate: 1.25, glow: 0.95 },
          { id: 'right_chamber', label: 'Right Ventricle', role: 'pumps to lungs', shape: 'chamber', position: [-0.46, -0.05, 0.25], scale: [0.58, 0.72, 0.5], colorHex: '#3b82f6', pulseRate: 1.25, pulseOffset: 0.4, particleWeight: 0.95 },
          { id: 'left_chamber', label: 'Left Ventricle', role: 'pumps to body', shape: 'chamber', position: [0.46, -0.05, 0.25], scale: [0.58, 0.78, 0.5], colorHex: '#f87171', pulseRate: 1.25, pulseOffset: 0.45, particleWeight: 1.0 },
        ],
        flows: [
          { id: 'deox_in', label: 'Deoxygenated Inflow', kind: 'stream', from: [-1.85, 1.45, 0], to: [-0.48, 0.25, 0.2], controlPoint: [-1.05, 0.85, 0.2], colorHex: '#38bdf8', speed: 1.15, particleCount: 105, activeScenes: [1, 3], spread: 0.16 },
          { id: 'to_lungs', label: 'To Lungs', kind: 'stream', from: [-0.45, 0.25, 0.2], to: [-1.1, 1.95, -0.1], controlPoint: [-0.65, 1.25, 0.15], colorHex: '#60a5fa', speed: 1.2, particleCount: 95, activeScenes: [1, 3], spread: 0.14 },
          { id: 'oxy_out', label: 'Oxygenated Output (Aorta)', kind: 'stream', from: [0.45, 0.2, 0.2], to: [1.6, 1.7, 0.1], controlPoint: [0.55, 1.35, 0.2], colorHex: '#f87171', speed: 1.3, particleCount: 115, activeScenes: [2, 3], spread: 0.16 },
        ],
        labels: [
          { id: 'lbl_right', text: 'Right Side (Blue)', subtext: 'Deoxygenated → Lungs', position: [-1.45, 0.25, 0.3], colorHex: '#60a5fa', activeScenes: [0, 1, 3] },
          { id: 'lbl_left', text: 'Left Side (Red)', subtext: 'Oxygenated → Body', position: [1.45, 0.25, 0.3], colorHex: '#fca5a5', activeScenes: [0, 2, 3] },
          { id: 'lbl_aorta', text: 'Aorta Outflow', subtext: 'High-pressure systemic pulse', position: [1.4, 1.75, 0], colorHex: '#f87171', activeScenes: [2, 3] },
        ],
        scenes: [
          { index: 0, title: 'Four-Chambered Pump', narrationCue: 'The human heart is a rhythmic four-chambered muscular pump.', keywords: ['heart', 'chamber', 'pump', 'muscle', 'structure'], activeObjectIds: ['heart_shell', 'right_chamber', 'left_chamber'], activeFlowIds: [], activeLabelIds: ['lbl_right', 'lbl_left'], durationSec: 5.5 },
          { index: 1, title: 'Deoxygenated Flow', narrationCue: 'Blue deoxygenated blood enters the right side and pumps toward the lungs.', keywords: ['blue', 'deoxygenated', 'right', 'lung', 'lungs'], activeObjectIds: ['heart_shell', 'right_chamber'], activeFlowIds: ['deox_in', 'to_lungs'], activeLabelIds: ['lbl_right'], durationSec: 6.0 },
          { index: 2, title: 'Oxygenated Flow', narrationCue: 'Oxygen-rich red blood contracts out of the left ventricle through the aorta.', keywords: ['red', 'oxygenated', 'left', 'aorta', 'body'], activeObjectIds: ['heart_shell', 'left_chamber'], activeFlowIds: ['oxy_out'], activeLabelIds: ['lbl_left', 'lbl_aorta'], durationSec: 6.0 },
          { index: 3, title: 'Continuous Cardiac Cycle', narrationCue: 'Alternating contraction and relaxation drive continuous double circulation.', keywords: ['cycle', 'continuous', 'circulation', 'beat', 'contract'], activeObjectIds: ['heart_shell', 'right_chamber', 'left_chamber'], activeFlowIds: ['deox_in', 'to_lungs', 'oxy_out'], activeLabelIds: ['lbl_right', 'lbl_left', 'lbl_aorta'], cameraZoom: 0.96, durationSec: 7.5 },
        ],
        finalSceneIndex: 3,
      },
      'procedural_model',
    )!;
  }

  // 4. Atomic Structure
  if (/\b(atom|atomic|proton|neutron|electron|orbital|nucleus)\b/.test(q)) {
    return validateVisualPlan(
      {
        id: 'plan_atom',
        subject: 'Atomic Structure',
        domain: 'chemistry',
        educationalLevel: 'intermediate',
        summary: 'Protons and neutrons form a dense nucleus surrounded by quantized electron probability clouds.',
        accuracyNote: 'Electrons occupy probability clouds (orbitals), not exact classical planetary paths; rings are shown only to clarify energy levels.',
        objects: [
          { id: 'nucleus', label: 'Nucleus', role: 'protons (+) & neutrons (0)', shape: 'nucleus', position: [0, 0, 0], scale: [1.1, 1.1, 1.1], colorHex: '#f87171', secondaryColorHex: '#94a3b8', particleWeight: 1.8, glow: 1.1 },
          { id: 'cloud_1s', label: '1s Probability Cloud', role: 'inner electron density', shape: 'electron_cloud', position: [0, 0, 0], scale: [1.35, 1.35, 1.35], colorHex: '#38bdf8', secondaryColorHex: '#93c5fd', particleWeight: 1.4, opacity: 0.72 },
          { id: 'cloud_2p', label: 'Outer Orbital Cloud', role: 'valence electron probability', shape: 'electron_cloud', position: [0, 0, 0], scale: [2.2, 2.2, 2.2], colorHex: '#6366f1', secondaryColorHex: '#67e8f9', particleWeight: 1.6, opacity: 0.52 },
          { id: 'level_guide', label: 'Energy Level Guide', role: 'simplified shell reference', shape: 'orbit_ring', position: [0, 0, 0], scale: [2.05, 1, 2.05], rotation: [0.4, 0.2, 0.3], colorHex: '#60a5fa', particleWeight: 0.65, opacity: 0.45 },
        ],
        flows: [
          { id: 'field_pulse', label: 'Electromagnetic Attraction', kind: 'converge', from: [2.0, 0.4, 0.2], to: [0.25, 0, 0], colorHex: '#7dd3fc', speed: 1.15, particleCount: 90, activeScenes: [2, 3], spread: 0.5 },
        ],
        labels: [
          { id: 'lbl_nuc', text: 'Nucleus', subtext: 'Protons (+) & Neutrons (0)', position: [0.05, -0.78, 0.3], colorHex: '#fca5a5', activeScenes: [0, 1, 3] },
          { id: 'lbl_e', text: 'Electron Probability Cloud', subtext: 'Regions of high likelihood', position: [1.75, 1.25, 0], colorHex: '#7dd3fc', activeScenes: [2, 3] },
        ],
        scenes: [
          { index: 0, title: 'The Atom Overview', narrationCue: 'An atom consists of a tiny dense nucleus surrounded by a vast electron region.', keywords: ['atom', 'overview', 'structure', 'center'], activeObjectIds: ['nucleus', 'cloud_1s'], activeFlowIds: [], activeLabelIds: ['lbl_nuc'], durationSec: 5.5 },
          { index: 1, title: 'Protons & Neutrons', narrationCue: 'Positively charged protons and neutral neutrons cluster tightly inside the nucleus.', keywords: ['proton', 'neutron', 'nucleus', 'positive', 'neutral'], activeObjectIds: ['nucleus'], activeFlowIds: [], activeLabelIds: ['lbl_nuc'], cameraZoom: 1.45, durationSec: 6.0 },
          { index: 2, title: 'Probability Clouds (Orbitals)', narrationCue: 'Electrons do not orbit like planets; they exist in quantized probability clouds.', keywords: ['electron', 'orbital', 'probability', 'cloud', 'quantum'], activeObjectIds: ['nucleus', 'cloud_1s', 'cloud_2p', 'level_guide'], activeFlowIds: ['field_pulse'], activeLabelIds: ['lbl_e'], cameraZoom: 0.94, durationSec: 6.8 },
          { index: 3, title: 'Complete Quantum Model', narrationCue: 'Electromagnetic attraction binds the electron cloud to the positive nucleus.', keywords: ['complete', 'model', 'attraction', 'energy'], activeObjectIds: ['nucleus', 'cloud_1s', 'cloud_2p', 'level_guide'], activeFlowIds: ['field_pulse'], activeLabelIds: ['lbl_nuc', 'lbl_e'], cameraZoom: 0.92, durationSec: 7.0 },
        ],
        finalSceneIndex: 3,
      },
      'procedural_model',
    )!;
  }

  // 5. Solar System
  if (/solar system|planets|mercury|venus|mars|jupiter|saturn/.test(q)) {
    return validateVisualPlan(
      {
        id: 'plan_solar_system',
        subject: 'The Solar System',
        domain: 'astronomy',
        educationalLevel: 'beginner',
        summary: 'Eight planets orbit our central star at speeds governed by orbital distance.',
        accuracyNote: 'Planetary sizes and orbital distances are compressed for visual clarity.',
        objects: [
          { id: 'sun', label: 'Sun', role: 'central star', shape: 'sun', position: [0, 0, 0], scale: [0.95, 0.95, 0.95], colorHex: '#facc15', secondaryColorHex: '#f97316', particleWeight: 1.6, glow: 1.3 },
          { id: 'orb1', label: 'Inner Orbit', role: 'terrestrial orbit', shape: 'orbit_ring', position: [0, 0, 0], scale: [1.05, 1, 1.05], colorHex: '#64748b', particleWeight: 0.45 },
          { id: 'orb2', label: 'Earth Orbit', role: 'habitable zone', shape: 'orbit_ring', position: [0, 0, 0], scale: [1.55, 1, 1.55], colorHex: '#38bdf8', particleWeight: 0.5 },
          { id: 'orb3', label: 'Jupiter Orbit', role: 'gas giant orbit', shape: 'orbit_ring', position: [0, 0, 0], scale: [2.2, 1, 2.2], colorHex: '#a78bfa', particleWeight: 0.55 },
          { id: 'orb4', label: 'Saturn Orbit', role: 'ringed giant orbit', shape: 'orbit_ring', position: [0, 0, 0], scale: [2.8, 1, 2.8], colorHex: '#94a3b8', particleWeight: 0.55 },
          { id: 'mercury', label: 'Mercury/Venus', role: 'inner rocky planets', shape: 'planet', position: [1.05, 0, 0], scale: [0.22, 0.22, 0.22], colorHex: '#cbd5e1', orbitRadius: 1.05, orbitSpeed: 1.25, particleWeight: 0.5 },
          { id: 'earth', label: 'Earth', role: 'terrestrial planet', shape: 'planet', position: [-1.55, 0, 0], scale: [0.3, 0.3, 0.3], colorHex: '#38bdf8', secondaryColorHex: '#22c55e', orbitRadius: 1.55, orbitSpeed: 0.8, particleWeight: 0.7 },
          { id: 'jupiter', label: 'Jupiter', role: 'gas giant', shape: 'planet', position: [2.2, 0, 0], scale: [0.54, 0.54, 0.54], colorHex: '#fdba74', secondaryColorHex: '#b45309', orbitRadius: 2.2, orbitSpeed: 0.45, particleWeight: 1.0 },
          { id: 'saturn', label: 'Saturn', role: 'ringed giant', shape: 'planet', position: [-2.8, 0, 0], scale: [0.46, 0.46, 0.46], colorHex: '#fde68a', orbitRadius: 2.8, orbitSpeed: 0.3, particleWeight: 0.9 },
        ],
        flows: [
          { id: 'solar_wind', label: 'Solar Radiation', kind: 'radiate', from: [0, 0, 0], to: [2.6, 0.4, 0.2], colorHex: '#fde047', speed: 1.0, particleCount: 95, activeScenes: [0, 2], spread: 0.65 },
        ],
        labels: [
          { id: 'lbl_sun', text: 'Sun', position: [0, 0.82, 0], colorHex: '#fde047', activeScenes: [0, 1, 2] },
          { id: 'lbl_earth', text: 'Earth (1 AU)', position: [-1.55, 0.48, 0], colorHex: '#7dd3fc', activeScenes: [1, 2] },
          { id: 'lbl_jup', text: 'Jupiter', position: [2.2, 0.58, 0], colorHex: '#fdba74', activeScenes: [1, 2] },
          { id: 'lbl_sat', text: 'Saturn', position: [-2.8, 0.52, 0], colorHex: '#fde68a', activeScenes: [1, 2] },
        ],
        scenes: [
          { index: 0, title: 'Central Star', narrationCue: 'The Sun contains over 99% of the Solar System mass and radiates light outward.', keywords: ['sun', 'star', 'solar', 'light'], activeObjectIds: ['sun'], activeFlowIds: ['solar_wind'], activeLabelIds: ['lbl_sun'], durationSec: 5.5 },
          { index: 1, title: 'Inner & Outer Planets', narrationCue: 'Rocky inner planets orbit rapidly near the Sun while gas giants sweep wider outer paths.', keywords: ['planet', 'earth', 'jupiter', 'saturn', 'inner', 'outer'], activeObjectIds: ['sun', 'orb1', 'orb2', 'orb3', 'orb4', 'mercury', 'earth', 'jupiter', 'saturn'], activeFlowIds: [], activeLabelIds: ['lbl_sun', 'lbl_earth', 'lbl_jup', 'lbl_sat'], cameraZoom: 0.88, durationSec: 6.5 },
          { index: 2, title: 'Orbital Harmony', narrationCue: 'Different orbital speeds arise from Keplerian motion under solar gravity.', keywords: ['orbit', 'speed', 'kepler', 'harmony', 'gravity'], activeObjectIds: ['sun', 'orb1', 'orb2', 'orb3', 'orb4', 'mercury', 'earth', 'jupiter', 'saturn'], activeFlowIds: ['solar_wind'], activeLabelIds: ['lbl_sun', 'lbl_earth', 'lbl_jup', 'lbl_sat'], cameraZoom: 0.84, durationSec: 7.0 },
        ],
        finalSceneIndex: 2,
      },
      'procedural_model',
    )!;
  }

  // 6. Quadratic Equation
  if (/quadratic|parabola|vertex|ax\^2|discriminant|intercept/.test(q)) {
    const parabolaPts: [number, number, number][] = [];
    for (let i = -20; i <= 20; i++) {
      const x = i * 0.1;
      parabolaPts.push([x, 0.65 * x * x - 1.0, 0]);
    }
    return validateVisualPlan(
      {
        id: 'plan_quadratic',
        subject: 'Quadratic Equation (y = ax² + bx + c)',
        domain: 'mathematics',
        educationalLevel: 'intermediate',
        summary: 'A quadratic function plots a symmetric parabola defined by its vertex, axis of symmetry, and x-intercepts.',
        objects: [
          { id: 'x_axis', label: 'X-Axis', role: 'independent variable', shape: 'axis', position: [0, 0, 0], scale: [2.4, 1, 1], colorHex: '#64748b', particleWeight: 0.65 },
          { id: 'y_axis', label: 'Y-Axis', role: 'dependent variable', shape: 'axis', position: [0, 0, 0], scale: [1.9, 1, 1], rotation: [0, 0, Math.PI / 2], colorHex: '#64748b', particleWeight: 0.65 },
          { id: 'sym_axis', label: 'Axis of Symmetry', role: 'x = -b / 2a', shape: 'axis', position: [0, 0, 0], scale: [1.85, 1, 1], rotation: [0, 0, Math.PI / 2], colorHex: '#a78bfa', particleWeight: 0.55 },
          { id: 'parabola', label: 'Parabola', role: 'y = 0.65x² − 1', shape: 'curve', position: [0, 0, 0], scale: [1.0, 1.0, 1.0], colorHex: '#38bdf8', secondaryColorHex: '#93c5fd', curvePoints: parabolaPts, particleWeight: 1.8, glow: 1.1 },
          { id: 'vertex', label: 'Vertex', role: 'minimum point', shape: 'node', position: [0, -1.0, 0.1], scale: [0.42, 0.42, 0.42], colorHex: '#f59e0b', particleWeight: 0.65, glow: 1.2 },
          { id: 'root_l', label: 'Root 1', role: 'x-intercept', shape: 'node', position: [-1.24, 0, 0.1], scale: [0.36, 0.36, 0.36], colorHex: '#34d399', particleWeight: 0.55 },
          { id: 'root_r', label: 'Root 2', role: 'x-intercept', shape: 'node', position: [1.24, 0, 0.1], scale: [0.36, 0.36, 0.36], colorHex: '#34d399', particleWeight: 0.55 },
        ],
        flows: [
          { id: 'trace', label: 'Curve Trace', kind: 'stream', from: [-1.8, 1.1, 0], to: [1.8, 1.1, 0], controlPoint: [0, -1.8, 0], colorHex: '#7dd3fc', speed: 1.0, particleCount: 90, activeScenes: [1], spread: 0.08 },
        ],
        labels: [
          { id: 'lbl_v', text: 'Vertex (0, −1)', subtext: 'Turning point', position: [0.05, -1.45, 0], colorHex: '#fbbf24', activeScenes: [2, 3] },
          { id: 'lbl_r1', text: 'Intercept (−1.24, 0)', position: [-1.75, 0.45, 0], colorHex: '#6ee7b7', activeScenes: [2, 3] },
          { id: 'lbl_r2', text: 'Intercept (+1.24, 0)', position: [1.75, 0.45, 0], colorHex: '#6ee7b7', activeScenes: [2, 3] },
          { id: 'lbl_sym', text: 'Axis of Symmetry', position: [0.85, 1.5, 0], colorHex: '#c4b5fd', activeScenes: [3] },
        ],
        scenes: [
          { index: 0, title: 'Coordinate Plane', narrationCue: 'First establish the horizontal x-axis and vertical y-axis.', keywords: ['plane', 'coordinate', 'axis', 'graph'], activeObjectIds: ['x_axis', 'y_axis'], activeFlowIds: [], activeLabelIds: [], durationSec: 4.8 },
          { index: 1, title: 'Parabola Curve', narrationCue: 'Plotting y = ax² + bx + c draws a smooth symmetric parabola.', keywords: ['parabola', 'curve', 'quadratic', 'plot'], activeObjectIds: ['x_axis', 'y_axis', 'parabola'], activeFlowIds: ['trace'], activeLabelIds: [], durationSec: 5.5 },
          { index: 2, title: 'Vertex & Intercepts', narrationCue: 'The vertex marks the minimum while x-intercepts show the real roots.', keywords: ['vertex', 'intercept', 'root', 'roots', 'zero'], activeObjectIds: ['x_axis', 'y_axis', 'parabola', 'vertex', 'root_l', 'root_r'], activeFlowIds: [], activeLabelIds: ['lbl_v', 'lbl_r1', 'lbl_r2'], durationSec: 6.2 },
          { index: 3, title: 'Axis of Symmetry', narrationCue: 'Both halves mirror evenly across x equals negative b over 2a.', keywords: ['symmetry', 'mirror', 'formula', 'equation'], activeObjectIds: ['x_axis', 'y_axis', 'sym_axis', 'parabola', 'vertex', 'root_l', 'root_r'], activeFlowIds: [], activeLabelIds: ['lbl_v', 'lbl_r1', 'lbl_r2', 'lbl_sym'], durationSec: 6.5 },
        ],
        finalSceneIndex: 3,
      },
      'procedural_model',
    )!;
  }

  // 7. Neural Networks
  if (/neural network|deep learning|backprop|perceptron|gradient descent|machine learning/.test(q)) {
    return validateVisualPlan(
      {
        id: 'plan_neural_net',
        subject: 'Neural Network Learning',
        domain: 'computer_science',
        educationalLevel: 'intermediate',
        summary: 'Signals propagate forward across weighted layers, then errors propagate backward to tune weights.',
        objects: [
          { id: 'input_layer', label: 'Input Layer', role: 'receives features', shape: 'layer', position: [-1.95, 0, 0], scale: [1, 0.95, 1], colorHex: '#38bdf8', particleWeight: 1.0 },
          { id: 'hidden_1', label: 'Hidden Layer 1', role: 'extracts patterns', shape: 'layer', position: [-0.65, 0, 0], scale: [1, 1.15, 1], colorHex: '#818cf8', particleWeight: 1.15 },
          { id: 'hidden_2', label: 'Hidden Layer 2', role: 'combines features', shape: 'layer', position: [0.65, 0, 0], scale: [1, 1.05, 1], colorHex: '#a78bfa', particleWeight: 1.15 },
          { id: 'output_layer', label: 'Output Layer', role: 'prediction', shape: 'layer', position: [1.95, 0, 0], scale: [1, 0.65, 1], colorHex: '#34d399', particleWeight: 0.9 },
        ],
        flows: [
          { id: 'fwd_1', label: 'Forward Pass 1', kind: 'signal', from: [-1.9, 0.25, 0], to: [-0.7, 0.45, 0], colorHex: '#38bdf8', speed: 1.4, particleCount: 90, activeScenes: [1, 3], spread: 0.55 },
          { id: 'fwd_2', label: 'Forward Pass 2', kind: 'signal', from: [-0.6, 0.4, 0], to: [0.6, -0.25, 0], colorHex: '#818cf8', speed: 1.4, particleCount: 90, activeScenes: [1, 3], spread: 0.55 },
          { id: 'fwd_3', label: 'Forward Pass 3', kind: 'signal', from: [0.7, -0.2, 0], to: [1.9, 0.15, 0], colorHex: '#34d399', speed: 1.4, particleCount: 75, activeScenes: [1, 3], spread: 0.35 },
          { id: 'backprop', label: 'Backpropagation (Error)', kind: 'signal', from: [1.9, -0.1, 0.15], to: [-1.9, -0.1, 0.15], colorHex: '#f59e0b', speed: 1.25, particleCount: 120, activeScenes: [2, 3], spread: 0.45 },
        ],
        labels: [
          { id: 'lbl_in', text: 'Input Layer', position: [-1.95, 1.35, 0], colorHex: '#7dd3fc', activeScenes: [0, 1, 3] },
          { id: 'lbl_hid', text: 'Hidden Layers', subtext: 'Weighted connections', position: [0, 1.45, 0], colorHex: '#c4b5fd', activeScenes: [0, 1, 2, 3] },
          { id: 'lbl_out', text: 'Output Prediction', position: [1.95, 1.1, 0], colorHex: '#6ee7b7', activeScenes: [0, 1, 3] },
          { id: 'lbl_err', text: 'Backpropagation', subtext: 'Adjusts weights to cut error', position: [0, -1.35, 0], colorHex: '#fbbf24', activeScenes: [2, 3] },
        ],
        scenes: [
          { index: 0, title: 'Connected Node Layers', narrationCue: 'A neural network organizes artificial neurons into input, hidden, and output layers.', keywords: ['layer', 'node', 'neuron', 'architecture'], activeObjectIds: ['input_layer', 'hidden_1', 'hidden_2', 'output_layer'], activeFlowIds: [], activeLabelIds: ['lbl_in', 'lbl_hid', 'lbl_out'], durationSec: 5.5 },
          { index: 1, title: 'Forward Signal Pass', narrationCue: 'Input signals propagate forward across weighted connections to form a prediction.', keywords: ['forward', 'signal', 'prediction', 'propagate'], activeObjectIds: ['input_layer', 'hidden_1', 'hidden_2', 'output_layer'], activeFlowIds: ['fwd_1', 'fwd_2', 'fwd_3'], activeLabelIds: ['lbl_in', 'lbl_hid', 'lbl_out'], durationSec: 6.0 },
          { index: 2, title: 'Backpropagation', narrationCue: 'Error flows backward so gradient descent strengthens helpful weights and reduces loss.', keywords: ['backprop', 'error', 'loss', 'weight', 'adjust', 'learn'], activeObjectIds: ['input_layer', 'hidden_1', 'hidden_2', 'output_layer'], activeFlowIds: ['backprop'], activeLabelIds: ['lbl_hid', 'lbl_err'], durationSec: 6.4 },
          { index: 3, title: 'Iterative Training', narrationCue: 'Repeating forward passes and weight updates gradually sharpens accuracy.', keywords: ['training', 'iterate', 'accuracy', 'repeat'], activeObjectIds: ['input_layer', 'hidden_1', 'hidden_2', 'output_layer'], activeFlowIds: ['fwd_1', 'fwd_2', 'fwd_3', 'backprop'], activeLabelIds: ['lbl_in', 'lbl_hid', 'lbl_out', 'lbl_err'], durationSec: 7.0 },
        ],
        finalSceneIndex: 3,
      },
      'procedural_model',
    )!;
  }

  // 8. Supply & Demand (Economics)
  if (/supply and demand|demand and supply|equilibrium|market price|elasticity/.test(q)) {
    return validateVisualPlan(
      {
        id: 'plan_supply_demand',
        subject: 'Supply & Demand Equilibrium',
        domain: 'economics',
        educationalLevel: 'intermediate',
        summary: 'Price and quantity settle where the upward-sloping supply curve intersects downward-sloping demand.',
        objects: [
          { id: 'axis_q', label: 'Quantity (Q)', role: 'horizontal axis', shape: 'axis', position: [0, -1.25, 0], scale: [1.9, 1, 1], colorHex: '#64748b', particleWeight: 0.6 },
          { id: 'axis_p', label: 'Price (P)', role: 'vertical axis', shape: 'axis', position: [-1.85, 0, 0], scale: [1.35, 1, 1], rotation: [0, 0, Math.PI / 2], colorHex: '#64748b', particleWeight: 0.6 },
          {
            id: 'demand_curve',
            label: 'Demand Curve (D)',
            role: 'lower price → higher demand',
            shape: 'curve',
            position: [0, 0, 0],
            scale: [1, 1, 1],
            colorHex: '#38bdf8',
            curvePoints: [
              [-1.4, 1.05, 0],
              [0, 0.0, 0],
              [1.4, -1.05, 0],
            ],
            particleWeight: 1.4,
          },
          {
            id: 'supply_curve',
            label: 'Supply Curve (S)',
            role: 'higher price → higher supply',
            shape: 'curve',
            position: [0, 0, 0],
            scale: [1, 1, 1],
            colorHex: '#f59e0b',
            curvePoints: [
              [-1.4, -1.05, 0],
              [0, 0.0, 0],
              [1.4, 1.05, 0],
            ],
            particleWeight: 1.4,
          },
          { id: 'equilibrium', label: 'Equilibrium (E)', role: 'market clearing point', shape: 'node', position: [0, 0, 0.15], scale: [0.55, 0.55, 0.55], colorHex: '#34d399', pulseRate: 1.4, particleWeight: 0.9, glow: 1.3 },
        ],
        flows: [
          { id: 'market_settle', label: 'Price Discovery', kind: 'converge', from: [0, 1.05, 0.1], to: [0, 0.05, 0.1], colorHex: '#34d399', speed: 0.9, particleCount: 75, activeScenes: [2], spread: 0.25 },
        ],
        labels: [
          { id: 'lbl_p', text: 'Price (P)', position: [-1.85, 1.48, 0], colorHex: '#cbd5e1', activeScenes: [0, 1, 2] },
          { id: 'lbl_q', text: 'Quantity (Q)', position: [1.85, -1.25, 0], colorHex: '#cbd5e1', activeScenes: [0, 1, 2] },
          { id: 'lbl_d', text: 'Demand (D)', position: [-1.35, 1.25, 0], colorHex: '#7dd3fc', activeScenes: [1, 2] },
          { id: 'lbl_s', text: 'Supply (S)', position: [1.45, 1.15, 0], colorHex: '#fbbf24', activeScenes: [1, 2] },
          { id: 'lbl_e', text: 'Equilibrium (P*, Q*)', subtext: 'Supply = Demand', position: [0.05, -0.52, 0.2], colorHex: '#6ee7b7', activeScenes: [2] },
        ],
        scenes: [
          { index: 0, title: 'Price & Quantity Axes', narrationCue: 'Markets chart price vertically and quantity horizontally.', keywords: ['price', 'quantity', 'axis', 'market'], activeObjectIds: ['axis_q', 'axis_p'], activeFlowIds: [], activeLabelIds: ['lbl_p', 'lbl_q'], durationSec: 4.8 },
          { index: 1, title: 'Supply & Demand Curves', narrationCue: 'Demand slopes downward as price rises, while supply slopes upward.', keywords: ['demand', 'supply', 'curve', 'slope'], activeObjectIds: ['axis_q', 'axis_p', 'demand_curve', 'supply_curve'], activeFlowIds: [], activeLabelIds: ['lbl_p', 'lbl_q', 'lbl_d', 'lbl_s'], durationSec: 6.0 },
          { index: 2, title: 'Equilibrium Point', narrationCue: 'Where supply meets demand, the market settles at equilibrium price and quantity.', keywords: ['equilibrium', 'intersection', 'balance', 'clearing'], activeObjectIds: ['axis_q', 'axis_p', 'demand_curve', 'supply_curve', 'equilibrium'], activeFlowIds: ['market_settle'], activeLabelIds: ['lbl_p', 'lbl_q', 'lbl_d', 'lbl_s', 'lbl_e'], durationSec: 7.0 },
        ],
        finalSceneIndex: 2,
      },
      'procedural_model',
    )!;
  }

  // 9. Classical Conditioning (Psychology)
  if (/classical conditioning|pavlov|conditioned stimulus|conditioned response/.test(q)) {
    return validateVisualPlan(
      {
        id: 'plan_conditioning',
        subject: 'Classical Conditioning',
        domain: 'psychology',
        educationalLevel: 'intermediate',
        summary: 'Repeated pairing links a neutral stimulus to a reflexive response until it triggers the response alone.',
        objects: [
          { id: 'neutral', label: 'Bell (NS → CS)', role: 'neutral then conditioned stimulus', shape: 'node', position: [-1.75, 0.55, 0], scale: [0.68, 0.68, 0.68], colorHex: '#38bdf8', particleWeight: 1.0 },
          { id: 'uncond', label: 'Food (US)', role: 'unconditioned stimulus', shape: 'node', position: [0, -0.85, 0], scale: [0.75, 0.75, 0.75], colorHex: '#f59e0b', particleWeight: 1.1 },
          { id: 'response', label: 'Response (UR → CR)', role: 'learned salivation response', shape: 'node', position: [1.75, 0.55, 0], scale: [0.72, 0.72, 0.72], colorHex: '#34d399', pulseRate: 1.2, particleWeight: 1.1 },
        ],
        flows: [
          { id: 'us_ur', label: 'Natural Reflex', kind: 'signal', from: [0.15, -0.55, 0], to: [1.45, 0.35, 0], colorHex: '#fbbf24', speed: 1.2, particleCount: 90, activeScenes: [0, 1, 2], spread: 0.16 },
          { id: 'pairing', label: 'Repeated Pairing', kind: 'signal', from: [-1.35, 0.25, 0], to: [-0.25, -0.55, 0], colorHex: '#60a5fa', speed: 1.1, particleCount: 85, activeScenes: [1], spread: 0.16 },
          { id: 'cs_cr', label: 'Learned Association', kind: 'signal', from: [-1.3, 0.55, 0], to: [1.3, 0.55, 0], controlPoint: [0, 1.1, 0], colorHex: '#34d399', speed: 1.35, particleCount: 110, activeScenes: [2], spread: 0.16 },
        ],
        labels: [
          { id: 'lbl_ns', text: 'Bell (NS / CS)', position: [-1.75, 1.25, 0], colorHex: '#7dd3fc', activeScenes: [0, 1, 2] },
          { id: 'lbl_us', text: 'Food (US)', position: [0, -1.45, 0], colorHex: '#fbbf24', activeScenes: [0, 1, 2] },
          { id: 'lbl_cr', text: 'Response (UR / CR)', position: [1.75, 1.25, 0], colorHex: '#6ee7b7', activeScenes: [0, 1, 2] },
        ],
        scenes: [
          { index: 0, title: 'Before Conditioning', narrationCue: 'An unconditioned stimulus naturally triggers a reflex response.', keywords: ['before', 'unconditioned', 'reflex', 'natural'], activeObjectIds: ['uncond', 'response'], activeFlowIds: ['us_ur'], activeLabelIds: ['lbl_us', 'lbl_cr'], durationSec: 5.5 },
          { index: 1, title: 'Repeated Pairing', narrationCue: 'Pairing the neutral bell with food builds an associative pathway.', keywords: ['pairing', 'during', 'bell', 'neutral', 'repeat'], activeObjectIds: ['neutral', 'uncond', 'response'], activeFlowIds: ['pairing', 'us_ur'], activeLabelIds: ['lbl_ns', 'lbl_us', 'lbl_cr'], durationSec: 6.0 },
          { index: 2, title: 'Learned Association', narrationCue: 'Now the bell alone triggers the conditioned response.', keywords: ['after', 'learned', 'conditioned', 'alone', 'association'], activeObjectIds: ['neutral', 'response'], activeFlowIds: ['cs_cr'], activeLabelIds: ['lbl_ns', 'lbl_cr'], durationSec: 6.5 },
        ],
        finalSceneIndex: 2,
      },
      'procedural_model',
    )!;
  }

  // Generic dynamic concept-system diagram for ANY other educational topic
  const subject = extractExplanationSubject(rawText);
  return validateVisualPlan(
    {
      id: `plan_${Date.now().toString(36)}`,
      subject,
      domain: 'general',
      educationalLevel: 'intermediate',
      summary: `Conceptual particle overview showing inputs, core mechanism, and outcomes for ${subject}.`,
      objects: [
        { id: 'input_node', label: 'Input / Cause', role: 'driving factor', shape: 'node', position: [-1.85, 0, 0], scale: [0.85, 0.85, 0.85], colorHex: '#38bdf8', particleWeight: 1.0 },
        { id: 'core_sys', label: subject.slice(0, 32), role: 'core process', shape: 'torus', position: [0, 0, 0], scale: [1.0, 1.0, 1.0], rotation: [0.6, 0.2, 0], colorHex: '#6366f1', secondaryColorHex: '#93c5fd', particleWeight: 1.5, glow: 1.0 },
        { id: 'output_node', label: 'Outcome / Effect', role: 'resulting state', shape: 'node', position: [1.85, 0, 0], scale: [0.85, 0.85, 0.85], colorHex: '#34d399', particleWeight: 1.0 },
      ],
      flows: [
        { id: 'flow_in', label: 'Energy / Information', kind: 'stream', from: [-1.45, 0, 0], to: [-0.45, 0, 0], colorHex: '#38bdf8', speed: 1.2, particleCount: 95, activeScenes: [0, 1, 2], spread: 0.2 },
        { id: 'flow_out', label: 'Resulting Flow', kind: 'stream', from: [0.45, 0, 0], to: [1.45, 0, 0], colorHex: '#34d399', speed: 1.2, particleCount: 95, activeScenes: [1, 2], spread: 0.2 },
      ],
      labels: [
        { id: 'lbl_in', text: 'Input / Driver', position: [-1.85, 0.9, 0], colorHex: '#7dd3fc', activeScenes: [0, 2] },
        { id: 'lbl_core', text: subject.slice(0, 34), position: [0, 1.3, 0], colorHex: '#c4b5fd', activeScenes: [0, 1, 2] },
        { id: 'lbl_out', text: 'Outcome', position: [1.85, 0.9, 0], colorHex: '#6ee7b7', activeScenes: [1, 2] },
      ],
      scenes: [
        { index: 0, title: 'Driving Inputs', narrationCue: `First examine the primary inputs driving ${subject}.`, keywords: ['input', 'cause', 'start', 'begin'], activeObjectIds: ['input_node', 'core_sys'], activeFlowIds: ['flow_in'], activeLabelIds: ['lbl_in', 'lbl_core'], durationSec: 5.5 },
        { index: 1, title: 'Core Mechanism', narrationCue: `Inside ${subject}, interactions transform inputs into structured outcomes.`, keywords: ['process', 'mechanism', 'core', 'transform'], activeObjectIds: ['input_node', 'core_sys', 'output_node'], activeFlowIds: ['flow_in', 'flow_out'], activeLabelIds: ['lbl_core', 'lbl_out'], durationSec: 6.0 },
        { index: 2, title: 'Complete System', narrationCue: `Together these stages explain how ${subject} operates as a connected system.`, keywords: ['summary', 'complete', 'together', 'system'], activeObjectIds: ['input_node', 'core_sys', 'output_node'], activeFlowIds: ['flow_in', 'flow_out'], activeLabelIds: ['lbl_in', 'lbl_core', 'lbl_out'], durationSec: 6.5 },
      ],
      finalSceneIndex: 2,
    },
    'procedural_model',
  )!;
}
