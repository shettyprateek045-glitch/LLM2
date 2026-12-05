import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Columns2,
  Download,
  FileSearch,
  Loader2,
} from 'lucide-react';
import { SAMPLE_DOCUMENTS } from '../../data/samples.ts';
import { exportGenericDocx, exportGenericText } from '../../lib/exporters.ts';
import {
  analyzeDocumentContent,
  analyzeMultipleDocuments,
} from '../../lib/platformApi.ts';
import { countWords } from '../../shared/platform.ts';
import type {
  DocumentAnalysisResult,
  DocumentSummaryMeta,
  MultiDocAnalysisResult,
} from '../../shared/platform.ts';
import { WordCloudPanel } from '../WordCloudPanel.tsx';

interface AnalyzerViewProps {
  documents: DocumentSummaryMeta[];
  activeSourceText: string;
  activeDocumentName: string;
  theme: 'light' | 'dark';
  initialMode?: 'single' | 'multi';
}

export function AnalyzerView({
  documents,
  activeSourceText,
  activeDocumentName,
  theme,
  initialMode = 'single',
}: AnalyzerViewProps) {
  const [mode, setMode] = useState<'single' | 'multi'>(initialMode);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  // Single-document state
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [customText, setCustomText] = useState(activeSourceText);
  const [analysis, setAnalysis] = useState<DocumentAnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [singleError, setSingleError] = useState<string | null>(null);

  // Multi-document state
  const [selectedMultiIds, setSelectedMultiIds] = useState<string[]>([]);
  const [multiFocus, setMultiFocus] = useState('');
  const [multiResult, setMultiResult] = useState<MultiDocAnalysisResult | null>(null);
  const [isComparing, setIsComparing] = useState(false);
  const [multiError, setMultiError] = useState<string | null>(null);

  const effectiveSingleText = selectedDocId ? '' : customText || activeSourceText;

  const handleRunSingleAnalysis = async () => {
    setIsAnalyzing(true);
    setSingleError(null);
    try {
      const data = await analyzeDocumentContent(
        selectedDocId
          ? { documentId: selectedDocId }
          : {
              documentName: activeDocumentName || 'Pasted Document',
              text: effectiveSingleText,
            }
      );
      setAnalysis(data);
    } catch (err) {
      setSingleError(
        err instanceof Error ? err.message : 'Unable to analyze document.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const toggleMultiDoc = (id: string) => {
    setSelectedMultiIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 5) return prev;
      return [...prev, id];
    });
  };

  const handleRunMultiAnalysis = async (useSamplePair = false) => {
    setIsComparing(true);
    setMultiError(null);
    try {
      const res = await analyzeMultipleDocuments(
        useSamplePair
          ? {
              inlineDocuments: [
                { name: SAMPLE_DOCUMENTS[0].title, text: SAMPLE_DOCUMENTS[0].content },
                { name: SAMPLE_DOCUMENTS[2].title, text: SAMPLE_DOCUMENTS[2].content },
              ],
              focus: multiFocus,
            }
          : {
              documentIds: selectedMultiIds,
              focus: multiFocus,
            }
      );
      setMultiResult(res);
    } catch (err) {
      setMultiError(
        err instanceof Error ? err.message : 'Multi-document comparison failed.'
      );
    } finally {
      setIsComparing(false);
    }
  };

  const multiResultToText = (res: MultiDocAnalysisResult): string => {
    const lines = [
      `Documents Compared: ${res.documentNames.join(', ')}`,
      '',
      'COMBINED SUMMARY',
      res.combinedSummary,
      '',
      'COMMON FINDINGS',
      ...res.commonFindings.map((f) => `- ${f}`),
      '',
      'SIMILARITIES',
      ...res.similarities.map((s) => `- ${s}`),
      '',
      'DIFFERENCES',
      ...res.differences.map((d) => `- ${d}`),
      '',
      'CONTRADICTIONS DETECTED',
      ...(res.contradictions.length > 0
        ? res.contradictions.map(
            (c) => `- ${c.topic} (${c.sourcesInvolved.join(' vs ')}): ${c.detail}`
          )
        : ['- No direct contradictions detected across the compared documents.']),
    ];
    return lines.join('\n');
  };

  return (
    <div className="space-y-6">
      {/* Header + Mode Switch */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="space-y-1">
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100">
            Document Intelligence & Multi-Doc Analyzer
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Extract structured entities, definitions, statistics, and methodologies—or compare
            multiple documents for similarities, differences, and contradictions.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Analyzer mode"
          className="flex items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 p-1 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'single'}
            onClick={() => setMode('single')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'single'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <FileSearch className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Single Document Extraction</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'multi'}
            onClick={() => setMode('multi')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'multi'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Multi-Document Comparison</span>
          </button>
        </div>
      </div>

      {mode === 'single' ? (
        <div className="space-y-6">
          {/* Input Bar */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <label
                  htmlFor="analyzer-doc-select"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Source:
                </label>
                <select
                  id="analyzer-doc-select"
                  value={selectedDocId}
                  onChange={(e) => setSelectedDocId(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100"
                >
                  <option value="">Use Pasted / Active Editor Text</option>
                  {documents.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.name} ({doc.wordCount.toLocaleString()} words)
                    </option>
                  ))}
                </select>
                {!selectedDocId && !effectiveSingleText && (
                  <button
                    type="button"
                    onClick={() => setCustomText(SAMPLE_DOCUMENTS[0].content)}
                    className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Load technical sample
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => void handleRunSingleAnalysis()}
                disabled={
                  isAnalyzing || (!selectedDocId && countWords(effectiveSingleText) < 20)
                }
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Extracting Intelligence...</span>
                  </>
                ) : (
                  <span>Run Content Extraction</span>
                )}
              </button>
            </div>

            {!selectedDocId && (
              <textarea
                rows={4}
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                placeholder="Paste document text here or select a saved document above to extract keywords, topics, statistics, dates, definitions, methodologies, findings, and recommendations..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 px-4 py-3 text-sm text-slate-800 dark:text-slate-200 focus:border-blue-600 focus:outline-none"
              />
            )}

            {singleError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3 text-xs text-red-800 dark:text-red-300"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{singleError}</span>
              </div>
            )}
          </div>

          {/* Extraction Results */}
          {analysis && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div>
                    <h2 className="font-serif text-xl font-semibold text-slate-900 dark:text-slate-100">
                      {analysis.documentName}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Detected Language: {analysis.detectedLanguage} · {analysis.keywords.length}{' '}
                      keywords · {analysis.keyStatistics.length} key statistics ·{' '}
                      {analysis.findings.length} core findings
                    </p>
                  </div>
                </div>

                {/* Keywords & Main Topics */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Important Keywords
                    </h3>
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {analysis.keywords.length > 0
                        ? analysis.keywords.join(' · ')
                        : 'No distinct keywords extracted.'}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Main Topics
                    </h3>
                    <ul className="space-y-1 text-sm text-slate-700 dark:text-slate-300">
                      {analysis.mainTopics.map((topic, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="mt-2 h-1.5 w-1.5 rounded-full bg-blue-600 shrink-0" />
                          <span>{topic}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Key Statistics & Dates/Names */}
                {(analysis.keyStatistics.length > 0 || analysis.datesAndNames.length > 0) && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 border-t border-slate-200 dark:border-slate-800 pt-5">
                    <div className="space-y-2.5">
                      <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Key Statistics & Benchmarks
                      </h3>
                      {analysis.keyStatistics.length === 0 ? (
                        <p className="text-xs text-slate-500">None explicitly stated.</p>
                      ) : (
                        <dl className="divide-y divide-slate-100 dark:divide-slate-800">
                          {analysis.keyStatistics.map((stat, idx) => (
                            <div
                              key={idx}
                              className="flex items-baseline justify-between gap-3 py-2 text-xs"
                            >
                              <dt className="text-slate-600 dark:text-slate-400">{stat.label}</dt>
                              <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums text-right">
                                {stat.value}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Key Dates, People & Organizations
                      </h3>
                      {analysis.datesAndNames.length === 0 ? (
                        <p className="text-xs text-slate-500">None explicitly stated.</p>
                      ) : (
                        <dl className="divide-y divide-slate-100 dark:divide-slate-800">
                          {analysis.datesAndNames.map((item, idx) => (
                            <div key={idx} className="py-2 text-xs space-y-0.5">
                              <dt className="font-semibold text-slate-900 dark:text-slate-100">
                                {item.entity}
                              </dt>
                              <dd className="text-slate-600 dark:text-slate-400">{item.context}</dd>
                            </div>
                          ))}
                        </dl>
                      )}
                    </div>
                  </div>
                )}

                {/* Important Definitions */}
                {analysis.definitions.length > 0 && (
                  <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-2.5">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Important Definitions
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {analysis.definitions.map((def, idx) => (
                        <div key={idx} className="space-y-0.5 text-xs">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {def.term}
                          </p>
                          <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                            {def.definition}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Objectives, Methodologies, Findings, Limitations, Recommendations */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-slate-200 dark:border-slate-800 pt-5">
                  {[
                    { title: 'Research Objectives', items: analysis.researchObjectives },
                    { title: 'Methodologies', items: analysis.methodologies },
                    { title: 'Key Findings', items: analysis.findings },
                    { title: 'Limitations & Caveats', items: analysis.limitations },
                    { title: 'Recommendations', items: analysis.recommendations },
                  ].map((group) => (
                    <div key={group.title} className="space-y-2">
                      <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {group.title}
                      </h3>
                      {group.items.length === 0 ? (
                        <p className="text-xs text-slate-500">Not stated in source document.</p>
                      ) : (
                        <ul className="space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                          {group.items.map((item, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-slate-400 shrink-0" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Embedded D3 Word Cloud for current text */}
          {effectiveSingleText.trim().length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <WordCloudPanel
                text={effectiveSingleText}
                sourceLabel={activeDocumentName || 'Document text'}
                theme={theme}
              />
            </div>
          )}
        </div>
      ) : (
        /* MULTI-DOCUMENT COMPARATIVE SYNTHESIS */
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Select 2 to 5 Saved Documents to Compare
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Generate combined summaries, shared findings, differences, and contradiction
                  detection.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {documents.length < 2 && (
                  <button
                    type="button"
                    onClick={() => void handleRunMultiAnalysis(true)}
                    disabled={isComparing}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
                  >
                    Compare 2 Built-In Samples
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleRunMultiAnalysis(false)}
                  disabled={isComparing || selectedMultiIds.length < 2}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  {isComparing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Comparing Documents...</span>
                    </>
                  ) : (
                    <span>Compare Selected ({selectedMultiIds.length})</span>
                  )}
                </button>
              </div>
            </div>

            {documents.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                Upload 2 or more documents via Home or Text Summarizer to compare your own files,
                or click &ldquo;Compare 2 Built-In Samples&rdquo; above to test multi-document
                intelligence immediately.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {documents.map((doc) => {
                  const checked = selectedMultiIds.includes(doc.id);
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => toggleMultiDoc(doc.id)}
                      className={`flex items-start justify-between gap-2 rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                        checked
                          ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/40'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {doc.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {doc.fileType} · {doc.wordCount.toLocaleString()} words
                        </p>
                      </div>
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded border shrink-0 mt-0.5 ${
                          checked
                            ? 'border-blue-700 bg-blue-700 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {checked && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <input
              type="text"
              value={multiFocus}
              onChange={(e) => setMultiFocus(e.target.value)}
              placeholder="Optional comparative focus (e.g., Compare cost efficiency, policy impact, and operational risk)"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />

            {multiError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3 text-xs text-red-800 dark:text-red-300"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{multiError}</span>
              </div>
            )}
          </div>

          {multiResult && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                  <h3 className="font-serif text-xl font-semibold text-slate-900 dark:text-slate-100">
                    Multi-Document Comparative Report
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Sources: {multiResult.documentNames.join(' · ')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      exportGenericText(
                        'Multi-Document Comparative Report',
                        multiResultToText(multiResult),
                        'pdf'
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void exportGenericDocx(
                        'Multi-Document Comparative Report',
                        multiResultToText(multiResult)
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>DOCX</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Combined Synthesis
                </h4>
                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {multiResult.combinedSummary}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-slate-200 dark:border-slate-800 pt-5">
                {[
                  { title: 'Common Research Findings', items: multiResult.commonFindings },
                  { title: 'Key Similarities', items: multiResult.similarities },
                  { title: 'Key Differences', items: multiResult.differences },
                ].map((col) => (
                  <div key={col.title} className="space-y-2">
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {col.title}
                    </h4>
                    <ul className="space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {col.items.map((pt, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-blue-600 shrink-0" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              {/* Contradiction Detection */}
              <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-3">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  <span>Contradiction & Tension Detection</span>
                </h4>
                {multiResult.contradictions.length === 0 ? (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    No direct factual contradictions were detected across the compared documents.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {multiResult.contradictions.map((c, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-amber-200 dark:border-amber-900/70 bg-amber-50/60 dark:bg-amber-950/30 p-3.5 space-y-1"
                      >
                        <p className="text-xs font-semibold text-amber-950 dark:text-amber-200">
                          {c.topic}{' '}
                          <span className="font-normal text-amber-800 dark:text-amber-400">
                            · {c.sourcesInvolved.join(' vs. ')}
                          </span>
                        </p>
                        <p className="text-xs text-amber-900 dark:text-amber-300 leading-relaxed">
                          {c.detail}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Comparative Matrix Table */}
              {multiResult.comparativeMatrix.length > 0 && (
                <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-3">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Comparative Matrix
                  </h4>
                  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                          <th className="px-4 py-2.5 font-semibold text-slate-700 dark:text-slate-300">
                            Dimension
                          </th>
                          {multiResult.documentNames.map((name) => (
                            <th
                              key={name}
                              className="px-4 py-2.5 font-semibold text-slate-700 dark:text-slate-300"
                            >
                              {name}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {multiResult.comparativeMatrix.map((row, idx) => (
                          <tr key={idx}>
                            <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100 align-top">
                              {row.dimension}
                            </td>
                            {multiResult.documentNames.map((docName) => {
                              const match = row.entries.find(
                                (e) => e.documentName === docName
                              );
                              return (
                                <td
                                  key={docName}
                                  className="px-4 py-3 text-slate-700 dark:text-slate-300 align-top leading-relaxed"
                                >
                                  {match?.position ?? '—'}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
