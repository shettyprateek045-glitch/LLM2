import { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  Download,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { SAMPLE_DOCUMENTS } from '../../data/samples.ts';
import { exportGenericDocx, exportGenericText } from '../../lib/exporters.ts';
import { generateWritingOutput } from '../../lib/platformApi.ts';
import { countWords, OUTPUT_LANGUAGE_OPTIONS } from '../../shared/platform.ts';
import type {
  DocumentSummaryMeta,
  WritingAssistantResult,
  WritingToolMode,
} from '../../shared/platform.ts';
import { MindMapViewer } from '../MindMapViewer.tsx';

interface StudyModeViewProps {
  documents: DocumentSummaryMeta[];
  activeSourceText: string;
}

const STUDY_TOOLS: ReadonlyArray<{
  id: WritingToolMode;
  label: string;
  description: string;
}> = [
  {
    id: 'study-notes',
    label: 'Study Notes',
    description: 'Structured revision notes with clear headings and takeaways.',
  },
  {
    id: 'flashcards',
    label: 'Flashcards',
    description: 'Interactive front/back recall cards for rapid memorization.',
  },
  {
    id: 'quiz',
    label: 'MCQ Quiz',
    description: 'Scored multiple-choice practice exam with explanations.',
  },
  {
    id: 'true-false',
    label: 'True / False',
    description: 'Rapid conceptual check statements with instant verification.',
  },
  {
    id: 'short-answer',
    label: 'Short Answer',
    description: 'Open-ended exam prompts with revealable model answers.',
  },
  {
    id: 'definitions',
    label: 'Key Definitions',
    description: 'Glossary of critical terms extracted strictly from the text.',
  },
  {
    id: 'mind-map',
    label: 'Visual Mind Map',
    description: 'Interactive hierarchical & radial concept map with SVG export.',
  },
];

export function StudyModeView({ documents, activeSourceText }: StudyModeViewProps) {
  const [mode, setMode] = useState<WritingToolMode>('flashcards');
  const [selectedDocId, setSelectedDocId] = useState('');
  const [sourceText, setSourceText] = useState(activeSourceText);
  const [outputLanguage, setOutputLanguage] = useState('English');
  const [difficultyHint, setDifficultyHint] = useState('');
  const [result, setResult] = useState<WritingAssistantResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Interactive Study states
  const [flippedCards, setFlippedCards] = useState<Record<number, boolean>>({});
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [tfAnswers, setTfAnswers] = useState<Record<number, boolean>>({});
  const [revealedShort, setRevealedShort] = useState<Record<number, boolean>>({});

  const effectiveText = selectedDocId ? '' : sourceText || activeSourceText;

  const handleGenerate = async () => {
    setIsLoading(true);
    setError(null);
    setFlippedCards({});
    setQuizAnswers({});
    setTfAnswers({});
    setRevealedShort({});
    try {
      const data = await generateWritingOutput({
        mode,
        documentId: selectedDocId || undefined,
        text: selectedDocId ? undefined : effectiveText,
        outputLanguage,
        customInstructions: difficultyHint,
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate study materials.');
    } finally {
      setIsLoading(false);
    }
  };

  const toExportText = (res: WritingAssistantResult): string => {
    if (res.content) return res.content;
    if (res.flashcards) {
      return res.flashcards
        .map((c, i) => `Card ${i + 1} (${c.topic})\nQ: ${c.front}\nA: ${c.back}`)
        .join('\n\n');
    }
    if (res.quiz) {
      return res.quiz
        .map(
          (q, i) =>
            `${i + 1}. ${q.question}\n${q.options.map((o, idx) => `  ${String.fromCharCode(65 + idx)}) ${o}`).join('\n')}\nCorrect: ${q.options[q.correctIndex] ?? ''}\nExplanation: ${q.explanation}`
        )
        .join('\n\n');
    }
    if (res.trueFalse) {
      return res.trueFalse
        .map((item, i) => `${i + 1}. ${item.statement}\nAnswer: ${item.answer ? 'True' : 'False'}\nExplanation: ${item.explanation}`)
        .join('\n\n');
    }
    if (res.shortAnswers) {
      return res.shortAnswers
        .map((s, i) => `${i + 1}. ${s.question}\nModel Answer: ${s.modelAnswer}\nKey Points: ${s.keyPoints.join('; ')}`)
        .join('\n\n');
    }
    if (res.definitions) {
      return res.definitions
        .map((d) => `${d.term}: ${d.definition}\nContext: ${d.context}`)
        .join('\n\n');
    }
    if (res.mindMap) {
      const lines = [`# ${res.mindMap.centralTopic}`, res.mindMap.summary, ''];
      for (const b of res.mindMap.branches) {
        lines.push(`## ${b.label}`);
        for (const c of b.children) {
          lines.push(`- ${c.label}: ${c.detail || ''}`);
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
      await navigator.clipboard.writeText(`${result.title}\n\n${toExportText(result)}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const mcqScore = result?.quiz
    ? result.quiz.reduce((acc, q, idx) => acc + (quizAnswers[idx] === q.correctIndex ? 1 : 0), 0)
    : 0;

  const tfScore = result?.trueFalse
    ? result.trueFalse.reduce((acc, item, idx) => acc + (tfAnswers[idx] === item.answer ? 1 : 0), 0)
    : 0;

  return (
    <div className="space-y-6">
      <div className="space-y-1 border-b border-slate-200 dark:border-white/10 pb-5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          AI Study Mode
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Turn lectures, textbooks, and papers into revision notes, active-recall flashcards,
          practice exams, true/false drills, glossaries, and interactive mind maps.
        </p>
      </div>

      {/* 7 Study Mode Selector Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        {STUDY_TOOLS.map((tool) => {
          const active = mode === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => setMode(tool.id)}
              className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                active
                  ? 'border-[#813BFF] bg-blue-50/70 dark:bg-[#813BFF]/20'
                  : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1236] hover:border-[#27E5FF]/50'
              }`}
            >
              <p
                className={`text-xs font-semibold ${
                  active
                    ? 'text-blue-700 dark:text-[#27E5FF]'
                    : 'text-slate-900 dark:text-white'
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

      {/* Input & Interactive Study Canvas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-[#813BFF]/25 bg-white dark:bg-[#0D1236] p-5 flex flex-col space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Study Source</h2>
            {!selectedDocId && !effectiveText && (
              <button
                type="button"
                onClick={() => setSourceText(SAMPLE_DOCUMENTS[0].content)}
                className="text-xs font-semibold text-blue-700 dark:text-[#27E5FF] hover:underline cursor-pointer"
              >
                Load sample paper
              </button>
            )}
          </div>

          <select
            aria-label="Choose saved document"
            value={selectedDocId}
            onChange={(e) => setSelectedDocId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#080B24] px-3 py-2 text-xs text-slate-900 dark:text-white"
          >
            <option value="">Use text pasted below</option>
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
              placeholder="Paste lecture notes, a chapter excerpt, or an article..."
              className="flex-1 w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#080B24] px-3.5 py-3 text-sm text-slate-800 dark:text-slate-100 focus:border-[#27E5FF] focus:outline-none"
            />
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="study-lang" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Language
              </label>
              <select
                id="study-lang"
                value={outputLanguage}
                onChange={(e) => setOutputLanguage(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#080B24] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
              >
                {OUTPUT_LANGUAGE_OPTIONS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="study-level" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Level / Focus
              </label>
              <input
                id="study-level"
                type="text"
                value={difficultyHint}
                onChange={(e) => setDifficultyHint(e.target.value)}
                placeholder="e.g., Exam prep"
                className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#080B24] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={isLoading || (!selectedDocId && countWords(effectiveText) < 10)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#813BFF] to-[#18BFFF] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Building Study Pack...</span>
              </>
            ) : (
              <>
                <BookOpen className="h-4 w-4" />
                <span>Generate {STUDY_TOOLS.find((t) => t.id === mode)?.label}</span>
              </>
            )}
          </button>
        </section>

        <section className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-[#813BFF]/25 bg-white dark:bg-[#0D1236] flex flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-white/10 px-5 py-3.5">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {result ? result.title : 'Interactive Study Canvas'}
            </h2>
            {result && !isLoading && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10 cursor-pointer"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportGenericText(result.title, toExportText(result), 'pdf')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => void exportGenericDocx(result.title, toExportText(result))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>DOCX</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            {isLoading ? (
              <div className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
                <Loader2 className="h-4 w-4 animate-spin text-[#27E5FF]" />
                <span>Generating interactive study materials grounded in your document...</span>
              </div>
            ) : error ? (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-xs text-rose-700 dark:text-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            ) : !result ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
                Select a study format above, choose a saved document or paste text, and click
                Generate to build interactive study materials.
              </p>
            ) : result.mindMap ? (
              <MindMapViewer data={result.mindMap} />
            ) : result.flashcards && result.flashcards.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {result.flashcards.map((card, idx) => {
                  const flipped = Boolean(flippedCards[idx]);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setFlippedCards((p) => ({ ...p, [idx]: !p[idx] }))}
                      className={`rounded-xl border p-4 text-left min-h-[132px] flex flex-col justify-between transition-colors cursor-pointer ${
                        flipped
                          ? 'border-[#27E5FF] bg-blue-50/50 dark:bg-[#18BFFF]/15'
                          : 'border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#080B24] hover:border-[#813BFF]'
                      }`}
                    >
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-[#27E5FF]">
                        {card.topic} · {flipped ? 'Answer' : 'Question (Click to flip)'}
                      </span>
                      <p className="mt-2 text-sm text-slate-900 dark:text-white leading-relaxed">
                        {flipped ? card.back : card.front}
                      </p>
                    </button>
                  );
                })}
              </div>
            ) : result.quiz && result.quiz.length > 0 ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-3 text-xs">
                  <span className="font-mono font-semibold text-slate-900 dark:text-[#27E5FF] tabular-nums">
                    Score: {mcqScore} / {result.quiz.length}
                  </span>
                  {Object.keys(quizAnswers).length > 0 && (
                    <button
                      type="button"
                      onClick={() => setQuizAnswers({})}
                      className="inline-flex items-center gap-1 text-blue-700 dark:text-[#27E5FF] hover:underline cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset Quiz</span>
                    </button>
                  )}
                </div>
                {result.quiz.map((q, qIdx) => {
                  const chosen = quizAnswers[qIdx];
                  const answered = chosen !== undefined;
                  return (
                    <div key={qIdx} className="space-y-2.5 border-b border-slate-200 dark:border-white/10 pb-4 last:border-b-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {qIdx + 1}. {q.question}
                      </p>
                      <div className="space-y-1.5">
                        {q.options.map((opt, oIdx) => {
                          const isCorrect = oIdx === q.correctIndex;
                          const isSelected = chosen === oIdx;
                          let cls =
                            'border-slate-200 dark:border-white/15 bg-white dark:bg-[#080B24] text-slate-800 dark:text-slate-200 hover:border-[#27E5FF]';
                          if (answered && isCorrect) {
                            cls =
                              'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                          } else if (answered && isSelected && !isCorrect) {
                            cls =
                              'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200';
                          }
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() => setQuizAnswers((p) => ({ ...p, [qIdx]: oIdx }))}
                              className={`w-full rounded-lg border px-3.5 py-2 text-left text-xs transition-colors cursor-pointer ${cls}`}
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
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          <strong className="text-slate-900 dark:text-white">Explanation:</strong>{' '}
                          {q.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : result.trueFalse && result.trueFalse.length > 0 ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-3 text-xs">
                  <span className="font-mono font-semibold text-slate-900 dark:text-[#27E5FF] tabular-nums">
                    Score: {tfScore} / {result.trueFalse.length}
                  </span>
                  {Object.keys(tfAnswers).length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTfAnswers({})}
                      className="text-blue-700 dark:text-[#27E5FF] hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
                {result.trueFalse.map((item, idx) => {
                  const chosen = tfAnswers[idx];
                  const answered = chosen !== undefined;
                  return (
                    <div key={idx} className="rounded-xl border border-slate-200 dark:border-white/10 p-4 space-y-2.5">
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        {idx + 1}. {item.statement}
                      </p>
                      <div className="flex items-center gap-2">
                        {[true, false].map((val) => {
                          const isSelected = chosen === val;
                          const isCorrect = item.answer === val;
                          let cls =
                            'border-slate-300 dark:border-white/15 bg-white dark:bg-[#080B24] text-slate-700 dark:text-slate-200 hover:border-[#27E5FF]';
                          if (answered && isCorrect) {
                            cls = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-200';
                          } else if (answered && isSelected && !isCorrect) {
                            cls = 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-200';
                          }
                          return (
                            <button
                              key={String(val)}
                              type="button"
                              onClick={() => setTfAnswers((p) => ({ ...p, [idx]: val }))}
                              className={`rounded-lg border px-4 py-1.5 text-xs font-semibold cursor-pointer ${cls}`}
                            >
                              {val ? 'True' : 'False'}
                            </button>
                          );
                        })}
                      </div>
                      {answered && (
                        <p className="text-xs text-slate-600 dark:text-slate-300">{item.explanation}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : result.shortAnswers && result.shortAnswers.length > 0 ? (
              <div className="space-y-4">
                {result.shortAnswers.map((item, idx) => {
                  const shown = Boolean(revealedShort[idx]);
                  return (
                    <div key={idx} className="rounded-xl border border-slate-200 dark:border-white/10 p-4 space-y-2.5">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {idx + 1}. {item.question}
                      </p>
                      <button
                        type="button"
                        onClick={() => setRevealedShort((p) => ({ ...p, [idx]: !p[idx] }))}
                        className="text-xs font-semibold text-blue-700 dark:text-[#27E5FF] hover:underline cursor-pointer"
                      >
                        {shown ? 'Hide Model Answer' : 'Reveal Model Answer & Rubric'}
                      </button>
                      {shown && (
                        <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-white/10 text-xs text-slate-700 dark:text-slate-200">
                          <p className="leading-relaxed">{item.modelAnswer}</p>
                          <ul className="list-disc pl-4 space-y-1 text-slate-500 dark:text-slate-400">
                            {item.keyPoints.map((kp, kIdx) => (
                              <li key={kIdx}>{kp}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : result.definitions && result.definitions.length > 0 ? (
              <div className="divide-y divide-slate-200 dark:divide-white/10">
                {result.definitions.map((d, idx) => (
                  <div key={idx} className="py-3.5 first:pt-0 space-y-1">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-[#27E5FF]">
                      {d.term}
                    </h3>
                    <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                      {d.definition}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{d.context}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-sm leading-[1.75] text-slate-700 dark:text-slate-200 whitespace-pre-wrap max-w-[68ch]">
                {result.content}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
