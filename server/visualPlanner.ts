import { runChatCompletionWithTools } from './ai';
import { validateVisualPlan } from '../src/engine/visual/VisualSceneValidator';
import type { AIProviderId } from '../src/types/vision';
import type { EducationalLevel, VisualExplanationPlan } from '../src/engine/visual/types';

const VISUAL_PLANNER_SYSTEM_PROMPT = `You are VISION's Visual Explanation Scene Planner.
Generate ONLY a single valid JSON object matching the VisualExplanationPlan schema below.
Do NOT emit markdown code fences, prose, or JavaScript code.

Allowed shapes: "sphere","ellipsoid","leaf","stem","roots","sun","molecule","heart","chamber","nucleus","electron_cloud","orbit_ring","planet","plane","curve","axis","node","layer","box","torus","cone","cylinder","wave","cloud"
Allowed flow kinds: "stream","orbit","pulse","radiate","converge","oscillate","rise","fall","signal"
Allowed domains: "biology","physics","chemistry","mathematics","astronomy","geography","technology","computer_science","history","economics","psychology","general"

Coordinate rules:
- Keep all object, flow, and label positions inside [-3.5, 3.5] on X/Y and [-2.2, 2.2] on Z.
- Use 2 to 10 objects, 0 to 8 flows, 0 to 8 labels, and 3 to 7 clear educational scenes.
- Every scene must reference valid activeObjectIds, activeFlowIds, and activeLabelIds defined in the plan.
- Give each scene 3 to 6 concise lowercase narration keywords so spoken narration triggers scene transitions accurately.
- Include an honest accuracyNote whenever a model simplifies scale, quantum behavior, anatomy, or 4D spacetime.

Schema:
{
  "id": "plan_slug",
  "subject": "Topic title",
  "domain": "physics",
  "educationalLevel": "intermediate",
  "summary": "One crisp sentence summarizing the process.",
  "accuracyNote": "Optional scientific simplification caveat.",
  "objects": [{ "id": "obj1", "label": "Name", "role": "short role", "shape": "sphere", "position": [0,0,0], "scale": [1,1,1], "colorHex": "#38bdf8", "particleWeight": 1.0 }],
  "flows": [{ "id": "f1", "label": "Flow", "kind": "stream", "from": [-2,0,0], "to": [0,0,0], "colorHex": "#fde047", "speed": 1.1, "particleCount": 90, "activeScenes": [1] }],
  "labels": [{ "id": "l1", "text": "Short Label", "subtext": "Optional detail", "position": [0,1,0], "colorHex": "#7dd3fc", "activeScenes": [0,1] }],
  "scenes": [{ "index": 0, "title": "Scene title", "narrationCue": "Sentence matching explanation.", "keywords": ["word1","word2"], "activeObjectIds": ["obj1"], "activeFlowIds": [], "activeLabelIds": ["l1"], "cameraZoom": 1.0, "durationSec": 5.5 }],
  "finalSceneIndex": 2
}`;

function extractJsonObject(raw: string): unknown | null {
  const trimmed = raw.trim();
  const stripped = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    return JSON.parse(stripped);
  } catch {
    const start = stripped.indexOf('{');
    const end = stripped.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(stripped.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function generateVisualExplanationPlan(params: {
  topic: string;
  provider: AIProviderId;
  model: string;
  nvidiaBaseUrl?: string;
  educationalLevel?: EducationalLevel;
  signal?: AbortSignal;
}): Promise<
  | { ok: true; plan: VisualExplanationPlan }
  | { ok: false; error: string }
> {
  const level = params.educationalLevel ?? 'intermediate';
  try {
    const completion = await runChatCompletionWithTools({
      provider: params.provider,
      model: params.model,
      nvidiaBaseUrl: params.nvidiaBaseUrl,
      temperature: 0.35,
      maxTokens: 1800,
      tools: [],
      signal: params.signal,
      messages: [
        { role: 'system', content: VISUAL_PLANNER_SYSTEM_PROMPT },
        {
          role: 'user',
          content: `Create a validated VisualExplanationPlan JSON for the topic: "${params.topic}". Target level: ${level}.`,
        },
      ],
    });

    const rawText = typeof completion.content === 'string' ? completion.content : '';
    const parsedJson = extractJsonObject(rawText);
    if (!parsedJson) {
      return {
        ok: false,
        error: 'AI planner did not return valid JSON for this visual explanation.',
      };
    }

    const validated = validateVisualPlan(parsedJson, 'ai_planned');
    if (!validated) {
      return {
        ok: false,
        error: 'AI-generated visual plan failed schema validation.',
      };
    }

    return { ok: true, plan: validated };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message.slice(0, 220)
          : 'Unable to generate visual explanation plan.',
    };
  }
}
