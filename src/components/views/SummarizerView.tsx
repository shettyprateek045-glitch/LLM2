import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, KeyboardEvent } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Download,
  FileText,
  Globe,
  Loader2,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { SAMPLE_DOCUMENTS } from '../../data/samples.ts';
import type { SampleDocument } from '../../data/samples.ts';
import {
  exportSummaryDocx,
  exportSummaryMarkdown,
  exportSummaryPdf,
  exportSummaryTxt,
} from '../../lib/exporters.ts';
import { translateSummary } from '../../lib/platformApi.ts';
import {
  countWords,
  estimateReadMinutes,
  OUTPUT_LANGUAGE_OPTIONS,
  SUMMARY_LENGTH_OPTIONS,
  SUMMARY_STYLE_OPTIONS,
  SUMMARY_TONE_OPTIONS,
  summaryRecordToMarkdown,
  TARGET_AUDIENCE_OPTIONS,
} from '../../shared/platform.ts';
import type {
  DocumentSummaryMeta,
  PromptTemplate,
  SummaryConfig,
  SummaryLength,
  SummaryRecord,
  SummaryStyle,
  SummaryTone,
  TargetAudience,
} from '../../shared/platform.ts';
import { WordCloudPanel } from '../WordCloudPanel.tsx';

type OutputTab = 'summary' | 'compare' | 'wordcloud' | 'markdown' | 'prompt';

interface SummarizerViewProps {
  sourceText: string;
  documentName: string;
  activeDocumentId: string | null;
  activeDocMeta: DocumentSummaryMeta | null;
  documents: DocumentSummaryMeta[];
  templates: PromptTemplate[];
  config: SummaryConfig;
  currentSummary: SummaryRecord | null;
  isSummarizing: boolean;
  isUploading: boolean;
  error: string | null;
  theme: 'light' | 'dark';
  onChangeSourceText: (text: string) => void;
  onChangeDocumentName: (name: string) => void;
  onChangeConfig: (next: SummaryConfig) => void;
  onSelectSavedDocument: (docId: string) => Promise<void>;
  onUploadFile: (file: File) => Promise<void>;
  onSaveTextToLibrary: () => Promise<void>;
  onSelectSample: (sample: SampleDocument) => void;
  onClearInput: () => void;
  onSummarize: (skipCache?: boolean) => Promise<void>;
  onUpdateCurrentSummary: (record: SummaryRecord) => void;
  onSaveTemplate: (name: string, description: string, config: SummaryConfig) => Promise<void>;
}

export function SummarizerView({
  sourceText,
  documentName,
  activeDocumentId,
  activeDocMeta,
  documents,
  templates,
  config,
  currentSummary,
  isSummarizing,
  isUploading,
  error,
  theme,
  onChangeSourceText,
  onChangeDocumentName,
  onChangeConfig,
  onSelectSavedDocument,
  onUploadFile,
  onSaveTextToLibrary,
  onSelectSample,
  onClearInput,
  onSummarize,
  onUpdateCurrentSummary,
  onSaveTemplate,
}: SummarizerViewProps) {
  const [activeTab, setActiveTab] = useState<OutputTab>('summary');
  const [showAdvancedPrompt, setShowAdvancedPrompt] = useState(false);
  const [sampleMenuOpen, setSampleMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [saveTplOpen, setSaveTplOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplDesc, setTplDesc] = useState('');
  const [tplSavedNotice, setTplSavedNotice] = useState(false);
  const [docSavedNotice, setDocSavedNotice] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translateTarget, setTranslateTarget] = useState('Spanish');
  const [translateError, setTranslateError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const prevSummaryIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (currentSummary && currentSummary.id !== prevSummaryIdRef.current) {
      setActiveTab('summary');
    }
    prevSummaryIdRef.current = currentSummary?.id ?? null;
  }, [currentSummary]);

  const wordCount = useMemo(() => countWords(sourceText), [sourceText]);
  const readMins = useMemo(() => estimateReadMinutes(wordCount), [wordCount]);
  const estPages = activeDocMeta?.pageCount ?? Math.max(1, Math.ceil(wordCount / 450));
  const canSummarize = !isSummarizing && !isUploading && wordCount >= 20;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await onUploadFile(file);
    e.target.value = '';
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) await onUploadFile(file);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && canSummarize) {
      e.preventDefault();
      void onSummarize();
    }
  };

  const handleCopy = async () => {
    if (!currentSummary) return;
    const text = summaryRecordToMarkdown(currentSummary);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted iframe
    }
  };

  const handleTranslate = async () => {
    if (!currentSummary || isTranslating) return;
    setIsTranslating(true);
    setTranslateError(null);
    try {
      const translated = await translateSummary({
        summary: currentSummary.summary,
        targetLanguage: translateTarget,
      });
      onUpdateCurrentSummary({
        ...currentSummary,
        summary: translated,
      });
    } catch (err) {
      setTranslateError(
        err instanceof Error ? err.message : 'Unable to translate summary.'
      );
    } finally {
      setIsTranslating(false);
    }
  };

  const handleSaveTemplateSubmit = async () => {
    if (!tplName.trim()) return;
    await onSaveTemplate(tplName.trim(), tplDesc.trim(), config);
    setTplName('');
    setTplDesc('');
    setSaveTplOpen(false);
    setTplSavedNotice(true);
    window.setTimeout(() => setTplSavedNotice(false), 2200);
  };

  const handleSaveDocumentClick = async () => {
    if (!sourceText.trim()) return;
    await onSaveTextToLibrary();
    setDocSavedNotice(true);
    window.setTimeout(() => setDocSavedNotice(false), 2200);
  };

  const activeLengthSpec =
    SUMMARY_LENGTH_OPTIONS.find((item) => item.value === config.length) ??
    SUMMARY_LENGTH_OPTIONS[2];

  const markdownText = useMemo(
    () => (currentSummary ? summaryRecordToMarkdown(currentSummary) : ''),
    [currentSummary]
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch min-h-[calc(100vh-8.5rem)]">
        {/* LEFT COLUMN: Source Editor + Configuration */}
        <section
          aria-label="Source Document Input"
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`xl:col-span-6 flex flex-col rounded-xl border bg-white dark:bg-slate-900 overflow-hidden transition-colors ${
            dragActive
              ? 'border-blue-600 ring-2 ring-blue-600/20'
              : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          {/* Header Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <input
                type="text"
                value={documentName}
                onChange={(e) => onChangeDocumentName(e.target.value)}
                aria-label="Document title"
                placeholder="Untitled Document"
                className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none truncate"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt,.md,.markdown,.csv,.json,.html,.png,.jpg,.jpeg,.webp"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isUploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Upload</span>
              </button>

              {documents.length > 0 && (
                <select
                  aria-label="Load saved document"
                  value={activeDocumentId ?? ''}
                  onChange={(e) => {
                    if (e.target.value) void onSelectSavedDocument(e.target.value);
                  }}
                  className="max-w-[140px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:border-blue-600 focus:outline-none"
                >
                  <option value="">Saved Docs...</option>
                  {documents.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.name}
                    </option>
                  ))}
                </select>
              )}

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setSampleMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Samples</span>
                  <ChevronDown className="h-3 w-3 text-slate-400" />
                </button>
                {sampleMenuOpen && (
                  <div className="absolute right-0 z-20 mt-1.5 w-72 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-1.5 shadow-lg">
                    {SAMPLE_DOCUMENTS.map((sample) => (
                      <button
                        key={sample.id}
                        type="button"
                        onClick={() => {
                          onSelectSample(sample);
                          setSampleMenuOpen(false);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {sample.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {sample.category} · {sample.readTime}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {sourceText.trim().length > 0 && !activeDocumentId && (
                <button
                  type="button"
                  onClick={() => void handleSaveDocumentClick()}
                  title="Save text into Document Library"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {docSavedNotice ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Save</span>
                    </>
                  )}
                </button>
              )}

              {(sourceText || currentSummary) && (
                <button
                  type="button"
                  onClick={onClearInput}
                  title="Clear input and summary output"
                  aria-label="Clear input and output fields"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>

          {/* Document Text Editor */}
          <div className="relative flex-1 flex flex-col">
            <textarea
              value={sourceText}
              onChange={(e) => onChangeSourceText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Paste a long article, research paper, legal contract, or report — or drag & drop a PDF (including scanned PDFs for OCR), DOCX, TXT, or Markdown file..."
              aria-label="Source document text"
              className="min-h-[250px] flex-1 w-full resize-none border-0 bg-white dark:bg-slate-900 px-5 py-4 text-[14.5px] leading-[1.68] text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
            />

            {(dragActive || isUploading) && (
              <div className="absolute inset-0 flex items-center justify-center bg-blue-50/90 dark:bg-slate-900/90">
                <div className="text-center space-y-2 px-6">
                  {isUploading ? (
                    <>
                      <Loader2 className="h-7 w-7 animate-spin text-blue-700 dark:text-blue-400 mx-auto" />
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Extracting document text & metadata...
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Running DOCX parser or PDF/Image OCR automatically
                      </p>
                    </>
                  ) : (
                    <>
                      <FileText className="h-7 w-7 text-blue-700 dark:text-blue-400 mx-auto" />
                      <p className="text-sm font-semibold text-blue-900 dark:text-blue-200">
                        Drop PDF, DOCX, TXT, MD, or scanned image
                      </p>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Metadata Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 px-5 py-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span>
                {wordCount.toLocaleString()} words · {sourceText.length.toLocaleString()} chars ·{' '}
                {wordCount > 0 ? `${estPages} ${estPages === 1 ? 'page' : 'pages'}` : '0 pages'} ·{' '}
                {wordCount > 0 ? `${readMins} min read` : '0 min read'}
                {activeDocMeta ? ` · ${activeDocMeta.detectedLanguage}` : ''}
                {activeDocMeta?.ocrApplied ? ' · OCR verified' : ''}
              </span>
              {wordCount > 3800 && (
                <span className="font-medium text-blue-700 dark:text-blue-400">
                  Hierarchical chunking enabled
                </span>
              )}
            </div>
          </div>

          {/* Configuration & Prompt Engineering Deck */}
          <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 px-5 py-4 space-y-4">
            {/* Template Picker Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="template-picker"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap"
                >
                  Template
                </label>
                <select
                  id="template-picker"
                  value=""
                  onChange={(e) => {
                    const found = templates.find((t) => t.id === e.target.value);
                    if (found) onChangeConfig({ ...found.config });
                  }}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:border-blue-600 focus:outline-none"
                >
                  <option value="">Apply saved prompt template...</option>
                  {templates.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSaveTplOpen((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer whitespace-nowrap"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tplSavedNotice ? 'Template Saved' : 'Save Template'}</span>
                </button>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => setShowAdvancedPrompt((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{showAdvancedPrompt ? 'Hide Prompt Controls' : 'Advanced Prompt'}</span>
                </button>
              </div>
            </div>

            {/* Save Template Inline Form */}
            {saveTplOpen && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="Template name (e.g., Legal Risk Brief)"
                    className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    value={tplDesc}
                    onChange={(e) => setTplDesc(e.target.value)}
                    placeholder="Short description (optional)"
                    className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSaveTplOpen(false)}
                    className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs text-slate-600 dark:text-slate-400 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveTemplateSubmit()}
                    disabled={!tplName.trim()}
                    className="rounded-md bg-blue-700 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                  >
                    Save to Prompt Library
                  </button>
                </div>
              </div>
            )}

            {/* 5-Level Summary Length Selector */}
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Summary Length
                </span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {activeLengthSpec.targetWords}
                </span>
              </div>
              <div
                role="group"
                aria-label="Summary length"
                className="grid grid-cols-5 gap-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 p-1"
              >
                {SUMMARY_LENGTH_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      onChangeConfig({ ...config, length: opt.value as SummaryLength })
                    }
                    className={`rounded-md px-1.5 py-1.5 text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                      config.length === opt.value
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Style + Output Language Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="summary-style"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Summarization Style
                </label>
                <select
                  id="summary-style"
                  value={config.style}
                  onChange={(e) =>
                    onChangeConfig({ ...config, style: e.target.value as SummaryStyle })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                >
                  {SUMMARY_STYLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label} — {opt.description}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="output-language"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Output Language
                </label>
                <select
                  id="output-language"
                  value={config.outputLanguage}
                  onChange={(e) =>
                    onChangeConfig({ ...config, outputLanguage: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                >
                  {OUTPUT_LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Expandable Advanced Prompt Engineering Panel */}
            {showAdvancedPrompt && (
              <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="prompt-tone"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Desired Tone
                    </label>
                    <select
                      id="prompt-tone"
                      value={config.tone}
                      onChange={(e) =>
                        onChangeConfig({ ...config, tone: e.target.value as SummaryTone })
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                    >
                      {SUMMARY_TONE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="prompt-audience"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Target Audience
                    </label>
                    <select
                      id="prompt-audience"
                      value={config.audience}
                      onChange={(e) =>
                        onChangeConfig({
                          ...config,
                          audience: e.target.value as TargetAudience,
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                    >
                      {TARGET_AUDIENCE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="priority-topics"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Topics to Prioritize
                    </label>
                    <input
                      id="priority-topics"
                      type="text"
                      value={config.priorityTopics}
                      onChange={(e) =>
                        onChangeConfig({ ...config, priorityTopics: e.target.value })
                      }
                      placeholder="e.g., Financials, risks, methodology"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="excluded-topics"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Excluded Topics
                    </label>
                    <input
                      id="excluded-topics"
                      type="text"
                      value={config.excludedTopics}
                      onChange={(e) =>
                        onChangeConfig({ ...config, excludedTopics: e.target.value })
                      }
                      placeholder="e.g., Boilerplate, author bios"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="custom-instructions"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Custom Prompt Instructions
                  </label>
                  <textarea
                    id="custom-instructions"
                    rows={2}
                    value={config.customInstructions}
                    onChange={(e) =>
                      onChangeConfig({ ...config, customInstructions: e.target.value })
                    }
                    placeholder="Add any custom rules, e.g., highlight dates and action owners..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            )}

            {/* Primary CTA */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {wordCount === 0
                  ? 'Enter or paste text above (20+ words) to generate a summary'
                  : !canSummarize && !isSummarizing && wordCount < 20
                    ? `Enter ${20 - wordCount} more words to summarize`
                    : 'Grounded with source excerpts · Ctrl+Enter'}
              </span>
              <button
                type="button"
                onClick={() => void onSummarize(false)}
                disabled={!canSummarize}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isSummarizing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Summarizing...</span>
                  </>
                ) : (
                  <span>Generate Summary</span>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: Summary Preview, Compare, Word Cloud & Exports */}
        <section
          aria-label="Summary Preview"
          className="xl:col-span-6 flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
        >
          {/* Output Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3">
            <div
              role="tablist"
              aria-label="Output views"
              className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 overflow-x-auto"
            >
              {(
                [
                  { id: 'summary', label: 'Summary', show: true },
                  { id: 'compare', label: 'Compare', show: Boolean(currentSummary) },
                  { id: 'wordcloud', label: 'Word Cloud', show: wordCount > 0 || Boolean(currentSummary) },
                  { id: 'markdown', label: 'Markdown', show: Boolean(currentSummary) },
                  { id: 'prompt', label: 'Prompt', show: Boolean(currentSummary) },
                ] as const
              )
                .filter((t) => t.show)
                .map((tab) => (
                  <button
                    key={tab.id}
                    role="tab"
                    type="button"
                    aria-selected={activeTab === tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === tab.id
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
            </div>

            {currentSummary && !isSummarizing && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void onSummarize(true)}
                  disabled={!canSummarize}
                  title="Regenerate fresh summary bypassing cache"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Regenerate</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setExportMenuOpen((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export</span>
                    <ChevronDown className="h-3 w-3 text-slate-400" />
                  </button>
                  {exportMenuOpen && (
                    <div className="absolute right-0 z-20 mt-1.5 w-44 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-1 shadow-lg">
                      <button
                        type="button"
                        onClick={() => {
                          exportSummaryPdf(currentSummary);
                          setExportMenuOpen(false);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Download PDF (.pdf)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void exportSummaryDocx(currentSummary);
                          setExportMenuOpen(false);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Download Word (.docx)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          exportSummaryMarkdown(currentSummary);
                          setExportMenuOpen(false);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Download Markdown (.md)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          exportSummaryTxt(currentSummary);
                          setExportMenuOpen(false);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Download Plain Text (.txt)
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Analytics & Quick Translation Bar */}
          {currentSummary && !isSummarizing && activeTab !== 'wordcloud' && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 px-5 py-2.5 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span>
                  <strong className="text-slate-900 dark:text-slate-100">
                    {currentSummary.stats.sourceWords.toLocaleString()}
                  </strong>{' '}
                  →{' '}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {currentSummary.stats.summaryWords.toLocaleString()}
                  </strong>{' '}
                  words
                </span>
                <span aria-hidden="true">·</span>
                <strong className="text-blue-700 dark:text-blue-400">
                  {currentSummary.stats.reductionPercent}% shorter
                </strong>
                <span aria-hidden="true">·</span>
                <span>{currentSummary.stats.keyPointsCount} key points</span>
                <span aria-hidden="true">·</span>
                <span>
                  {currentSummary.stats.timeSavedMinutes > 0
                    ? `${currentSummary.stats.timeSavedMinutes} min saved`
                    : `${currentSummary.stats.summaryReadMinutes} min read`}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                  {currentSummary.durationMs < 50
                    ? `${Math.max(1, currentSummary.durationMs)}ms instant`
                    : `${(currentSummary.durationMs / 1000).toFixed(2)}s`}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <select
                  aria-label="Translate summary language"
                  value={translateTarget}
                  onChange={(e) => setTranslateTarget(e.target.value)}
                  className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-[11px] text-slate-800 dark:text-slate-200"
                >
                  {OUTPUT_LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void handleTranslate()}
                  disabled={isTranslating}
                  className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
                >
                  {isTranslating ? 'Translating...' : 'Translate'}
                </button>
              </div>
            </div>
          )}

          {translateError && (
            <div className="border-b border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-5 py-2 text-xs text-red-800 dark:text-red-300">
              {translateError}
            </div>
          )}

          {/* Output Body */}
          <div className="flex-1 overflow-y-auto p-6">
            {isSummarizing ? (
              <div className="space-y-5" role="status" aria-live="polite">
                <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-300">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-700 dark:text-blue-400" />
                  <span>
                    {wordCount > 3800
                      ? 'Running hierarchical section-by-section summarization and fact verification...'
                      : 'Analyzing document structure and generating grounded summary...'}
                  </span>
                </div>
                <div className="space-y-3 pt-2">
                  <div className="h-7 w-3/4 rounded bg-slate-100 dark:bg-slate-800" />
                  <div className="h-14 w-full rounded-lg bg-slate-100 dark:bg-slate-800" />
                  <div className="h-4 w-full rounded bg-slate-100 dark:bg-slate-800" />
                  <div className="h-4 w-11/12 rounded bg-slate-100 dark:bg-slate-800" />
                  <div className="h-4 w-4/5 rounded bg-slate-100 dark:bg-slate-800" />
                </div>
              </div>
            ) : activeTab === 'wordcloud' && (wordCount > 0 || currentSummary) ? (
              <WordCloudPanel
                text={sourceText.trim() || currentSummary?.sourceText || ''}
                sourceLabel={documentName || 'Source document'}
                theme={theme}
                onFocusTerm={(term) => {
                  setShowAdvancedPrompt(true);
                  const prev = config.priorityTopics.trim();
                  if (!prev.toLowerCase().includes(term.toLowerCase())) {
                    onChangeConfig({
                      ...config,
                      priorityTopics: prev ? `${prev}, ${term}` : term,
                    });
                  }
                }}
              />
            ) : error ? (
              <div
                role="alert"
                className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/40 p-5 space-y-3"
              >
                <div className="flex items-start gap-3">
                  <AlertCircle className="h-5 w-5 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-red-900 dark:text-red-200">
                      Summarization failed
                    </h3>
                    <p className="text-sm text-red-800 dark:text-red-300">{error}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void onSummarize()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-red-900 dark:text-red-200 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            ) : !currentSummary ? (
              <div className="flex h-full flex-col justify-between py-2">
                <div className="space-y-3 max-w-lg">
                  <FileText className="h-6 w-6 text-slate-400" aria-hidden="true" />
                  <h3 className="font-serif text-xl font-semibold text-slate-900 dark:text-slate-100">
                    Ready to summarize your document
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Paste text or upload PDF, DOCX, TXT, or scanned files on the left. Choose from
                    5 lengths, 6 styles, custom prompt instructions, and 10 output languages—or
                    click the Word Cloud tab to inspect frequent terms right away.
                  </p>
                </div>

                <div className="mt-8 border-t border-slate-200 dark:border-slate-800 pt-5 space-y-2.5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Quick-load a sample article
                  </p>
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
                    {SAMPLE_DOCUMENTS.map((sample) => (
                      <button
                        key={sample.id}
                        type="button"
                        onClick={() => onSelectSample(sample)}
                        className="group flex w-full items-center justify-between gap-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 px-2 -mx-2 rounded cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 group-hover:text-blue-700 dark:group-hover:text-blue-400 truncate">
                            {sample.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {sample.category} · {sample.readTime}
                          </p>
                        </div>
                        <span className="text-xs font-medium text-blue-700 dark:text-blue-400 shrink-0">
                          Load
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : activeTab === 'summary' ? (
              <article className="space-y-6 max-w-[68ch]">
                <header className="space-y-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {currentSummary.summary.detectedLanguage} →{' '}
                    {currentSummary.summary.outputLanguage} ·{' '}
                    {currentSummary.summary.pipelineMode === 'hierarchical'
                      ? `Hierarchical (${currentSummary.summary.chunkCount} sections)`
                      : 'Direct synthesis'}
                  </div>
                  <h3 className="font-serif text-2xl font-semibold leading-snug text-slate-900 dark:text-slate-100">
                    {currentSummary.summary.title}
                  </h3>
                  {currentSummary.summary.tldr && (
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-4 py-3">
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Executive Takeaway
                      </p>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                        {currentSummary.summary.tldr}
                      </p>
                    </div>
                  )}
                </header>

                <div className="space-y-3 text-[15px] leading-[1.7] text-slate-700 dark:text-slate-300">
                  {currentSummary.summary.overview
                    .split(/\n\s*\n/)
                    .filter(Boolean)
                    .map((para, idx) => (
                      <p key={idx}>{para}</p>
                    ))}
                </div>

                {currentSummary.summary.sections.length > 0 && (
                  <div className="space-y-5 border-t border-slate-200 dark:border-slate-800 pt-5">
                    {currentSummary.summary.sections.map((sec, idx) => (
                      <div key={`${sec.heading}-${idx}`} className="space-y-2">
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {sec.heading}
                        </h4>
                        <ul className="space-y-2 text-[14.5px] leading-relaxed text-slate-700 dark:text-slate-300">
                          {sec.points.map((pt, pIdx) => (
                            <li key={pIdx} className="flex items-start gap-2.5">
                              <span
                                aria-hidden="true"
                                className="mt-2 h-1.5 w-1.5 rounded-full bg-slate-400 shrink-0"
                              />
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}

                {currentSummary.summary.conclusions.length > 0 && (
                  <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-2">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Main Conclusions
                    </h4>
                    <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                      {currentSummary.summary.conclusions.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span className="mt-2 h-1.5 w-1.5 rounded-full bg-blue-600 shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {currentSummary.summary.recommendations.length > 0 && (
                  <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-2">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Recommendations
                    </h4>
                    <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                      {currentSummary.summary.recommendations.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span className="mt-2 h-1.5 w-1.5 rounded-full bg-emerald-600 shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {currentSummary.summary.keyMetrics.length > 0 && (
                  <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-3">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Preserved Figures & Dates
                    </h4>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
                      {currentSummary.summary.keyMetrics.map((m, idx) => (
                        <div
                          key={idx}
                          className="flex items-baseline justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-2"
                        >
                          <dt className="text-xs text-slate-600 dark:text-slate-400">
                            {m.label}
                          </dt>
                          <dd className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100 tabular-nums text-right">
                            {m.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}

                {currentSummary.summary.sourceExcerpts.length > 0 && (
                  <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-3">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Verified Source Excerpts
                    </h4>
                    <div className="space-y-3">
                      {currentSummary.summary.sourceExcerpts.map((src, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3.5 space-y-1"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {src.claim}
                            </p>
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                              {src.reference}
                            </span>
                          </div>
                          <p className="text-xs italic text-slate-600 dark:text-slate-400 leading-relaxed">
                            &ldquo;{src.excerpt}&rdquo;
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            ) : activeTab === 'compare' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 h-full">
                <div className="space-y-2 border-r-0 md:border-r border-slate-200 dark:border-slate-800 md:pr-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    Original Source ({currentSummary.stats.sourceWords.toLocaleString()} words)
                  </p>
                  <div className="max-h-[520px] overflow-y-auto text-xs leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                    {currentSummary.sourceText || sourceText}
                  </div>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                    Generated Summary ({currentSummary.stats.summaryWords.toLocaleString()} words ·{' '}
                    {currentSummary.stats.reductionPercent}% shorter)
                  </p>
                  <div className="max-h-[520px] overflow-y-auto space-y-3 text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                    <p className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {currentSummary.summary.title}
                    </p>
                    <p className="font-medium">{currentSummary.summary.tldr}</p>
                    <p>{currentSummary.summary.overview}</p>
                    {currentSummary.summary.sections.map((s, idx) => (
                      <div key={idx} className="space-y-1">
                        <p className="font-semibold">{s.heading}</p>
                        <ul className="list-disc pl-4 space-y-1">
                          {s.points.map((pt, pIdx) => (
                            <li key={pIdx}>{pt}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : activeTab === 'markdown' ? (
              <pre className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                {markdownText}
              </pre>
            ) : (
              <div className="space-y-4">
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Prompt Engineering Blueprint
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Model: <span className="font-mono">{currentSummary.promptUsed.model}</span> ·{' '}
                    {currentSummary.promptUsed.pipelineNote}
                  </p>
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    System Instruction
                  </p>
                  <pre className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                    {currentSummary.promptUsed.systemInstruction}
                  </pre>
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    User Prompt
                  </p>
                  <pre className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                    {currentSummary.promptUsed.userPrompt}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
