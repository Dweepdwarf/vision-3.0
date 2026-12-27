import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStructuredPlanForTopic,
  detectVisualControlCommand,
  extractExplanationSubject,
  shouldAutoVisualize,
  validateVisualPlan,
  NarrationSynchronizer,
} from './index';

test('Photosynthesis produces 7 scientifically ordered scenes with plant, sun, water, CO2, glucose, and oxygen', () => {
  const plan = buildStructuredPlanForTopic('VISION, explain photosynthesis');
  assert.equal(plan.domain, 'biology');
  assert.equal(plan.subject, 'Photosynthesis');
  assert.equal(plan.scenes.length, 7);
  assert.ok(plan.objects.some((o) => o.shape === 'leaf'));
  assert.ok(plan.objects.some((o) => o.shape === 'sun'));
  assert.ok(plan.flows.some((f) => f.id === 'sunlight_flow'));
  assert.ok(plan.flows.some((f) => f.id === 'water_flow'));
  assert.ok(plan.flows.some((f) => f.id === 'co2_flow'));
  assert.ok(plan.flows.some((f) => f.id === 'oxygen_flow'));
  assert.ok(plan.accuracyNote && plan.accuracyNote.includes('CO₂'));
});

test('Multi-domain explanations exist across Physics, Biology, Chemistry, Math, CS, Economics, Astronomy, and Psychology', () => {
  assert.equal(buildStructuredPlanForTopic('Explain gravity').domain, 'physics');
  assert.equal(buildStructuredPlanForTopic('Explain how the human heart pumps blood').domain, 'biology');
  assert.equal(buildStructuredPlanForTopic('Explain the structure of an atom').domain, 'chemistry');
  assert.equal(buildStructuredPlanForTopic('Explain the quadratic equation').domain, 'mathematics');
  assert.equal(buildStructuredPlanForTopic('Explain how neural networks learn').domain, 'computer_science');
  assert.equal(buildStructuredPlanForTopic('Explain supply and demand').domain, 'economics');
  assert.equal(buildStructuredPlanForTopic('Explain the solar system').domain, 'astronomy');
  assert.equal(buildStructuredPlanForTopic('Explain classical conditioning').domain, 'psychology');
});

test('Atom explanation automatically includes probability cloud accuracy note', () => {
  const plan = buildStructuredPlanForTopic('Explain atomic structure');
  assert.ok(plan.accuracyNote?.toLowerCase().includes('probability'));
});

test('Validator clamps extreme coordinates, strips script-like text, and rejects invalid shapes/plans', () => {
  const bad = validateVisualPlan({ subject: 'Empty', objects: [], scenes: [] });
  assert.equal(bad, null);

  const sanitized = validateVisualPlan({
    id: 'test_san',
    subject: 'Test <script>alert(1)</script>',
    domain: 'physics',
    summary: 'Safe check',
    objects: [
      {
        id: 'obj1',
        label: 'Node',
        role: 'core',
        shape: 'sphere',
        position: [999, -999, 50],
        scale: [50, 0.001, 1],
        colorHex: 'not-a-hex',
      },
    ],
    flows: [],
    labels: [
      {
        id: 'l1',
        text: 'Hello',
        position: [0, 0, 0],
        colorHex: '#38bdf8',
        activeScenes: [0],
      },
    ],
    scenes: [
      {
        index: 0,
        title: 'Start',
        narrationCue: 'Cue',
        keywords: ['test'],
        activeObjectIds: ['obj1'],
        activeFlowIds: [],
        activeLabelIds: ['l1'],
        durationSec: 500,
      },
    ],
  });

  assert.ok(sanitized);
  assert.ok(!sanitized!.subject.includes('<script'));
  assert.ok(sanitized!.objects[0].position[0] <= 5.5);
  assert.ok(sanitized!.objects[0].position[1] >= -5.5);
  assert.ok(sanitized!.objects[0].scale[0] <= 5.0);
  assert.ok(sanitized!.objects[0].scale[1] >= 0.05);
  assert.match(sanitized!.objects[0].colorHex, /^#[0-9a-fA-F]{6}$/);
  assert.ok(sanitized!.scenes[0].durationSec <= 22);
});

test('shouldAutoVisualize respects visual mode and avoids forcing animations on greetings', () => {
  assert.equal(shouldAutoVisualize('hi', 'auto'), false);
  assert.equal(shouldAutoVisualize('thanks!', 'auto'), false);
  assert.equal(shouldAutoVisualize('Explain photosynthesis', 'auto'), true);
  assert.equal(shouldAutoVisualize('Explain photosynthesis', 'voice_only'), false);
  assert.equal(shouldAutoVisualize('Explain photosynthesis', 'manual'), false);
  assert.equal(shouldAutoVisualize('Animate photosynthesis', 'manual'), true);
  assert.equal(shouldAutoVisualize('How does compound interest work?', 'always'), true);
});

test('Interactive visual control command detection covers stop, replay, speed, zoom, navigation, pause', () => {
  assert.equal(detectVisualControlCommand('Stop the animation and return to the sphere.').type, 'stop_restore');
  assert.equal(detectVisualControlCommand('return to the sphere').type, 'stop_restore');
  assert.equal(detectVisualControlCommand('show that again').type, 'replay');
  assert.equal(detectVisualControlCommand('slow it down').type, 'slow_down');
  assert.equal(detectVisualControlCommand('speed it up').type, 'speed_up');
  assert.equal(detectVisualControlCommand('zoom in').type, 'zoom_in');
  assert.equal(detectVisualControlCommand('zoom out').type, 'zoom_out');
  assert.equal(detectVisualControlCommand('next step').type, 'next_scene');
  assert.equal(detectVisualControlCommand('previous step').type, 'prev_scene');
  assert.equal(detectVisualControlCommand('pause animation').type, 'pause');
  assert.equal(detectVisualControlCommand('resume animation').type, 'resume');
});

test('NarrationSynchronizer matches spoken keywords and fences stale generations on cancel', () => {
  const plan = buildStructuredPlanForTopic('Explain photosynthesis');
  const sync = new NarrationSynchronizer();
  const gen = sync.attachPlan(plan);
  assert.equal(sync.getCurrentScene(), 0);
  const matched = sync.matchSpokenText('Water travels upward from the roots through the xylem.');
  assert.equal(matched, 2);
  assert.equal(sync.getCurrentScene(), 2);
  sync.cancel();
  assert.notEqual(sync.getGeneration(), gen);
  assert.equal(sync.matchSpokenText('Oxygen is released into the air.'), null);
});

test('extractExplanationSubject cleans prompt prefixes cleanly', () => {
  assert.equal(extractExplanationSubject('VISION, explain how gravity works?'), 'Gravity');
  assert.equal(extractExplanationSubject('Can you visualize the solar system'), 'Solar system');
});
