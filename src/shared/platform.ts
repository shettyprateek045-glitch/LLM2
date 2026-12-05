export type SummaryLength =
  | 'very-short'
  | 'short'
  | 'medium'
  | 'detailed'
  | 'comprehensive';

export type SummaryStyle =
  | 'bullet'
  | 'paragraph'
  | 'executive'
  | 'academic'
  | 'simple'
  | 'technical';

export type SummaryTone =
  | 'neutral'
  | 'professional'
  | 'executive'
  | 'academic'
  | 'friendly'
  | 'persuasive';

export type TargetAudience =
  | 'general'
  | 'students'
  | 'researchers'
  | 'executives'
  | 'engineers'
  | 'policy';

export type WritingToolMode =
  | 'introduction'
  | 'conclusion'
  | 'rewrite'
  | 'grammar'
  | 'simplify'
  | 'bullets'
  | 'study-notes'
  | 'faqs'
  | 'flashcards'
  | 'quiz'
  | 'mind-map'
  | 'true-false'
  | 'short-answer'
  | 'definitions'
  | 'email'
  | 'expand';

export interface DocumentChunk {
  index: number;
  pageLabel: string;
  text: string;
  embedding?: number[];
}

export interface DocumentRecord {
  id: string;
  ownerId: string;
  name: string;
  fileType: string;
  sizeBytes: number;
  pageCount: number;
  wordCount: number;
  charCount: number;
  detectedLanguage: string;
  ocrApplied: boolean;
  text: string;
  chunks: DocumentChunk[];
  createdAt: string;
  updatedAt: string;
}

export interface DocumentSummaryMeta {
  id: string;
  name: string;
  fileType: string;
  sizeBytes: number;
  pageCount: number;
  wordCount: number;
  charCount: number;
  detectedLanguage: string;
  ocrApplied: boolean;
  previewText: string;
  createdAt: string;
}

export interface SummarySection {
  heading: string;
  points: string[];
}

export interface ExtractedMetric {
  label: string;
  value: string;
}

export interface SourceExcerpt {
  claim: string;
  excerpt: string;
  reference: string;
}

export interface SummaryConfig {
  length: SummaryLength;
  style: SummaryStyle;
  tone: SummaryTone;
  audience: TargetAudience;
  outputLanguage: string;
  customInstructions: string;
  priorityTopics: string;
  excludedTopics: string;
}

export interface StructuredSummaryOutput {
  title: string;
  tldr: string;
  overview: string;
  sections: SummarySection[];
  conclusions: string[];
  recommendations: string[];
  keyMetrics: ExtractedMetric[];
  sourceExcerpts: SourceExcerpt[];
  detectedLanguage: string;
  outputLanguage: string;
  pipelineMode: 'direct' | 'hierarchical';
  chunkCount: number;
  extractedKeyPointCount: number;
}

export interface SummaryStats {
  sourceWords: number;
  summaryWords: number;
  sourceReadMinutes: number;
  summaryReadMinutes: number;
  timeSavedMinutes: number;
  reductionPercent: number;
  keyPointsCount: number;
}

export interface PromptArtifact {
  model: string;
  systemInstruction: string;
  userPrompt: string;
  pipelineNote: string;
}

export interface SummaryRecord {
  id: string;
  ownerId: string;
  documentId?: string;
  documentName: string;
  sourceText: string;
  config: SummaryConfig;
  summary: StructuredSummaryOutput;
  stats: SummaryStats;
  promptUsed: PromptArtifact;
  durationMs: number;
  createdAt: string;
}

export interface DocumentAnalysisResult {
  documentName: string;
  detectedLanguage: string;
  keywords: string[];
  mainTopics: string[];
  keyStatistics: ExtractedMetric[];
  datesAndNames: Array<{ entity: string; context: string }>;
  definitions: Array<{ term: string; definition: string }>;
  researchObjectives: string[];
  methodologies: string[];
  findings: string[];
  limitations: string[];
  recommendations: string[];
}

export interface ResearchPaperAnalysisResult {
  title: string;
  authors: string[];
  abstract: string;
  researchProblem: string;
  objectives: string[];
  methodology: string;
  dataset: string;
  results: string[];
  limitations: string[];
  futureScope: string[];
  supportingExcerpts: SourceExcerpt[];
}

export interface MultiDocAnalysisResult {
  documentNames: string[];
  combinedSummary: string;
  commonFindings: string[];
  similarities: string[];
  differences: string[];
  contradictions: Array<{
    topic: string;
    detail: string;
    sourcesInvolved: string[];
  }>;
  comparativeMatrix: Array<{
    dimension: string;
    entries: Array<{ documentName: string; position: string }>;
  }>;
}

export interface ChatCitation {
  documentName: string;
  pageOrSection: string;
  excerpt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: ChatCitation[];
  grounded?: boolean;
  retrievalMode?: 'vector-rag' | 'lexical-rag' | 'general-ai';
  createdAt: string;
}

export interface FlashcardItem {
  front: string;
  back: string;
  topic: string;
}

export interface QuizQuestionItem {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface MindMapSubNode {
  label: string;
  detail?: string;
}

export interface MindMapBranch {
  label: string;
  summary: string;
  children: MindMapSubNode[];
}

export interface MindMapData {
  centralTopic: string;
  summary: string;
  branches: MindMapBranch[];
}

export interface TrueFalseItem {
  statement: string;
  answer: boolean;
  explanation: string;
}

export interface ShortAnswerItem {
  question: string;
  modelAnswer: string;
  keyPoints: string[];
}

export interface DefinitionItem {
  term: string;
  definition: string;
  context: string;
}

export interface WritingAssistantResult {
  mode: WritingToolMode;
  title: string;
  content?: string;
  bullets?: string[];
  faqs?: FaqItem[];
  flashcards?: FlashcardItem[];
  quiz?: QuizQuestionItem[];
  mindMap?: MindMapData;
  trueFalse?: TrueFalseItem[];
  shortAnswers?: ShortAnswerItem[];
  definitions?: DefinitionItem[];
}

export interface PromptTemplate {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  config: SummaryConfig;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  emailVerified?: boolean;
  plan?: 'free' | 'pro' | 'enterprise';
  createdAt: string;
}

export interface WorkspaceAnalytics {
  totalDocuments: number;
  totalSummaries: number;
  totalTemplates: number;
  totalSourceWordsProcessed: number;
  averageCompressionPercent: number;
  totalMinutesSaved: number;
  totalKeyPointsExtracted: number;
}

export const SUMMARY_LENGTH_OPTIONS: ReadonlyArray<{
  value: SummaryLength;
  label: string;
  targetWords: string;
  directive: string;
}> = [
  {
    value: 'very-short',
    label: 'Very Short',
    targetWords: '35–60 words',
    directive:
      'Ultra-compact synthesis (35–60 words total). Overview must be 1–2 crisp sentences. Include 1 section with exactly 2–3 essential bullets.',
  },
  {
    value: 'short',
    label: 'Short',
    targetWords: '80–130 words',
    directive:
      'Concise summary (80–130 words total). Overview must be 2–3 sentences. Include 1 section with 3–4 focused key points.',
  },
  {
    value: 'medium',
    label: 'Medium',
    targetWords: '160–240 words',
    directive:
      'Balanced summary (160–240 words total). Overview must be 1 well-developed paragraph (4–5 sentences). Include 2 sections with 5–7 key points.',
  },
  {
    value: 'detailed',
    label: 'Detailed',
    targetWords: '300–450 words',
    directive:
      'Thorough summary (300–450 words total). Overview must be 2 structured paragraphs. Include 2–3 sections with 8–11 key points preserving data, context, and caveats.',
  },
  {
    value: 'comprehensive',
    label: 'Comprehensive',
    targetWords: '500–750 words',
    directive:
      'In-depth full-coverage synthesis (500–750 words total). Overview must be 2–3 rich paragraphs. Include 3–5 sections covering every major theme, evidence chain, limitation, and conclusion.',
  },
];

export const SUMMARY_STYLE_OPTIONS: ReadonlyArray<{
  value: SummaryStyle;
  label: string;
  description: string;
  directive: string;
}> = [
  {
    value: 'executive',
    label: 'Executive',
    description: 'Decision-oriented brief highlighting outcomes, impact, and risks.',
    directive:
      'Write as an executive briefing: prioritize bottom-line conclusions, strategic trade-offs, operational metrics, and actionable recommendations.',
  },
  {
    value: 'bullet',
    label: 'Bullet-Point',
    description: 'Fast-scanning grouped bullet hierarchy with bold lead-ins.',
    directive:
      'Prioritize crisp, scannable thematic bullet groups where each bullet opens with the core idea and avoids narrative padding.',
  },
  {
    value: 'paragraph',
    label: 'Paragraph',
    description: 'Cohesive narrative prose suitable for articles and reports.',
    directive:
      'Emphasize smooth, well-connected narrative paragraphs in the overview while keeping section points concise and complementary.',
  },
  {
    value: 'academic',
    label: 'Academic',
    description: 'Objective scholarly synthesis of thesis, method, and evidence.',
    directive:
      'Use neutral scholarly language emphasizing research thesis, methodology, empirical evidence, stated limitations, and theoretical significance.',
  },
  {
    value: 'simple',
    label: 'Simple Language',
    description: 'Plain-English explanation free of unnecessary jargon.',
    directive:
      'Use clear, everyday plain language. Explain any necessary technical terms briefly so a first-time reader understands every point effortlessly.',
  },
  {
    value: 'technical',
    label: 'Technical',
    description: 'Preserves architecture, parameters, formulas, and specs.',
    directive:
      'Retain exact technical terminology, system architectures, quantitative benchmarks, tolerances, and engineering constraints without oversimplifying.',
  },
];

export const SUMMARY_TONE_OPTIONS: ReadonlyArray<{
  value: SummaryTone;
  label: string;
}> = [
  { value: 'neutral', label: 'Neutral & Objective' },
  { value: 'professional', label: 'Professional' },
  { value: 'executive', label: 'Direct & Executive' },
  { value: 'academic', label: 'Analytical & Scholarly' },
  { value: 'friendly', label: 'Accessible & Clear' },
  { value: 'persuasive', label: 'Outcome-Focused' },
];

export const TARGET_AUDIENCE_OPTIONS: ReadonlyArray<{
  value: TargetAudience;
  label: string;
}> = [
  { value: 'general', label: 'General Readers' },
  { value: 'students', label: 'Students & Learners' },
  { value: 'researchers', label: 'Researchers & Analysts' },
  { value: 'executives', label: 'Executives & Managers' },
  { value: 'engineers', label: 'Engineers & Developers' },
  { value: 'policy', label: 'Policy & Legal Reviewers' },
];

export const OUTPUT_LANGUAGE_OPTIONS: ReadonlyArray<string> = [
  'English',
  'Spanish',
  'French',
  'German',
  'Hindi',
  'Portuguese',
  'Japanese',
  'Mandarin Chinese',
  'Arabic',
  'Korean',
];

export const WRITING_TOOLS: ReadonlyArray<{
  id: WritingToolMode;
  label: string;
  description: string;
}> = [
  {
    id: 'introduction',
    label: 'Generate Introduction',
    description: 'Craft a compelling opening framing context and thesis.',
  },
  {
    id: 'conclusion',
    label: 'Generate Conclusion',
    description: 'Synthesize core arguments into a decisive closing.',
  },
  {
    id: 'rewrite',
    label: 'Rewrite Text',
    description: 'Improve clarity, flow, and impact while preserving meaning.',
  },
  {
    id: 'grammar',
    label: 'Improve Grammar',
    description: 'Fix grammar, punctuation, and awkward phrasing cleanly.',
  },
  {
    id: 'simplify',
    label: 'Simplify Complex Content',
    description: 'Translate dense passages into clear plain language.',
  },
  {
    id: 'bullets',
    label: 'Convert to Bullet Points',
    description: 'Transform long paragraphs into scannable structured bullets.',
  },
  {
    id: 'study-notes',
    label: 'Generate Study Notes',
    description: 'Structured review sheet with key concepts and definitions.',
  },
  {
    id: 'faqs',
    label: 'Generate FAQs',
    description: 'Anticipate key reader questions with grounded answers.',
  },
  {
    id: 'flashcards',
    label: 'Create Flashcards',
    description: 'Interactive front/back study cards for active recall.',
  },
  {
    id: 'quiz',
    label: 'Generate Quiz Questions',
    description: 'Multiple-choice comprehension quiz with explanations.',
  },
  {
    id: 'mind-map',
    label: 'Generate Mind Map',
    description: 'Interactive hierarchical visual concept map with branches.',
  },
  {
    id: 'email',
    label: 'Professional Email',
    description: 'Draft a clear executive or client email grounded in the document.',
  },
  {
    id: 'expand',
    label: 'Expand Content',
    description: 'Elaborate key points with richer structured explanation.',
  },
];

export const DEFAULT_SUMMARY_CONFIG: SummaryConfig = {
  length: 'medium',
  style: 'executive',
  tone: 'professional',
  audience: 'general',
  outputLanguage: 'English',
  customInstructions: '',
  priorityTopics: '',
  excludedTopics: '',
};

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function estimateReadMinutes(words: number): number {
  if (words <= 0) return 0;
  return Math.max(1, Math.round(words / 225));
}

export function countStructuredSummaryWords(summary: StructuredSummaryOutput): number {
  const pieces = [
    summary.title,
    summary.tldr,
    summary.overview,
    ...summary.sections.flatMap((s) => [s.heading, ...s.points]),
    ...summary.conclusions,
    ...summary.recommendations,
  ];
  return countWords(pieces.join(' '));
}

export function computeSummaryStats(
  summary: StructuredSummaryOutput,
  sourceWords: number
): SummaryStats {
  const safeSource = Math.max(sourceWords, 1);
  const summaryWords = countStructuredSummaryWords(summary);
  const sourceReadMinutes = estimateReadMinutes(safeSource);
  const summaryReadMinutes = estimateReadMinutes(summaryWords);
  const reductionPercent = Math.max(
    0,
    Math.min(99, Math.round(((safeSource - summaryWords) / safeSource) * 100))
  );
  const keyPointsCount =
    summary.sections.reduce((acc, sec) => acc + sec.points.length, 0) +
    summary.conclusions.length +
    summary.recommendations.length;

  return {
    sourceWords: safeSource,
    summaryWords,
    sourceReadMinutes,
    summaryReadMinutes,
    timeSavedMinutes: Math.max(0, sourceReadMinutes - summaryReadMinutes),
    reductionPercent,
    keyPointsCount,
  };
}

export function buildAdvancedSummaryPrompt(config: SummaryConfig): {
  systemInstruction: string;
  userPromptTemplate: string;
} {
  const lengthSpec =
    SUMMARY_LENGTH_OPTIONS.find((item) => item.value === config.length) ??
    SUMMARY_LENGTH_OPTIONS[2];
  const styleSpec =
    SUMMARY_STYLE_OPTIONS.find((item) => item.value === config.style) ??
    SUMMARY_STYLE_OPTIONS[0];
  const toneSpec =
    SUMMARY_TONE_OPTIONS.find((item) => item.value === config.tone) ??
    SUMMARY_TONE_OPTIONS[1];
  const audienceSpec =
    TARGET_AUDIENCE_OPTIONS.find((item) => item.value === config.audience) ??
    TARGET_AUDIENCE_OPTIONS[0];

  const lines = [
    'You are IntelliSummarize AI, a high-precision document intelligence and summarization engine.',
    '',
    'Hallucination Prevention & Grounding Rules (STRICT):',
    '- Base every single claim strictly on facts stated in the provided source document. Never invent statistics, citations, dates, names, or external claims.',
    '- Preserve exact numerical values, dates, percentages, and proper nouns verbatim from the source.',
    '- Clearly distinguish direct document facts from analytical synthesis; if a topic is absent from the source, omit it rather than speculating.',
    '- Populate `sourceExcerpts` with 2–4 short verbatim supporting quotes from the document paired with the claim they substantiate and page/section reference (e.g., "Page 2" or "Section: Results").',
    '- Write clean prose without meta-filler like "This document discusses..." or "In conclusion, the text says...".',
    '',
    `Summary Length (${lengthSpec.label} — ${lengthSpec.targetWords}):`,
    `- ${lengthSpec.directive}`,
    '',
    `Summarization Style (${styleSpec.label}):`,
    `- ${styleSpec.directive}`,
    '',
    `Tone & Target Audience:`,
    `- Tone: ${toneSpec.label}`,
    `- Audience: ${audienceSpec.label}`,
    '',
    `Multilingual Output:`,
    `- Auto-detect the source document language and record it in \`detectedLanguage\`.`,
    `- Write the entire summary output in ${config.outputLanguage || 'English'} with natural idioms and formatting for that language.`,
  ];

  if (config.priorityTopics.trim()) {
    lines.push('');
    lines.push(`Priority Topics to Emphasize: ${config.priorityTopics.trim()}`);
  }
  if (config.excludedTopics.trim()) {
    lines.push(`Topics to Exclude or De-emphasize: ${config.excludedTopics.trim()}`);
  }
  if (config.customInstructions.trim()) {
    lines.push(`Custom User Instructions: ${config.customInstructions.trim()}`);
  }

  const userPromptTemplate = [
    'Analyze and summarize the document delimited below according to the system instructions, returning valid JSON matching the required schema.',
    '',
    '<source_document>',
    '{{DOCUMENT_TEXT}}',
    '</source_document>',
  ].join('\n');

  return {
    systemInstruction: lines.join('\n'),
    userPromptTemplate,
  };
}

export function summaryRecordToMarkdown(record: SummaryRecord): string {
  const { summary, stats } = record;
  const lines: string[] = [];
  lines.push(`# ${summary.title}`);
  lines.push('');
  lines.push(
    `*Source: ${record.documentName} | Language: ${summary.detectedLanguage} -> ${summary.outputLanguage} | ${stats.sourceWords.toLocaleString()} -> ${stats.summaryWords.toLocaleString()} words (${stats.reductionPercent}% reduction)*`
  );
  lines.push('');
  if (summary.tldr) {
    lines.push(`**Executive Takeaway:** ${summary.tldr}`);
    lines.push('');
  }
  lines.push('## Overview');
  lines.push('');
  lines.push(summary.overview);
  lines.push('');

  for (const section of summary.sections) {
    lines.push(`## ${section.heading}`);
    lines.push('');
    for (const point of section.points) {
      lines.push(`- ${point}`);
    }
    lines.push('');
  }

  if (summary.conclusions.length > 0) {
    lines.push('## Main Conclusions');
    lines.push('');
    for (const item of summary.conclusions) {
      lines.push(`- ${item}`);
    }
    lines.push('');
  }

  if (summary.recommendations.length > 0) {
    lines.push('## Recommendations');
    lines.push('');
    for (const item of summary.recommendations) {
      lines.push(`- ${item}`);
    }
    lines.push('');
  }

  if (summary.keyMetrics.length > 0) {
    lines.push('## Key Figures & Benchmarks');
    lines.push('');
    for (const metric of summary.keyMetrics) {
      lines.push(`- **${metric.label}:** ${metric.value}`);
    }
    lines.push('');
  }

  if (summary.sourceExcerpts.length > 0) {
    lines.push('## Verified Source Excerpts');
    lines.push('');
    for (const src of summary.sourceExcerpts) {
      lines.push(`- **${src.claim}** (${src.reference}): "${src.excerpt}"`);
    }
    lines.push('');
  }

  return lines.join('\n').trim();
}

export function summaryRecordToPlainText(record: SummaryRecord): string {
  const { summary, stats } = record;
  const lines: string[] = [
    summary.title.toUpperCase(),
    `Source: ${record.documentName} | ${stats.sourceWords.toLocaleString()} -> ${stats.summaryWords.toLocaleString()} words (${stats.reductionPercent}% shorter)`,
    '',
    `EXECUTIVE TAKEAWAY: ${summary.tldr}`,
    '',
    'OVERVIEW',
    summary.overview,
    '',
  ];

  for (const section of summary.sections) {
    lines.push(section.heading.toUpperCase());
    for (const pt of section.points) {
      lines.push(`  * ${pt}`);
    }
    lines.push('');
  }

  if (summary.conclusions.length > 0) {
    lines.push('MAIN CONCLUSIONS');
    for (const item of summary.conclusions) {
      lines.push(`  * ${item}`);
    }
    lines.push('');
  }

  if (summary.recommendations.length > 0) {
    lines.push('RECOMMENDATIONS');
    for (const item of summary.recommendations) {
      lines.push(`  * ${item}`);
    }
    lines.push('');
  }

  if (summary.keyMetrics.length > 0) {
    lines.push('KEY FIGURES');
    for (const m of summary.keyMetrics) {
      lines.push(`  - ${m.label}: ${m.value}`);
    }
    lines.push('');
  }

  return lines.join('\n').trim();
}
