import { runChatCompletion } from './ai';
import { fetchAndExtractPage, fetchMultiplePages, searchWebMulti } from './browser';
import type {
  AIProviderId,
  AISearchResult,
  DeepResearchReport,
  DeepResearchSubtopic,
  PageAskAction,
  PageAskResult,
  SearchSourceItem,
  SearchVertical,
} from '../src/types/vision';

interface AIOptions {
  provider: AIProviderId;
  fallbackProvider: AIProviderId | null;
  model: string;
  nvidiaBaseUrl?: string;
  language?: string;
  signal?: AbortSignal;
}

function getLangInstruction(language?: string): string {
  if (language === 'hi') return 'Write all natural-language text in Hindi.';
  if (language === 'en-IN') {
    return 'Write naturally in clear English (or match Hinglish if the user asks in Hinglish).';
  }
  return 'Write in clear, concise English.';
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    const parsed = JSON.parse(candidate);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        const parsed = JSON.parse(candidate.slice(start, end + 1));
        return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function toStringArray(val: unknown, max = 10): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim())
    .slice(0, max);
}

function toNumberArray(val: unknown, validIds: Set<number>): number[] {
  if (!Array.isArray(val)) return [];
  return Array.from(
    new Set(
      val
        .map((v) => Number(v))
        .filter((n) => Number.isInteger(n) && validIds.has(n)),
    ),
  );
}

export async function runAISearch(
  params: {
    query: string;
    vertical?: SearchVertical;
    followUpInstruction?: string;
    priorContext?: string;
  } & AIOptions,
): Promise<AISearchResult> {
  const vertical = params.vertical ?? 'all';
  const searchData = await searchWebMulti(params.query, vertical, params.signal);

  const topForReading = searchData.results.slice(0, 5);
  const fetchedMap = await fetchMultiplePages(
    topForReading.map((r) => r.url),
    3,
    params.signal,
  );

  const enrichedSources: SearchSourceItem[] = searchData.results.map((item) => {
    const fetched = fetchedMap.get(item.url);
    if (!fetched) return item;
    if (fetched.ok) {
      return {
        ...item,
        title: item.title || fetched.page.title,
        publishedDate: item.publishedDate || fetched.page.publishedDate,
        sourceName: item.sourceName || fetched.page.sourceName,
        accessible: true,
      };
    }
    return {
      ...item,
      accessible: false,
      accessError: fetched.error,
    };
  });

  if (enrichedSources.length === 0) {
    return {
      query: params.query,
      vertical,
      searchProvider: searchData.searchProvider,
      providerLabel: searchData.providerLabel,
      answer:
        'No live web results were returned for this query. I will not fabricate facts or sources. Try refining the query or checking your search API configuration.',
      keyFindings: [],
      sources: [],
      importantDates: [],
      disagreements: [],
      uncertainPoints: ['No accessible web sources were retrieved for this query.'],
      relatedQuestions: [],
      aiProvider: params.provider,
      aiModel: params.model,
      generatedAt: new Date().toISOString(),
      note: searchData.note,
    };
  }

  const evidenceBlock = enrichedSources
    .slice(0, 8)
    .map((s) => {
      const fetched = fetchedMap.get(s.url);
      const excerpt =
        fetched && fetched.ok
          ? fetched.page.textContent.slice(0, 1800)
          : '(Full page could not be fetched; snippet only.)';
      const dateLine = s.publishedDate ? `Published/Date: ${s.publishedDate}` : 'Published/Date: Not stated';
      return `[${s.id}] ${s.title}\nURL: ${s.url}\nSource: ${s.sourceName ?? 'Unknown'}\n${dateLine}\nAccess: ${s.accessible ? 'READABLE' : s.accessible === false ? `SNIPPET ONLY (${s.accessError ?? 'unavailable'})` : 'SNIPPET ONLY'}\nSnippet: ${s.snippet}\nExcerpt: ${excerpt}`;
    })
    .join('\n\n---\n\n');

  const priorBlock = params.priorContext
    ? `\nPrevious research session context:\n${params.priorContext.slice(0, 1500)}\n`
    : '';
  const extraTask = params.followUpInstruction
    ? `\nSpecific instruction: ${params.followUpInstruction}\n`
    : '';

  const systemPrompt = `You are VISION, a grounded AI Search intelligence assistant.
Rules:
1. Rely ONLY on the retrieved sources listed below. NEVER fabricate URLs, quotes, dates, numbers, or facts.
2. Cite claims inline using bracketed source IDs like [1] or [2].
3. Clearly distinguish verified information supported by readable sources from uncertain claims or snippet-only sources.
4. Identify any disagreements or contradictions across sources.
5. Note publication dates ONLY when explicitly present in the source data.
6. ${getLangInstruction(params.language)}
7. Return STRICT JSON only (no markdown outside JSON) with this schema:
{
  "answer": "Concise, well-structured grounded answer with [n] citations.",
  "keyFindings": ["Finding 1 [1]", "Finding 2 [2]"],
  "importantDates": ["YYYY-MM-DD or date label: fact [n]"],
  "disagreements": ["Where sources conflict or differ [1][2]"],
  "uncertainPoints": ["Claims needing verification or based only on snippets"],
  "relatedQuestions": ["Follow-up question 1?", "Follow-up question 2?", "Follow-up question 3?"]
}`;

  const userPrompt = `User search query: "${params.query}" (vertical: ${vertical})${extraTask}${priorBlock}\n\nRetrieved sources:\n${evidenceBlock}`;

  const aiRes = await runChatCompletion({
    provider: params.provider,
    fallbackProvider: params.fallbackProvider,
    model: params.model,
    nvidiaBaseUrl: params.nvidiaBaseUrl,
    temperature: 0.25,
    maxTokens: 1600,
    signal: params.signal,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  });

  const parsed = extractJsonObject(aiRes.content);

  return {
    query: params.query,
    vertical,
    searchProvider: searchData.searchProvider,
    providerLabel: searchData.providerLabel,
    answer:
      typeof parsed?.answer === 'string' && parsed.answer.trim()
        ? parsed.answer.trim()
        : aiRes.content.trim() || 'Unable to generate an answer from the retrieved sources.',
    keyFindings: toStringArray(parsed?.keyFindings, 8),
    sources: enrichedSources,
    importantDates: toStringArray(parsed?.importantDates, 8),
    disagreements: toStringArray(parsed?.disagreements, 6),
    uncertainPoints: toStringArray(parsed?.uncertainPoints, 6),
    relatedQuestions: toStringArray(parsed?.relatedQuestions, 5),
    aiProvider: aiRes.provider,
    aiModel: aiRes.model,
    generatedAt: new Date().toISOString(),
    note: searchData.note,
  };
}

const ACTION_PROMPTS: Record<PageAskAction, string> = {
  summarize: 'Summarise this page concisely, covering its core purpose and main takeaways.',
  simplify: 'Explain this article simply in plain, accessible language without losing accuracy.',
  facts: 'Extract all important verifiable facts, names, dates, entities, and claims from the page.',
  arguments: 'Identify the author/page main arguments, supporting evidence, and underlying assumptions.',
  statistics: 'Extract every statistic, percentage, number, metric, and quantitative figure stated on the page (do not invent any).',
  compare: 'Compare the claims and framing of this page against the other source/context provided, highlighting agreements and differences.',
  credibility: 'Assess the credibility of this page based only on its observable text: sourcing quality, specificity, bias/promotional language, publication date presence, and claims that need independent verification.',
  paragraph: 'Explain the selected/specified paragraph or excerpt clearly and concisely in context of the page.',
  custom: 'Answer the user question accurately using only the accessible page content.',
};

export async function askAboutPage(
  params: {
    action: PageAskAction;
    question?: string;
    selectedParagraph?: string;
    pageUrl: string;
    pageTitle?: string;
    pageText?: string;
    compareContext?: string;
  } & AIOptions,
): Promise<PageAskResult> {
  const questionText = (params.question?.trim() || ACTION_PROMPTS[params.action]).trim();
  let finalUrl = params.pageUrl;
  let finalTitle = params.pageTitle || params.pageUrl;
  let content = params.pageText?.trim() ?? '';
  let publishedDate: string | undefined;
  let limitationReason: string | undefined;

  if (!content && finalUrl && finalUrl !== 'about:vision') {
    try {
      const fetched = await fetchAndExtractPage(finalUrl, params.signal);
      finalUrl = fetched.finalUrl;
      finalTitle = fetched.title || finalTitle;
      publishedDate = fetched.publishedDate;
      content = fetched.textContent.trim();
      if (fetched.status >= 400) {
        limitationReason = `The site returned HTTP ${fetched.status} when accessed server-side.`;
      } else if (content.length < 40) {
        limitationReason =
          'The page returned minimal readable text (it may require JavaScript rendering, authentication, or anti-bot verification).';
      }
    } catch (err) {
      limitationReason =
        err instanceof Error
          ? `Could not access page content: ${err.message}`
          : 'Could not access page content.';
    }
  } else if (!finalUrl || finalUrl === 'about:vision') {
    limitationReason = 'No webpage is currently open in the active browser tab.';
  }

  if (content.length < 40 && !params.selectedParagraph?.trim()) {
    return {
      action: params.action,
      question: questionText,
      url: finalUrl,
      title: finalTitle,
      accessible: false,
      limitationReason:
        limitationReason || 'This page does not expose enough readable text to analyze accurately.',
      answer: `I cannot analyze this page accurately because its content is not accessible (${limitationReason || 'no readable text returned'}). I will not invent details about it. In the desktop Chromium build (npm run desktop), rendered DOM text can be read directly once loaded.`,
      keyPoints: [],
      generatedAt: new Date().toISOString(),
    };
  }

  const systemPrompt = `You are VISION, a grounded webpage analyst.
Rules:
1. Base your answer STRICTLY on the actual page content (and provided comparison context, if any).
2. If the requested information is not present in the page content, state that explicitly.
3. Never invent statistics, quotes, authors, or dates.
4. ${getLangInstruction(params.language)}
5. Return STRICT JSON only:
{
  "answer": "Clear grounded response.",
  "keyPoints": ["Concise point 1", "Concise point 2"]
}`;

  const compareBlock = params.compareContext
    ? `\n\nAdditional comparison source/context:\n${params.compareContext.slice(0, 3500)}`
    : '';
  const paragraphBlock = params.selectedParagraph?.trim()
    ? `\n\nSpecific paragraph to explain:\n${params.selectedParagraph.trim().slice(0, 2500)}`
    : '';

  const userPrompt = `Task: ${ACTION_PROMPTS[params.action]}
User request: ${questionText}
Page title: ${finalTitle}
URL: ${finalUrl}
${publishedDate ? `Publication date detected: ${publishedDate}` : 'Publication date: Not detected'}${paragraphBlock}${compareBlock}

Accessible page text:
${content.slice(0, 8500)}`;

  const aiRes = await runChatCompletion({
    provider: params.provider,
    fallbackProvider: params.fallbackProvider,
    model: params.model,
    nvidiaBaseUrl: params.nvidiaBaseUrl,
    temperature: 0.2,
    maxTokens: 1500,
    signal: params.signal,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  });

  const parsed = extractJsonObject(aiRes.content);

  return {
    action: params.action,
    question: questionText,
    url: finalUrl,
    title: finalTitle,
    accessible: true,
    answer:
      typeof parsed?.answer === 'string' && parsed.answer.trim()
        ? parsed.answer.trim()
        : aiRes.content.trim(),
    keyPoints: toStringArray(parsed?.keyPoints, 8),
    aiProvider: aiRes.provider,
    aiModel: aiRes.model,
    generatedAt: new Date().toISOString(),
  };
}

export type ResearchEventCallback = (event: Record<string, unknown>) => void;

export async function runDeepResearch(
  params: {
    objective: string;
    priorContext?: string;
    onEvent: ResearchEventCallback;
  } & AIOptions,
): Promise<DeepResearchReport> {
  const { objective, onEvent, signal } = params;

  onEvent({ type: 'phase', status: 'planning', message: 'Breaking research objective into subtopics...' });

  let plannedSubtopics: DeepResearchSubtopic[] = [];
  try {
    const planRes = await runChatCompletion({
      provider: params.provider,
      fallbackProvider: params.fallbackProvider,
      model: params.model,
      nvidiaBaseUrl: params.nvidiaBaseUrl,
      temperature: 0.2,
      maxTokens: 600,
      signal,
      messages: [
        {
          role: 'system',
          content: `Break the user's research objective into 3 or 4 focused, distinct web search subtopics. Return STRICT JSON only: {"subtopics":[{"title":"Short label","query":"focused search query"}]}`,
        },
        {
          role: 'user',
          content: `Research objective: ${objective}${params.priorContext ? `\nPrior context: ${params.priorContext.slice(0, 800)}` : ''}`,
        },
      ],
    });
    const parsedPlan = extractJsonObject(planRes.content);
    const rawSubs = Array.isArray(parsedPlan?.subtopics) ? parsedPlan.subtopics : [];
    plannedSubtopics = rawSubs
      .filter(
        (s): s is { title: string; query: string } =>
          Boolean(s && typeof s === 'object' && typeof (s as Record<string, unknown>).title === 'string' && typeof (s as Record<string, unknown>).query === 'string'),
      )
      .slice(0, 4)
      .map((s, idx) => ({
        id: `sub-${idx + 1}`,
        title: s.title.trim().slice(0, 80),
        query: s.query.trim().slice(0, 140),
        status: 'pending' as const,
        sourceCount: 0,
      }));
  } catch (err) {
    if (signal?.aborted) throw err;
  }

  if (plannedSubtopics.length === 0) {
    plannedSubtopics = [
      { id: 'sub-1', title: 'Core overview', query: objective, status: 'pending', sourceCount: 0 },
      { id: 'sub-2', title: 'Recent developments', query: `${objective} latest developments`, status: 'pending', sourceCount: 0 },
      { id: 'sub-3', title: 'Comparisons & evidence', query: `${objective} analysis comparison evidence`, status: 'pending', sourceCount: 0 },
    ];
  }

  onEvent({ type: 'subtopics', subtopics: plannedSubtopics });

  const allSourcesByUrl = new Map<string, SearchSourceItem>();
  const subtopicUrls = new Map<string, string[]>();
  let usedSearchProvider: DeepResearchReport['searchProvider'] = 'duckduckgo_wiki';
  let usedProviderLabel = 'Live Web Index (DuckDuckGo / Wikipedia)';

  for (const sub of plannedSubtopics) {
    if (signal?.aborted) throw new Error('Research cancelled by user.');
    sub.status = 'searching';
    onEvent({
      type: 'subtopic_update',
      subtopic: sub,
      phaseMessage: `Searching: ${sub.title}...`,
    });

    try {
      const searchRes = await searchWebMulti(sub.query, 'all', signal);
      usedSearchProvider = searchRes.searchProvider;
      usedProviderLabel = searchRes.providerLabel;
      const urlsForSub: string[] = [];
      for (const item of searchRes.results.slice(0, 4)) {
        if (!allSourcesByUrl.has(item.url)) {
          const numbered: SearchSourceItem = {
            ...item,
            id: allSourcesByUrl.size + 1,
          };
          allSourcesByUrl.set(item.url, numbered);
          onEvent({ type: 'source', source: numbered });
        }
        urlsForSub.push(item.url);
      }
      subtopicUrls.set(sub.id, urlsForSub);
      sub.sourceCount = urlsForSub.length;
      sub.status = 'reading';
      onEvent({
        type: 'subtopic_update',
        subtopic: sub,
        phaseMessage: `Found ${urlsForSub.length} candidate sources for "${sub.title}".`,
      });
    } catch (err) {
      if (signal?.aborted) throw err;
      sub.status = 'error';
      onEvent({ type: 'subtopic_update', subtopic: sub });
    }
  }

  const uniqueSources = Array.from(allSourcesByUrl.values()).slice(0, 10);
  const urlsToRead = uniqueSources.slice(0, 7).map((s) => s.url);

  onEvent({
    type: 'phase',
    status: 'reading',
    message: `Reading ${urlsToRead.length} accessible source pages...`,
  });

  const fetchedPages = await fetchMultiplePages(urlsToRead, 3, signal);
  if (signal?.aborted) throw new Error('Research cancelled by user.');

  const enrichedSources: SearchSourceItem[] = uniqueSources.map((s) => {
    const f = fetchedPages.get(s.url);
    if (!f) return s;
    if (f.ok) {
      return {
        ...s,
        title: s.title || f.page.title,
        publishedDate: s.publishedDate || f.page.publishedDate,
        sourceName: s.sourceName || f.page.sourceName,
        accessible: true,
      };
    }
    return {
      ...s,
      accessible: false,
      accessError: f.error,
    };
  });

  for (const sub of plannedSubtopics) {
    if (sub.status !== 'error') {
      sub.status = 'done';
      onEvent({ type: 'subtopic_update', subtopic: sub });
    }
  }

  onEvent({
    type: 'phase',
    status: 'synthesizing',
    message: 'Comparing findings, checking contradictions, and writing report...',
  });

  const validSourceIds = new Set(enrichedSources.map((s) => s.id));
  const corpus = enrichedSources
    .map((s) => {
      const f = fetchedPages.get(s.url);
      const body = f && f.ok ? f.page.textContent.slice(0, 2000) : '(Snippet only — page could not be fetched.)';
      return `[${s.id}] ${s.title}\nURL: ${s.url}\nSource: ${s.sourceName ?? 'Unknown'}\nPublished: ${s.publishedDate ?? 'Not stated'}\nAccess: ${s.accessible ? 'READABLE' : `UNAVAILABLE (${s.accessError ?? 'not fetched'})`}\nSnippet: ${s.snippet}\nContent: ${body}`;
    })
    .join('\n\n===\n\n');

  const subtopicOutline = plannedSubtopics
    .map((s) => `- ${s.title}: sources [${(subtopicUrls.get(s.id) ?? []).map((u) => allSourcesByUrl.get(u)?.id).filter(Boolean).join(', ')}]`)
    .join('\n');

  const aiRes = await runChatCompletion({
    provider: params.provider,
    fallbackProvider: params.fallbackProvider,
    model: params.model,
    nvidiaBaseUrl: params.nvidiaBaseUrl,
    temperature: 0.25,
    maxTokens: 2200,
    signal,
    messages: [
      {
        role: 'system',
        content: `You are VISION conducting Deep Research.
Rules:
1. Synthesize ONLY from the real sources retrieved below. NEVER fabricate URLs, facts, dates, or quotes.
2. Cite using [n] matching the exact source IDs provided.
3. Explicitly note contradictions, disagreements, and missing evidence (including topics where pages were unavailable).
4. ${getLangInstruction(params.language)}
5. Return STRICT JSON only:
{
  "summary": "Executive synthesis paragraph with [n] citations.",
  "subtopics": [{"title":"Subtopic title","findings":"Detailed grounded findings with [n] citations.","sourceIds":[1,2]}],
  "keyFindings": ["Key finding 1 [1]", "..."],
  "contradictions": ["Any contradiction/disagreement between sources [1][2]"],
  "missingEvidence": ["What could not be confirmed from accessible sources"],
  "importantDates": ["Date: event [n]"],
  "relatedQuestions": ["Next research question 1?", "..."]
}`,
      },
      {
        role: 'user',
        content: `Objective: ${objective}\n\nSubtopics searched:\n${subtopicOutline}\n\nRetrieved sources:\n${corpus || '(No sources retrieved.)'}`,
      },
    ],
  });

  const parsed = extractJsonObject(aiRes.content);
  const parsedSubtopics = Array.isArray(parsed?.subtopics)
    ? (parsed.subtopics as Array<Record<string, unknown>>)
        .filter((s) => typeof s.title === 'string' && typeof s.findings === 'string')
        .map((s) => ({
          title: (s.title as string).trim(),
          findings: (s.findings as string).trim(),
          sourceIds: toNumberArray(s.sourceIds, validSourceIds),
        }))
    : [];

  const report: DeepResearchReport = {
    objective,
    summary:
      typeof parsed?.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : aiRes.content.trim() || 'No synthesis could be produced.',
    subtopics: parsedSubtopics,
    keyFindings: toStringArray(parsed?.keyFindings, 10),
    contradictions: toStringArray(parsed?.contradictions, 6),
    missingEvidence: toStringArray(parsed?.missingEvidence, 6),
    importantDates: toStringArray(parsed?.importantDates, 8),
    relatedQuestions: toStringArray(parsed?.relatedQuestions, 5),
    sources: enrichedSources,
    searchProvider: usedSearchProvider,
    providerLabel: usedProviderLabel,
    aiProvider: aiRes.provider,
    aiModel: aiRes.model,
    generatedAt: new Date().toISOString(),
  };

  onEvent({ type: 'report', report });
  return report;
}
