import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  buildAdvancedSummaryPrompt,
  computeSummaryStats,
  countWords,
} from '../shared/platform.ts';
import type {
  ChatCitation,
  ChatMessage,
  DocumentAnalysisResult,
  DocumentChunk,
  MultiDocAnalysisResult,
  PromptArtifact,
  ResearchPaperAnalysisResult,
  StructuredSummaryOutput,
  SummaryConfig,
  SummaryStats,
  WritingAssistantResult,
  WritingToolMode,
} from '../shared/platform.ts';
import {
  chunkDocumentText,
  cleanSourceText,
  detectLanguageHeuristic,
  DocumentValidationError,
} from './docProcessor.ts';
import {
  buildCacheKey,
  createGeminiClient,
  EMBEDDING_MODEL,
  FALLBACK_GENERATION_MODEL,
  GENERATION_MODEL,
  generateWithFallback,
  getCachedResult,
  setCachedResult,
  withRetry,
} from './geminiClient.ts';

export {
  createGeminiClient,
  EMBEDDING_MODEL,
  FALLBACK_GENERATION_MODEL,
  GENERATION_MODEL,
  generateWithFallback,
  withRetry,
};

const HIERARCHICAL_WORD_THRESHOLD = 3800;

export function mapApiError(err: unknown): { status: number; message: string } {
  if (err instanceof DocumentValidationError) {
    return { status: err.statusCode, message: err.message };
  }
  const raw = err instanceof Error ? err.message : 'Unexpected server error.';
  if (
    raw.includes('GEMINI_API_KEY') ||
    raw.includes('API_KEY_INVALID') ||
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('403')
  ) {
    return {
      status: 403,
      message:
        'Gemini API key validation failed. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'API rate limit reached across available models. Please wait a moment and try again, or attach a billing-enabled API key in Settings > Secrets.',
    };
  }
  if (raw.includes('404') || raw.includes('NOT_FOUND')) {
    return {
      status: 502,
      message: 'The configured AI model is temporarily unavailable. Please try again.',
    };
  }
  return { status: 500, message: raw };
}

const SUMMARY_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    tldr: { type: Type.STRING },
    overview: { type: Type.STRING },
    sections: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          heading: { type: Type.STRING },
          points: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['heading', 'points'],
      },
    },
    conclusions: { type: Type.ARRAY, items: { type: Type.STRING } },
    recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
    keyMetrics: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          value: { type: Type.STRING },
        },
        required: ['label', 'value'],
      },
    },
    sourceExcerpts: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          claim: { type: Type.STRING },
          excerpt: { type: Type.STRING },
          reference: { type: Type.STRING },
        },
        required: ['claim', 'excerpt', 'reference'],
      },
    },
    detectedLanguage: { type: Type.STRING },
  },
  required: [
    'title',
    'tldr',
    'overview',
    'sections',
    'conclusions',
    'recommendations',
    'keyMetrics',
    'sourceExcerpts',
    'detectedLanguage',
  ],
};

function sanitizeStringArray(value: unknown, max = 16): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .slice(0, max)
    .map((s) => s.trim());
}

export async function runSmartSummarization(params: {
  text: string;
  config: SummaryConfig;
  skipCache?: boolean;
}): Promise<{
  summary: StructuredSummaryOutput;
  stats: SummaryStats;
  promptUsed: PromptArtifact;
}> {
  const cleanedText = cleanSourceText(params.text);
  const cacheKey = buildCacheKey('summarize', { text: cleanedText, config: params.config });
  if (!params.skipCache) {
    const cached = getCachedResult<{
      summary: StructuredSummaryOutput;
      stats: SummaryStats;
      promptUsed: PromptArtifact;
    }>(cacheKey);
    if (cached) return cached;
  }

  const ai = createGeminiClient();
  const sourceWords = countWords(cleanedText);
  const { systemInstruction, userPromptTemplate } = buildAdvancedSummaryPrompt(params.config);

  let effectiveInput = cleanedText;
  let pipelineMode: 'direct' | 'hierarchical' = 'direct';
  let chunkCount = 1;

  // Adaptive Hierarchical Summarization Pipeline for large documents
  if (sourceWords > HIERARCHICAL_WORD_THRESHOLD) {
    pipelineMode = 'hierarchical';
    const largeChunks = chunkDocumentText(cleanedText, 12000, 500);
    chunkCount = largeChunks.length;

    const sectionSummaries: string[] = [];
    for (let i = 0; i < largeChunks.length; i += 2) {
      const batch = largeChunks.slice(i, i + 2);
      const batchResults = await Promise.all(
        batch.map(async (chunk, offset) => {
          const idx = i + offset;
          const { response: chunkRes } = await generateWithFallback(ai, {
            contents: `Summarize Section ${idx + 1} (${chunk.pageLabel}) of a long document. Preserve ALL key numerical figures, dates, names, methodologies, findings, conclusions, and 1-2 short verbatim quotes with page/section references. Do not invent facts.\n\n<section>\n${chunk.text}\n</section>`,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          });
          return `### Section ${idx + 1} (${chunk.pageLabel})\n${chunkRes.text?.trim() ?? ''}`;
        })
      );
      sectionSummaries.push(...batchResults);
    }

    effectiveInput = sectionSummaries.join('\n\n');
  }

  const resolvedPrompt = userPromptTemplate.replace('{{DOCUMENT_TEXT}}', effectiveInput);

  const { response, modelUsed } = await generateWithFallback(ai, {
    contents: resolvedPrompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: SUMMARY_SCHEMA,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const rawJson = response.text?.trim();
  if (!rawJson) {
    throw new Error('The AI model returned an empty response. Please try again.');
  }

  const parsed = JSON.parse(rawJson) as Record<string, unknown>;
  const sections = Array.isArray(parsed.sections)
    ? parsed.sections
        .filter(
          (sec): sec is { heading: string; points: string[] } =>
            Boolean(sec) &&
            typeof (sec as { heading?: unknown }).heading === 'string' &&
            Array.isArray((sec as { points?: unknown }).points)
        )
        .map((sec) => ({
          heading: sec.heading.trim(),
          points: sanitizeStringArray(sec.points, 12),
        }))
        .filter((sec) => sec.points.length > 0)
    : [];

  const keyMetrics = Array.isArray(parsed.keyMetrics)
    ? parsed.keyMetrics
        .filter(
          (m): m is { label: string; value: string } =>
            Boolean(m) &&
            typeof (m as { label?: unknown }).label === 'string' &&
            typeof (m as { value?: unknown }).value === 'string'
        )
        .slice(0, 8)
        .map((m) => ({ label: m.label.trim(), value: m.value.trim() }))
    : [];

  const sourceExcerpts = Array.isArray(parsed.sourceExcerpts)
    ? parsed.sourceExcerpts
        .filter(
          (s): s is { claim: string; excerpt: string; reference: string } =>
            Boolean(s) &&
            typeof (s as { claim?: unknown }).claim === 'string' &&
            typeof (s as { excerpt?: unknown }).excerpt === 'string'
        )
        .slice(0, 5)
        .map((s) => ({
          claim: s.claim.trim(),
          excerpt: s.excerpt.trim(),
          reference:
            typeof s.reference === 'string' && s.reference.trim()
              ? s.reference.trim()
              : 'Source document',
        }))
    : [];

  const conclusions = sanitizeStringArray(parsed.conclusions, 8);
  const recommendations = sanitizeStringArray(parsed.recommendations, 8);
  const extractedKeyPointCount =
    sections.reduce((acc, s) => acc + s.points.length, 0) +
    conclusions.length +
    recommendations.length;

  const summary: StructuredSummaryOutput = {
    title:
      typeof parsed.title === 'string' && parsed.title.trim()
        ? parsed.title.trim()
        : 'Document Summary',
    tldr: typeof parsed.tldr === 'string' ? parsed.tldr.trim() : '',
    overview: typeof parsed.overview === 'string' ? parsed.overview.trim() : '',
    sections,
    conclusions,
    recommendations,
    keyMetrics,
    sourceExcerpts,
    detectedLanguage:
      typeof parsed.detectedLanguage === 'string' && parsed.detectedLanguage.trim()
        ? parsed.detectedLanguage.trim()
        : detectLanguageHeuristic(params.text),
    outputLanguage: params.config.outputLanguage || 'English',
    pipelineMode,
    chunkCount,
    extractedKeyPointCount,
  };

  const stats = computeSummaryStats(summary, sourceWords);
  const previewPrompt = userPromptTemplate.replace(
    '{{DOCUMENT_TEXT}}',
    effectiveInput.length > 480
      ? `${effectiveInput.slice(0, 480)}...\n[+${(effectiveInput.length - 480).toLocaleString()} more characters]`
      : effectiveInput
  );

  const result = {
    summary,
    stats,
    promptUsed: {
      model: modelUsed,
      systemInstruction,
      userPrompt: previewPrompt,
      pipelineNote:
        pipelineMode === 'hierarchical'
          ? `Hierarchical map-reduce pipeline across ${chunkCount} logical sections (${sourceWords.toLocaleString()} source words).`
          : `Single-pass structured synthesis (${sourceWords.toLocaleString()} source words).`,
    },
  };
  setCachedResult(cacheKey, result);
  return result;
}

export async function runTranslateSummary(params: {
  summary: StructuredSummaryOutput;
  targetLanguage: string;
}): Promise<StructuredSummaryOutput> {
  const cacheKey = buildCacheKey('translate', params);
  const cached = getCachedResult<StructuredSummaryOutput>(cacheKey);
  if (cached) return cached;

  const ai = createGeminiClient();
  const { response } = await generateWithFallback(ai, {
    contents: `Translate the following structured JSON summary into natural, publication-quality ${params.targetLanguage}. Preserve all exact numbers, dates, names, and factual meaning without inventing details. Keep \`sourceExcerpts.excerpt\` faithful (or include translation in brackets). Return valid JSON matching the exact schema.\n\n${JSON.stringify(params.summary)}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: SUMMARY_SCHEMA,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const parsed = JSON.parse(response.text?.trim() || '{}') as Partial<StructuredSummaryOutput>;
  const translated: StructuredSummaryOutput = {
    ...params.summary,
    title: parsed.title?.trim() || params.summary.title,
    tldr: parsed.tldr?.trim() || params.summary.tldr,
    overview: parsed.overview?.trim() || params.summary.overview,
    sections: Array.isArray(parsed.sections) && parsed.sections.length > 0 ? parsed.sections : params.summary.sections,
    conclusions: Array.isArray(parsed.conclusions) ? parsed.conclusions : params.summary.conclusions,
    recommendations: Array.isArray(parsed.recommendations)
      ? parsed.recommendations
      : params.summary.recommendations,
    keyMetrics: Array.isArray(parsed.keyMetrics) ? parsed.keyMetrics : params.summary.keyMetrics,
    sourceExcerpts: Array.isArray(parsed.sourceExcerpts)
      ? parsed.sourceExcerpts
      : params.summary.sourceExcerpts,
    outputLanguage: params.targetLanguage,
  };
  setCachedResult(cacheKey, translated);
  return translated;
}

export async function runDocumentAnalysis(params: {
  documentName: string;
  text: string;
}): Promise<DocumentAnalysisResult> {
  const cleanedText = cleanSourceText(params.text);
  const cacheKey = buildCacheKey('analyze', { name: params.documentName, text: cleanedText });
  const cached = getCachedResult<DocumentAnalysisResult>(cacheKey);
  if (cached) return cached;

  const ai = createGeminiClient();
  const excerpt = cleanedText.slice(0, 65000);

  const { response } = await generateWithFallback(ai, {
    contents: `Perform comprehensive structured intelligence extraction on the document below. Extract ONLY facts grounded in the text. Return empty arrays for categories not present in the document rather than fabricating items.\n\n<document name="${params.documentName}">\n${excerpt}\n</document>`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          detectedLanguage: { type: Type.STRING },
          keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
          mainTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
          keyStatistics: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                value: { type: Type.STRING },
              },
              required: ['label', 'value'],
            },
          },
          datesAndNames: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                entity: { type: Type.STRING },
                context: { type: Type.STRING },
              },
              required: ['entity', 'context'],
            },
          },
          definitions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                term: { type: Type.STRING },
                definition: { type: Type.STRING },
              },
              required: ['term', 'definition'],
            },
          },
          researchObjectives: { type: Type.ARRAY, items: { type: Type.STRING } },
          methodologies: { type: Type.ARRAY, items: { type: Type.STRING } },
          findings: { type: Type.ARRAY, items: { type: Type.STRING } },
          limitations: { type: Type.ARRAY, items: { type: Type.STRING } },
          recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'detectedLanguage',
          'keywords',
          'mainTopics',
          'keyStatistics',
          'datesAndNames',
          'definitions',
          'researchObjectives',
          'methodologies',
          'findings',
          'limitations',
          'recommendations',
        ],
      },
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const parsed = JSON.parse(response.text?.trim() || '{}') as Partial<DocumentAnalysisResult>;
  const result: DocumentAnalysisResult = {
    documentName: params.documentName,
    detectedLanguage: parsed.detectedLanguage || detectLanguageHeuristic(cleanedText),
    keywords: sanitizeStringArray(parsed.keywords, 18),
    mainTopics: sanitizeStringArray(parsed.mainTopics, 10),
    keyStatistics: Array.isArray(parsed.keyStatistics) ? parsed.keyStatistics.slice(0, 12) : [],
    datesAndNames: Array.isArray(parsed.datesAndNames) ? parsed.datesAndNames.slice(0, 12) : [],
    definitions: Array.isArray(parsed.definitions) ? parsed.definitions.slice(0, 10) : [],
    researchObjectives: sanitizeStringArray(parsed.researchObjectives, 8),
    methodologies: sanitizeStringArray(parsed.methodologies, 8),
    findings: sanitizeStringArray(parsed.findings, 10),
    limitations: sanitizeStringArray(parsed.limitations, 8),
    recommendations: sanitizeStringArray(parsed.recommendations, 8),
  };
  setCachedResult(cacheKey, result);
  return result;
}

export async function runResearchPaperAnalysis(params: {
  documentName: string;
  text: string;
}): Promise<ResearchPaperAnalysisResult> {
  const cleanedText = cleanSourceText(params.text);
  const cacheKey = buildCacheKey('research', { name: params.documentName, text: cleanedText });
  const cached = getCachedResult<ResearchPaperAnalysisResult>(cacheKey);
  if (cached) return cached;

  const ai = createGeminiClient();
  const excerpt = cleanedText.slice(0, 70000);

  const { response } = await generateWithFallback(ai, {
    contents: `Analyze this research paper or technical report as a senior academic reviewer. Extract every required academic section strictly from the document text. If a field (such as Authors or Dataset) is not stated in the document, explicitly write "Not explicitly stated in the provided document" instead of guessing.\n\n<paper name="${params.documentName}">\n${excerpt}\n</paper>`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          authors: { type: Type.ARRAY, items: { type: Type.STRING } },
          abstract: { type: Type.STRING },
          researchProblem: { type: Type.STRING },
          objectives: { type: Type.ARRAY, items: { type: Type.STRING } },
          methodology: { type: Type.STRING },
          dataset: { type: Type.STRING },
          results: { type: Type.ARRAY, items: { type: Type.STRING } },
          limitations: { type: Type.ARRAY, items: { type: Type.STRING } },
          futureScope: { type: Type.ARRAY, items: { type: Type.STRING } },
          supportingExcerpts: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                claim: { type: Type.STRING },
                excerpt: { type: Type.STRING },
                reference: { type: Type.STRING },
              },
              required: ['claim', 'excerpt', 'reference'],
            },
          },
        },
        required: [
          'title',
          'authors',
          'abstract',
          'researchProblem',
          'objectives',
          'methodology',
          'dataset',
          'results',
          'limitations',
          'futureScope',
          'supportingExcerpts',
        ],
      },
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const parsed = JSON.parse(response.text?.trim() || '{}') as Partial<ResearchPaperAnalysisResult>;
  const result: ResearchPaperAnalysisResult = {
    title: parsed.title?.trim() || params.documentName,
    authors: sanitizeStringArray(parsed.authors, 12),
    abstract: parsed.abstract?.trim() || 'Not explicitly stated in the provided document.',
    researchProblem:
      parsed.researchProblem?.trim() || 'Not explicitly stated in the provided document.',
    objectives: sanitizeStringArray(parsed.objectives, 8),
    methodology: parsed.methodology?.trim() || 'Not explicitly stated in the provided document.',
    dataset: parsed.dataset?.trim() || 'Not explicitly stated in the provided document.',
    results: sanitizeStringArray(parsed.results, 10),
    limitations: sanitizeStringArray(parsed.limitations, 8),
    futureScope: sanitizeStringArray(parsed.futureScope, 8),
    supportingExcerpts: Array.isArray(parsed.supportingExcerpts)
      ? parsed.supportingExcerpts.slice(0, 5)
      : [],
  };
  setCachedResult(cacheKey, result);
  return result;
}

export async function runMultiDocumentAnalysis(params: {
  documents: Array<{ name: string; text: string }>;
  focus?: string;
}): Promise<MultiDocAnalysisResult> {
  const cleanedDocs = params.documents.map((d) => ({
    name: d.name,
    text: cleanSourceText(d.text),
  }));
  const cacheKey = buildCacheKey('multi', { documents: cleanedDocs, focus: params.focus ?? '' });
  const cached = getCachedResult<MultiDocAnalysisResult>(cacheKey);
  if (cached) return cached;

  const ai = createGeminiClient();
  const perDocCap = Math.floor(60000 / Math.max(cleanedDocs.length, 2));
  const combinedInput = cleanedDocs
    .map(
      (doc, idx) =>
        `<document index="${idx + 1}" name="${doc.name}">\n${doc.text.slice(0, perDocCap)}\n</document>`
    )
    .join('\n\n');

  const focusNote = params.focus?.trim()
    ? `Special Comparative Focus: ${params.focus.trim()}`
    : 'Compare goals, empirical findings, methodologies, trade-offs, and recommendations.';

  const { response } = await generateWithFallback(ai, {
    contents: `Perform a rigorous multi-document comparative synthesis across the documents provided below. Clearly attribute positions by exact document name. Detect genuine contradictions or tensions between sources (if none exist, return an empty contradictions array). Never invent claims.\n${focusNote}\n\n${combinedInput}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          combinedSummary: { type: Type.STRING },
          commonFindings: { type: Type.ARRAY, items: { type: Type.STRING } },
          similarities: { type: Type.ARRAY, items: { type: Type.STRING } },
          differences: { type: Type.ARRAY, items: { type: Type.STRING } },
          contradictions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                topic: { type: Type.STRING },
                detail: { type: Type.STRING },
                sourcesInvolved: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['topic', 'detail', 'sourcesInvolved'],
            },
          },
          comparativeMatrix: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                dimension: { type: Type.STRING },
                entries: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      documentName: { type: Type.STRING },
                      position: { type: Type.STRING },
                    },
                    required: ['documentName', 'position'],
                  },
                },
              },
              required: ['dimension', 'entries'],
            },
          },
        },
        required: [
          'combinedSummary',
          'commonFindings',
          'similarities',
          'differences',
          'contradictions',
          'comparativeMatrix',
        ],
      },
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const parsed = JSON.parse(response.text?.trim() || '{}') as Partial<MultiDocAnalysisResult>;
  const result: MultiDocAnalysisResult = {
    documentNames: cleanedDocs.map((d) => d.name),
    combinedSummary: parsed.combinedSummary?.trim() || '',
    commonFindings: sanitizeStringArray(parsed.commonFindings, 10),
    similarities: sanitizeStringArray(parsed.similarities, 10),
    differences: sanitizeStringArray(parsed.differences, 10),
    contradictions: Array.isArray(parsed.contradictions) ? parsed.contradictions.slice(0, 8) : [],
    comparativeMatrix: Array.isArray(parsed.comparativeMatrix)
      ? parsed.comparativeMatrix.slice(0, 8)
      : [],
  };
  setCachedResult(cacheKey, result);
  return result;
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

function lexicalScore(query: string, chunkText: string): number {
  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);
  if (tokens.length === 0) return 0;
  const hay = chunkText.toLowerCase();
  let hits = 0;
  for (const tok of tokens) {
    if (hay.includes(tok)) hits += 1;
  }
  return hits / tokens.length;
}

export async function embedChunksIfNeeded(
  ai: GoogleGenAI,
  chunks: DocumentChunk[]
): Promise<boolean> {
  const missing = chunks.filter((c) => !c.embedding || c.embedding.length === 0).slice(0, 48);
  if (missing.length === 0) return false;

  let mutated = false;
  const batchSize = 16;
  for (let i = 0; i < missing.length; i += batchSize) {
    const batch = missing.slice(i, i + batchSize);
    try {
      const embedRes = await ai.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: batch.map((c) => c.text.slice(0, 2000)),
      });
      const vectors = embedRes.embeddings ?? [];
      for (let j = 0; j < batch.length; j += 1) {
        const vals = vectors[j]?.values;
        if (Array.isArray(vals) && vals.length > 0) {
          batch[j].embedding = vals;
          mutated = true;
        }
      }
    } catch {
      // If embedding quota/endpoint transiently fails, fall back cleanly to lexical scoring
      break;
    }
  }
  return mutated;
}

export async function runDocumentChatRAG(params: {
  documents: Array<{ name: string; chunks: DocumentChunk[] }>;
  question: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  outputLanguage?: string;
}): Promise<{
  answer: string;
  citations: ChatCitation[];
  grounded: boolean;
  retrievalMode: 'vector-rag' | 'lexical-rag';
  embeddingsUpdated: boolean;
}> {
  const ai = createGeminiClient();
  let embeddingsUpdated = false;

  const allChunks: Array<{ docName: string; chunk: DocumentChunk }> = [];
  for (const doc of params.documents) {
    const updated = await embedChunksIfNeeded(ai, doc.chunks);
    if (updated) embeddingsUpdated = true;
    for (const chunk of doc.chunks) {
      allChunks.push({ docName: doc.name, chunk });
    }
  }

  let queryVector: number[] | null = null;
  try {
    const qEmbed = await ai.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: [params.question],
    });
    const vals = qEmbed.embeddings?.[0]?.values;
    if (Array.isArray(vals) && vals.length > 0) {
      queryVector = vals;
    }
  } catch {
    queryVector = null;
  }

  const useVectors = Boolean(
    queryVector && allChunks.some((item) => item.chunk.embedding && item.chunk.embedding.length > 0)
  );

  const scored = allChunks
    .map((item) => {
      const vecScore =
        useVectors && queryVector && item.chunk.embedding
          ? cosineSimilarity(queryVector, item.chunk.embedding)
          : 0;
      const lex = lexicalScore(params.question, item.chunk.text);
      const combined = useVectors ? vecScore * 0.78 + lex * 0.22 : lex;
      return { ...item, score: combined };
    })
    .sort((a, b) => b.score - a.score);

  const topK = scored.slice(0, Math.min(6, scored.length));
  const contextBlock = topK
    .map(
      (item, idx) =>
        `[Source ${idx + 1} | Document: "${item.docName}" | Location: ${item.chunk.pageLabel}]\n${item.chunk.text}`
    )
    .join('\n\n');

  const recentHistory = params.history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n');

  const lang = params.outputLanguage || 'English';
  const { response } = await generateWithFallback(ai, {
    contents: [
      recentHistory ? `Recent Conversation:\n${recentHistory}\n` : '',
      `Retrieved Document Excerpts:\n${contextBlock}`,
      `\nUser Question: ${params.question}`,
    ]
      .filter(Boolean)
      .join('\n'),
    config: {
      systemInstruction: [
        'You are IntelliSummarize AI Document Chat. Answer factual questions strictly using the retrieved document excerpts provided.',
        'Conversational & Platform Meta-Questions:',
        '- If the user sends a greeting or asks what you do / how you work (for example: "Hi", "Hi what is your working", "How do you work?"), greet them warmly, briefly explain what IntelliSummarize AI does (summarizing documents, analyzing research papers, answering questions with verified source citations, comparing documents, and generating study materials), and invite them to ask about their loaded document(s). Set `grounded` to true and `citations` to [].',
        'Grounding & Anti-Hallucination Rules for All Other Questions:',
        '- If the answer is clearly supported by the excerpts, set `grounded` to true, provide a clear helpful answer, and include 1–3 verbatim supporting `citations` with exact `documentName`, `pageOrSection`, and short `excerpt`.',
        '- If the requested factual information is NOT present in the retrieved excerpts, set `grounded` to false, set `citations` to [], and state clearly: "The uploaded document does not contain information to answer this question." Never invent facts.',
        '- Preserve all exact numbers, dates, and names.',
        `- Write your answer in ${lang}.`,
      ].join('\n'),
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          answer: { type: Type.STRING },
          grounded: { type: Type.BOOLEAN },
          citations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                documentName: { type: Type.STRING },
                pageOrSection: { type: Type.STRING },
                excerpt: { type: Type.STRING },
              },
              required: ['documentName', 'pageOrSection', 'excerpt'],
            },
          },
        },
        required: ['answer', 'grounded', 'citations'],
      },
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const parsed = JSON.parse(response.text?.trim() || '{}') as {
    answer?: string;
    grounded?: boolean;
    citations?: ChatCitation[];
  };

  return {
    answer:
      parsed.answer?.trim() ||
      'The uploaded document does not contain enough information to answer this question.',
    grounded: Boolean(parsed.grounded),
    citations: Array.isArray(parsed.citations) ? parsed.citations.slice(0, 4) : [],
    retrievalMode: useVectors ? 'vector-rag' : 'lexical-rag',
    embeddingsUpdated,
  };
}

export async function runGeneralAssistantChat(params: {
  question: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  outputLanguage?: string;
}): Promise<{
  answer: string;
  citations: ChatCitation[];
  grounded: boolean;
  retrievalMode: 'general-ai';
}> {
  const ai = createGeminiClient();
  const recentHistory = params.history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n');

  const lang = params.outputLanguage || 'English';
  const promptText = [
    recentHistory ? `Recent Conversation:\n${recentHistory}\n` : '',
    `User Question: ${params.question}`,
  ]
    .filter(Boolean)
    .join('\n');

  const { response } = await generateWithFallback(ai, {
    contents: promptText,
    config: {
      systemInstruction: [
        'You are IntelliSummarize AI, an intelligent document analysis, summarization, research, and study assistant.',
        'If asked about your role or how you work, clearly explain your capabilities: AI text summarization (5 lengths, 6 styles, 10 languages), PDF/DOCX/OCR document intelligence, grounded Document Chat with source citations, research paper analysis, multi-document comparison, AI writing tools, and study mode (flashcards, quizzes, mind maps).',
        'Answer every user question accurately, clearly, and thoroughly.',
        'Double-check factual claims, math, dates, and definitions before responding. If you are uncertain about a private or real-time detail, say so clearly instead of guessing.',
        'Keep explanations well-structured and easy to read using short paragraphs or bullet points when helpful.',
        `Respond in ${lang}.`,
      ].join('\n'),
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const answer =
    response.text?.trim() ||
    'I could not generate a response for that question. Please try rephrasing it.';

  return {
    answer,
    citations: [],
    grounded: false,
    retrievalMode: 'general-ai',
  };
}

export async function runWritingAssistant(params: {
  mode: WritingToolMode;
  text: string;
  outputLanguage?: string;
  customInstructions?: string;
}): Promise<WritingAssistantResult> {
  const cleanedText = cleanSourceText(params.text);
  const cacheKey = buildCacheKey('write', {
    mode: params.mode,
    text: cleanedText,
    outputLanguage: params.outputLanguage || 'English',
    customInstructions: params.customInstructions?.trim() || '',
  });
  const cached = getCachedResult<WritingAssistantResult>(cacheKey);
  if (cached) return cached;

  const result = await executeWritingAssistant({
    ...params,
    text: cleanedText,
  });
  setCachedResult(cacheKey, result);
  return result;
}

async function executeWritingAssistant(params: {
  mode: WritingToolMode;
  text: string;
  outputLanguage?: string;
  customInstructions?: string;
}): Promise<WritingAssistantResult> {
  const ai = createGeminiClient();
  const excerpt = params.text.slice(0, 45000);
  const lang = params.outputLanguage || 'English';
  const extra = params.customInstructions?.trim()
    ? `Additional user instructions: ${params.customInstructions.trim()}`
    : '';

  if (params.mode === 'flashcards') {
    const { response: res } = await generateWithFallback(ai, {
      contents: `Generate 8 high-value study flashcards strictly grounded in the source material below. Write in ${lang}. ${extra}\n\n<source>\n${excerpt}\n</source>`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            flashcards: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  topic: { type: Type.STRING },
                  front: { type: Type.STRING },
                  back: { type: Type.STRING },
                },
                required: ['topic', 'front', 'back'],
              },
            },
          },
          required: ['title', 'flashcards'],
        },
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const parsed = JSON.parse(res.text?.trim() || '{}') as Partial<WritingAssistantResult>;
    return {
      mode: 'flashcards',
      title: parsed.title || 'Study Flashcards',
      flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards : [],
    };
  }

  if (params.mode === 'quiz') {
    const { response: res } = await generateWithFallback(ai, {
      contents: `Create a 6-question multiple-choice comprehension quiz strictly grounded in the source document. Each question must have 4 options, a zero-based \`correctIndex\` (0–3), and a brief factual explanation referencing the source. Write in ${lang}. ${extra}\n\n<source>\n${excerpt}\n</source>`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            quiz: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                },
                required: ['question', 'options', 'correctIndex', 'explanation'],
              },
            },
          },
          required: ['title', 'quiz'],
        },
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const parsed = JSON.parse(res.text?.trim() || '{}') as Partial<WritingAssistantResult>;
    return {
      mode: 'quiz',
      title: parsed.title || 'Document Comprehension Quiz',
      quiz: Array.isArray(parsed.quiz) ? parsed.quiz : [],
    };
  }

  if (params.mode === 'faqs') {
    const { response: res } = await generateWithFallback(ai, {
      contents: `Generate 6 frequently asked questions and concise, grounded answers strictly based on the source content below. Write in ${lang}. ${extra}\n\n<source>\n${excerpt}\n</source>`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            faqs: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  answer: { type: Type.STRING },
                },
                required: ['question', 'answer'],
              },
            },
          },
          required: ['title', 'faqs'],
        },
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const parsed = JSON.parse(res.text?.trim() || '{}') as Partial<WritingAssistantResult>;
    return {
      mode: 'faqs',
      title: parsed.title || 'Frequently Asked Questions',
      faqs: Array.isArray(parsed.faqs) ? parsed.faqs : [],
    };
  }

  if (params.mode === 'bullets') {
    const { response: res } = await generateWithFallback(ai, {
      contents: `Convert the source paragraphs into clear, crisp, well-ordered bullet points preserving all key facts and numbers. Write in ${lang}. ${extra}\n\n<source>\n${excerpt}\n</source>`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['title', 'bullets'],
        },
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const parsed = JSON.parse(res.text?.trim() || '{}') as Partial<WritingAssistantResult>;
    return {
      mode: 'bullets',
      title: parsed.title || 'Structured Bullet Points',
      bullets: sanitizeStringArray(parsed.bullets, 24),
    };
  }

  if (params.mode === 'mind-map') {
    const { response: res } = await generateWithFallback(ai, {
      contents: `Generate a structured, hierarchical Mind Map strictly grounded in the source document below. Identify the single central topic, 4 to 6 primary conceptual branches (each with a crisp 2–5 word label and a 1-sentence summary), and 2 to 4 sub-nodes per branch (each with a short 2–6 word label and a concise 1-sentence factual detail from the source). Write in ${lang}. ${extra}\n\n<source>\n${excerpt}\n</source>`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            centralTopic: { type: Type.STRING },
            summary: { type: Type.STRING },
            branches: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  children: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        label: { type: Type.STRING },
                        detail: { type: Type.STRING },
                      },
                      required: ['label', 'detail'],
                    },
                  },
                },
                required: ['label', 'summary', 'children'],
              },
            },
          },
          required: ['title', 'centralTopic', 'summary', 'branches'],
        },
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const parsed = JSON.parse(res.text?.trim() || '{}') as {
      title?: string;
      centralTopic?: string;
      summary?: string;
      branches?: Array<{
        label?: string;
        summary?: string;
        children?: Array<{ label?: string; detail?: string }>;
      }>;
    };
    const branches = Array.isArray(parsed.branches)
      ? parsed.branches
          .filter((b) => typeof b?.label === 'string' && b.label.trim().length > 0)
          .slice(0, 8)
          .map((b) => ({
            label: b.label!.trim(),
            summary: typeof b.summary === 'string' ? b.summary.trim() : '',
            children: Array.isArray(b.children)
              ? b.children
                  .filter((c) => typeof c?.label === 'string' && c.label.trim().length > 0)
                  .slice(0, 6)
                  .map((c) => ({
                    label: c.label!.trim(),
                    detail: typeof c.detail === 'string' ? c.detail.trim() : '',
                  }))
              : [],
          }))
      : [];

    return {
      mode: 'mind-map',
      title: parsed.title?.trim() || 'Interactive Concept Mind Map',
      mindMap: {
        centralTopic: parsed.centralTopic?.trim() || 'Document Overview',
        summary: parsed.summary?.trim() || '',
        branches,
      },
    };
  }

  if (params.mode === 'true-false') {
    const { response: res } = await generateWithFallback(ai, {
      contents: `Create 8 True/False comprehension statements strictly grounded in the source document. Provide boolean \`answer\` and a concise factual \`explanation\` referencing the source. Write in ${lang}. ${extra}\n\n<source>\n${excerpt}\n</source>`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            trueFalse: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  statement: { type: Type.STRING },
                  answer: { type: Type.BOOLEAN },
                  explanation: { type: Type.STRING },
                },
                required: ['statement', 'answer', 'explanation'],
              },
            },
          },
          required: ['title', 'trueFalse'],
        },
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const parsed = JSON.parse(res.text?.trim() || '{}') as Partial<WritingAssistantResult>;
    return {
      mode: 'true-false',
      title: parsed.title || 'True / False Practice Set',
      trueFalse: Array.isArray(parsed.trueFalse) ? parsed.trueFalse : [],
    };
  }

  if (params.mode === 'short-answer') {
    const { response: res } = await generateWithFallback(ai, {
      contents: `Generate 6 short-answer exam questions grounded strictly in the source document, each with a concise \`modelAnswer\` and 2–3 grading \`keyPoints\`. Write in ${lang}. ${extra}\n\n<source>\n${excerpt}\n</source>`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            shortAnswers: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  modelAnswer: { type: Type.STRING },
                  keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['question', 'modelAnswer', 'keyPoints'],
              },
            },
          },
          required: ['title', 'shortAnswers'],
        },
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const parsed = JSON.parse(res.text?.trim() || '{}') as Partial<WritingAssistantResult>;
    return {
      mode: 'short-answer',
      title: parsed.title || 'Short-Answer Study Questions',
      shortAnswers: Array.isArray(parsed.shortAnswers) ? parsed.shortAnswers : [],
    };
  }

  if (params.mode === 'definitions') {
    const { response: res } = await generateWithFallback(ai, {
      contents: `Extract 8–10 important domain terms and clear definitions strictly from the source document, including a short \`context\` note showing how the term is used in the document. Write in ${lang}. ${extra}\n\n<source>\n${excerpt}\n</source>`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            definitions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  term: { type: Type.STRING },
                  definition: { type: Type.STRING },
                  context: { type: Type.STRING },
                },
                required: ['term', 'definition', 'context'],
              },
            },
          },
          required: ['title', 'definitions'],
        },
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const parsed = JSON.parse(res.text?.trim() || '{}') as Partial<WritingAssistantResult>;
    return {
      mode: 'definitions',
      title: parsed.title || 'Key Definitions & Glossary',
      definitions: Array.isArray(parsed.definitions) ? parsed.definitions : [],
    };
  }

  const modeDirectives: Record<
    Exclude<
      WritingToolMode,
      'flashcards' | 'quiz' | 'faqs' | 'bullets' | 'mind-map' | 'true-false' | 'short-answer' | 'definitions'
    >,
    string
  > = {
    introduction:
      'Write a sharp, engaging, publication-ready introduction (2–3 paragraphs) framing the core subject, context, and thesis of this document.',
    conclusion:
      'Write a strong, cohesive conclusion (2 paragraphs) synthesizing the main findings, implications, and takeaways without introducing unsupported claims.',
    rewrite:
      'Rewrite the provided text to elevate clarity, sentence flow, and precision while preserving 100% of its factual meaning and data.',
    grammar:
      'Proofread and refine the text for grammar, punctuation, syntax, and conciseness while maintaining the author’s original voice and meaning.',
    simplify:
      'Rewrite the content in clear, accessible plain English (Grade 8–10 readability), breaking down dense jargon without losing factual accuracy.',
    'study-notes':
      'Produce structured, exam-ready study notes with clear topic headings, key concepts, definitions, and takeaways grounded strictly in the source.',
    email:
      'Draft a crisp, professional executive email (including a clear Subject line, opening summary, key bullet points, and clear call-to-action) grounded strictly in the document.',
    expand:
      'Expand and elaborate on the source text with clearer structural transitions, fuller explanations of the stated ideas, and concrete clarity without inventing unsupported external statistics.',
  };

  const directive = modeDirectives[params.mode];
  const { response: res } = await generateWithFallback(ai, {
    contents: `${directive}\nWrite in ${lang}. ${extra}\n\n<source>\n${excerpt}\n</source>`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          content: { type: Type.STRING },
        },
        required: ['title', 'content'],
      },
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const parsed = JSON.parse(res.text?.trim() || '{}') as Partial<WritingAssistantResult>;
  return {
    mode: params.mode,
    title: parsed.title || 'Generated Output',
    content: parsed.content?.trim() || '',
  };
}
