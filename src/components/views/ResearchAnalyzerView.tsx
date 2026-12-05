import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  GraduationCap,
  Loader2,
} from 'lucide-react';
import { SAMPLE_DOCUMENTS } from '../../data/samples.ts';
import { exportGenericDocx, exportGenericText } from '../../lib/exporters.ts';
import { analyzeResearchPaper } from '../../lib/platformApi.ts';
import { countWords } from '../../shared/platform.ts';
import type {
  DocumentSummaryMeta,
  ResearchPaperAnalysisResult,
} from '../../shared/platform.ts';

interface ResearchAnalyzerViewProps {
  documents: DocumentSummaryMeta[];
  activeSourceText: string;
  activeDocumentName: string;
}

export function ResearchAnalyzerView({
  documents,
  activeSourceText,
  activeDocumentName,
}: ResearchAnalyzerViewProps) {
  const [selectedDocId, setSelectedDocId] = useState('');
  const [paperText, setPaperText] = useState(activeSourceText);
  const [result, setResult] = useState<ResearchPaperAnalysisResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const effectiveText = selectedDocId ? '' : paperText || activeSourceText;

  const handleAnalyze = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await analyzeResearchPaper(
        selectedDocId
          ? { documentId: selectedDocId }
          : {
              documentName: activeDocumentName || 'Research Paper',
              text: effectiveText,
            }
      );
      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to analyze research paper.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const toExportText = (res: ResearchPaperAnalysisResult): string =>
    [
      `Authors: ${res.authors.length > 0 ? res.authors.join(', ') : 'Not explicitly stated'}`,
      '',
      'ABSTRACT',
      res.abstract,
      '',
      'RESEARCH PROBLEM',
      res.researchProblem,
      '',
      'OBJECTIVES',
      ...res.objectives.map((o) => `- ${o}`),
      '',
      'METHODOLOGY',
      res.methodology,
      '',
      'DATASET & EVALUATION',
      res.dataset,
      '',
      'KEY RESULTS',
      ...res.results.map((r) => `- ${r}`),
      '',
      'LIMITATIONS',
      ...res.limitations.map((l) => `- ${l}`),
      '',
      'FUTURE SCOPE',
      ...res.futureScope.map((f) => `- ${f}`),
    ].join('\n');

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

  return (
    <div className="space-y-6">
      <div className="space-y-1 border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100">
          Research Paper Analyzer
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Structured academic extraction of title, authors, abstract, problem statement,
          objectives, methodology, dataset, empirical results, limitations, and future scope.
        </p>
      </div>

      {/* Input Panel */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label
              htmlFor="research-doc-select"
              className="text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Paper Source:
            </label>
            <select
              id="research-doc-select"
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100"
            >
              <option value="">Pasted Paper Text</option>
              {documents.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name} ({doc.pageCount}p · {doc.wordCount.toLocaleString()} words)
                </option>
              ))}
            </select>
            {!selectedDocId && !effectiveText && (
              <button
                type="button"
                onClick={() => setPaperText(SAMPLE_DOCUMENTS[0].content)}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Load sample technical paper
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleAnalyze()}
            disabled={isLoading || (!selectedDocId && countWords(effectiveText) < 30)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Analyzing Paper...</span>
              </>
            ) : (
              <>
                <GraduationCap className="h-4 w-4" aria-hidden="true" />
                <span>Analyze Research Paper</span>
              </>
            )}
          </button>
        </div>

        {!selectedDocId && (
          <textarea
            rows={5}
            value={paperText}
            onChange={(e) => setPaperText(e.target.value)}
            placeholder="Paste a research paper, technical preprint, or academic report here—or select an uploaded PDF/DOCX paper above..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 px-4 py-3 text-sm text-slate-800 dark:text-slate-200 focus:border-blue-600 focus:outline-none"
          />
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3 text-xs text-red-800 dark:text-red-300"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Structured Paper Breakdown */}
      {result && (
        <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
            <div className="space-y-1.5 max-w-3xl">
              <h2 className="font-serif text-2xl font-semibold text-slate-900 dark:text-slate-100">
                {result.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Authors:{' '}
                {result.authors.length > 0
                  ? result.authors.join(', ')
                  : 'Not explicitly stated in the provided document'}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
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
                onClick={() => exportGenericText(result.title, toExportText(result), 'pdf')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>PDF</span>
              </button>
              <button
                type="button"
                onClick={() => void exportGenericDocx(result.title, toExportText(result))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>DOCX</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                Abstract
              </h3>
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {result.abstract}
              </p>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                Research Problem
              </h3>
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {result.researchProblem}
              </p>
            </div>

            <div className="space-y-1.5 border-t border-slate-200 dark:border-slate-800 pt-4">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Methodology
              </h3>
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {result.methodology}
              </p>
            </div>

            <div className="space-y-1.5 border-t border-slate-200 dark:border-slate-800 pt-4">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Dataset & Experimental Setup
              </h3>
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {result.dataset}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-slate-200 dark:border-slate-800 pt-5">
            {[
              { label: 'Research Objectives', items: result.objectives },
              { label: 'Empirical Results', items: result.results },
              { label: 'Stated Limitations', items: result.limitations },
              { label: 'Future Scope', items: result.futureScope },
            ].map((block) => (
              <div key={block.label} className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {block.label}
                </h3>
                {block.items.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Not explicitly stated in the provided document.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {block.items.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-2 h-1.5 w-1.5 rounded-full bg-slate-400 shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>

          {result.supportingExcerpts.length > 0 && (
            <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Supporting Paper Excerpts
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {result.supportingExcerpts.map((ex, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 p-3.5 space-y-1"
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {ex.claim} ·{' '}
                      <span className="font-mono font-normal text-slate-500">{ex.reference}</span>
                    </p>
                    <p className="text-xs italic text-slate-600 dark:text-slate-400">
                      &ldquo;{ex.excerpt}&rdquo;
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </article>
      )}
    </div>
  );
}
