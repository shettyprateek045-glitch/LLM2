import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Loader2,
  PenLine,
  RotateCcw,
} from 'lucide-react';
import { SAMPLE_DOCUMENTS } from '../../data/samples.ts';
import { MindMapViewer } from '../MindMapViewer.tsx';
import { exportGenericDocx, exportGenericText } from '../../lib/exporters.ts';
import { generateWritingOutput } from '../../lib/platformApi.ts';
import {
  countWords,
  OUTPUT_LANGUAGE_OPTIONS,
  WRITING_TOOLS,
} from '../../shared/platform.ts';
import type {
  DocumentSummaryMeta,
  WritingAssistantResult,
  WritingToolMode,
} from '../../shared/platform.ts';

interface WritingAssistantViewProps {
  documents: DocumentSummaryMeta[];
  activeSourceText: string;
}

const WRITING_TONE_OPTIONS = [
  'Match Source',
  'Formal & Academic',
  'Executive & Direct',
  'Friendly & Clear',
  'Persuasive & Impactful',
  'Technical & Concise',
] as const;

export function WritingAssistantView({
  documents,
  activeSourceText,
}: WritingAssistantViewProps) {
  const [mode, setMode] = useState<WritingToolMode>('study-notes');
  const [selectedDocId, setSelectedDocId] = useState('');
  const [sourceText, setSourceText] = useState(activeSourceText);
  const [outputLanguage, setOutputLanguage] = useState('English');
  const [tone, setTone] = useState<(typeof WRITING_TONE_OPTIONS)[number]>('Match Source');
  const [customInstructions, setCustomInstructions] = useState('');
  const [result, setResult] = useState<WritingAssistantResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Interactive Flashcard & Quiz state
  const [flippedCards, setFlippedCards] = useState<Record<number, boolean>>({});
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});

  const effectiveText = selectedDocId ? '' : sourceText || activeSourceText;

  const handleGenerate = async () => {
    setIsLoading(true);
    setError(null);
    setFlippedCards({});
    setQuizAnswers({});
    try {
      const combinedInstructions = [
        tone !== 'Match Source' ? `Target tone: ${tone}.` : '',
        customInstructions.trim(),
      ]
        .filter(Boolean)
        .join(' ');
      const data = await generateWritingOutput({
        mode,
        documentId: selectedDocId || undefined,
        text: selectedDocId ? undefined : effectiveText,
        outputLanguage,
        customInstructions: combinedInstructions || undefined,
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate output.');
    } finally {
      setIsLoading(false);
    }
  };

  const resultToPlainText = (res: WritingAssistantResult): string => {
    if (res.content) return res.content;
    if (res.bullets) return res.bullets.map((b) => `- ${b}`).join('\n');
    if (res.faqs) {
      return res.faqs.map((f, i) => `Q${i + 1}: ${f.question}\nA: ${f.answer}`).join('\n\n');
    }
    if (res.flashcards) {
      return res.flashcards
        .map((c, i) => `Card ${i + 1} (${c.topic})\nFront: ${c.front}\nBack: ${c.back}`)
        .join('\n\n');
    }
    if (res.quiz) {
      return res.quiz
        .map(
          (q, i) =>
            `${i + 1}. ${q.question}\n${q.options.map((o, idx) => `  ${String.fromCharCode(65 + idx)}) ${o}`).join('\n')}\nAnswer: ${q.options[q.correctIndex] ?? ''}\nExplanation: ${q.explanation}`
        )
        .join('\n\n');
    }
    if (res.mindMap) {
      const lines: string[] = [
        `# ${res.mindMap.centralTopic}`,
        res.mindMap.summary,
        '',
      ];
      for (const branch of res.mindMap.branches) {
        lines.push(`## ${branch.label}`);
        if (branch.summary) lines.push(branch.summary);
        for (const child of branch.children) {
          lines.push(`- ${child.label}${child.detail ? `: ${child.detail}` : ''}`);
        }
        lines.push('');
      }
      return lines.join('\n').trim();
    }
    return '';
  };

  const handleCopy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(`${result.title}\n\n${resultToPlainText(result)}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const quizScore =
    result?.quiz
      ? result.quiz.reduce(
          (acc, q, idx) => acc + (quizAnswers[idx] === q.correctIndex ? 1 : 0),
          0
        )
      : 0;

  return (
    <div className="space-y-6">
      <div className="space-y-1 border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100">
          AI Writing & Study Assistant
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Transform source documents into introductions, conclusions, rewrites, simplified prose,
          study notes, FAQs, interactive flashcards, comprehension quizzes, and visual mind maps.
        </p>
      </div>

      {/* 10 Tool Modes Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {WRITING_TOOLS.map((tool) => {
          const active = mode === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => setMode(tool.id)}
              className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                active
                  ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/40'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <p
                className={`text-xs font-semibold ${
                  active
                    ? 'text-blue-700 dark:text-blue-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {tool.label}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                {tool.description}
              </p>
            </button>
          );
        })}
      </div>

      {/* Input & Output Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Source Panel */}
        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Source Material
            </h2>
            {!selectedDocId && !effectiveText && (
              <button
                type="button"
                onClick={() => setSourceText(SAMPLE_DOCUMENTS[2].content)}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Load sample article
              </button>
            )}
          </div>

          <select
            aria-label="Choose source document"
            value={selectedDocId}
            onChange={(e) => setSelectedDocId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          >
            <option value="">Use text below</option>
            {documents.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.name} ({doc.wordCount.toLocaleString()} words)
              </option>
            ))}
          </select>

          {!selectedDocId && (
            <textarea
              rows={8}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              placeholder="Paste paragraphs, notes, or article text to transform..."
              className="flex-1 w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 px-3.5 py-3 text-sm text-slate-800 dark:text-slate-200 focus:border-blue-600 focus:outline-none"
            />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="write-lang"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Output Language
              </label>
              <select
                id="write-lang"
                value={outputLanguage}
                onChange={(e) => setOutputLanguage(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              >
                {OUTPUT_LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label
                htmlFor="write-tone"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Target Tone
              </label>
              <select
                id="write-tone"
                value={tone}
                onChange={(e) =>
                  setTone(e.target.value as (typeof WRITING_TONE_OPTIONS)[number])
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              >
                {WRITING_TONE_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="write-extra"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Optional Guidance
            </label>
            <input
              id="write-extra"
              type="text"
              value={customInstructions}
              onChange={(e) => setCustomInstructions(e.target.value)}
              placeholder="e.g., Undergraduate exam level, highlight key dates"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={isLoading || (!selectedDocId && countWords(effectiveText) < 10)}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Generating...</span>
              </>
            ) : (
              <>
                <PenLine className="h-4 w-4" aria-hidden="true" />
                <span>
                  Run {WRITING_TOOLS.find((t) => t.id === mode)?.label ?? 'Tool'}
                </span>
              </>
            )}
          </button>
        </section>

        {/* Generated Result Panel */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {result ? result.title : 'Generated Output'}
            </h2>
            {result && !isLoading && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportGenericText(result.title, resultToPlainText(result), 'pdf')
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void exportGenericDocx(result.title, resultToPlainText(result))
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>DOCX</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            {isLoading ? (
              <div className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin text-blue-700 dark:text-blue-400" />
                <span>Generating grounded content from your source material...</span>
              </div>
            ) : error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-4 text-xs text-red-800 dark:text-red-300"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            ) : !result ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed max-w-md">
                Pick any of the writing, study, or visual mind-map tools above, provide source text
                or select a saved document, and click Run to generate tailored output.
              </p>
            ) : result.mindMap ? (
              <MindMapViewer data={result.mindMap} />
            ) : result.flashcards && result.flashcards.length > 0 ? (
              <div className="space-y-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Click any card to flip between question and answer ({result.flashcards.length}{' '}
                  cards).
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {result.flashcards.map((card, idx) => {
                    const flipped = Boolean(flippedCards[idx]);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setFlippedCards((prev) => ({ ...prev, [idx]: !prev[idx] }))
                        }
                        className={`rounded-xl border p-4 text-left transition-colors cursor-pointer min-h-[132px] flex flex-col justify-between ${
                          flipped
                            ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/40'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {card.topic} · {flipped ? 'Answer' : 'Prompt'}
                        </p>
                        <p className="mt-2 text-sm text-slate-900 dark:text-slate-100 leading-relaxed">
                          {flipped ? card.back : card.front}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : result.quiz && result.quiz.length > 0 ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 text-xs">
                  <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    Score: {quizScore} / {result.quiz.length} answered correctly
                  </span>
                  {Object.keys(quizAnswers).length > 0 && (
                    <button
                      type="button"
                      onClick={() => setQuizAnswers({})}
                      className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset Quiz</span>
                    </button>
                  )}
                </div>

                <div className="space-y-5">
                  {result.quiz.map((q, qIdx) => {
                    const chosen = quizAnswers[qIdx];
                    const answered = chosen !== undefined;
                    return (
                      <div
                        key={qIdx}
                        className="space-y-2.5 border-b border-slate-100 dark:border-slate-800 pb-4 last:border-b-0"
                      >
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {qIdx + 1}. {q.question}
                        </p>
                        <div className="space-y-1.5">
                          {q.options.map((opt, oIdx) => {
                            const isSelected = chosen === oIdx;
                            const isCorrect = oIdx === q.correctIndex;
                            let styleClass =
                              'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 hover:border-blue-500';
                            if (answered) {
                              if (isCorrect) {
                                styleClass =
                                  'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                              } else if (isSelected && !isCorrect) {
                                styleClass =
                                  'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200';
                              }
                            }
                            return (
                              <button
                                key={oIdx}
                                type="button"
                                onClick={() =>
                                  setQuizAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                                }
                                className={`w-full rounded-lg border px-3.5 py-2 text-left text-xs transition-colors cursor-pointer ${styleClass}`}
                              >
                                <span className="font-mono font-semibold mr-2">
                                  {String.fromCharCode(65 + oIdx)}.
                                </span>
                                <span>{opt}</span>
                              </button>
                            );
                          })}
                        </div>
                        {answered && (
                          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed pt-1">
                            <strong className="text-slate-900 dark:text-slate-100">
                              {chosen === q.correctIndex ? 'Correct:' : 'Explanation:'}
                            </strong>{' '}
                            {q.explanation}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : result.faqs && result.faqs.length > 0 ? (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {result.faqs.map((faq, idx) => (
                  <div key={idx} className="py-3.5 first:pt-0 space-y-1">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {faq.question}
                    </h3>
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {faq.answer}
                    </p>
                  </div>
                ))}
              </div>
            ) : result.bullets && result.bullets.length > 0 ? (
              <ul className="space-y-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {result.bullets.map((b, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="mt-2 h-1.5 w-1.5 rounded-full bg-blue-600 shrink-0" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="text-sm leading-[1.75] text-slate-700 dark:text-slate-300 whitespace-pre-wrap max-w-[68ch]">
                {result.content}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
