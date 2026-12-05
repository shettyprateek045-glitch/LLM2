import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Download,
  Eye,
  LogOut,
  Moon,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import {
  exportSummaryDocx,
  exportSummaryMarkdown,
  exportSummaryPdf,
  exportSummaryTxt,
} from '../../lib/exporters.ts';
import { fetchDocumentById, formatBytes } from '../../lib/platformApi.ts';
import {
  DEFAULT_SUMMARY_CONFIG,
  OUTPUT_LANGUAGE_OPTIONS,
  SUMMARY_LENGTH_OPTIONS,
  SUMMARY_STYLE_OPTIONS,
  SUMMARY_TONE_OPTIONS,
  TARGET_AUDIENCE_OPTIONS,
} from '../../shared/platform.ts';
import type {
  DocumentRecord,
  DocumentSummaryMeta,
  PromptTemplate,
  SummaryConfig,
  SummaryLength,
  SummaryRecord,
  SummaryStyle,
  SummaryTone,
  TargetAudience,
  UserProfile,
} from '../../shared/platform.ts';

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   1. PROMPT LIBRARY VIEW
   ═══════════════════════════════════════════════════════════════════════════ */
interface PromptLibraryViewProps {
  templates: PromptTemplate[];
  onSaveTemplate: (
    name: string,
    description: string,
    config: SummaryConfig,
    id?: string
  ) => Promise<void>;
  onDeleteTemplate: (id: string) => Promise<void>;
  onApplyTemplate: (template: PromptTemplate) => void;
}

export function PromptLibraryView({
  templates,
  onSaveTemplate,
  onDeleteTemplate,
  onApplyTemplate,
}: PromptLibraryViewProps) {
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [config, setConfig] = useState<SummaryConfig>({ ...DEFAULT_SUMMARY_CONFIG });
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (tpl) =>
        tpl.name.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.config.style.toLowerCase().includes(q) ||
        tpl.config.audience.toLowerCase().includes(q) ||
        tpl.config.customInstructions.toLowerCase().includes(q)
    );
  }, [templates, searchQuery]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onSaveTemplate(name.trim(), description.trim(), config, editingId);
      setEditingId(undefined);
      setName('');
      setDescription('');
      setConfig({ ...DEFAULT_SUMMARY_CONFIG });
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (tpl: PromptTemplate) => {
    setEditingId(tpl.id);
    setName(tpl.name);
    setDescription(tpl.description);
    setConfig({ ...tpl.config });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1 border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100">
          Prompt Library & Summarization Templates
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Build reusable prompt presets with exact length, style, tone, target audience, language,
          and topic priority rules.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Create / Edit Template Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {editingId ? 'Edit Prompt Template' : 'Create Prompt Template'}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(undefined);
                  setName('');
                  setDescription('');
                  setConfig({ ...DEFAULT_SUMMARY_CONFIG });
                }}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
              >
                Cancel edit
              </button>
            )}
          </div>

          <div className="space-y-3">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Template name (e.g., Clinical Trial Digest)"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description of when to use this template"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={config.length}
                onChange={(e) =>
                  setConfig({ ...config, length: e.target.value as SummaryLength })
                }
                aria-label="Template length"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                {SUMMARY_LENGTH_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    Length: {o.label}
                  </option>
                ))}
              </select>
              <select
                value={config.style}
                onChange={(e) =>
                  setConfig({ ...config, style: e.target.value as SummaryStyle })
                }
                aria-label="Template style"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                {SUMMARY_STYLE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    Style: {o.label}
                  </option>
                ))}
              </select>
              <select
                value={config.tone}
                onChange={(e) =>
                  setConfig({ ...config, tone: e.target.value as SummaryTone })
                }
                aria-label="Template tone"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                {SUMMARY_TONE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    Tone: {o.label}
                  </option>
                ))}
              </select>
              <select
                value={config.audience}
                onChange={(e) =>
                  setConfig({ ...config, audience: e.target.value as TargetAudience })
                }
                aria-label="Template audience"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                {TARGET_AUDIENCE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    Audience: {o.label}
                  </option>
                ))}
              </select>
            </div>

            <select
              value={config.outputLanguage}
              onChange={(e) => setConfig({ ...config, outputLanguage: e.target.value })}
              aria-label="Output language"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
            >
              {OUTPUT_LANGUAGE_OPTIONS.map((lang) => (
                <option key={lang} value={lang}>
                  Language: {lang}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={config.priorityTopics}
              onChange={(e) => setConfig({ ...config, priorityTopics: e.target.value })}
              placeholder="Priority topics (comma separated)"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={config.excludedTopics}
              onChange={(e) => setConfig({ ...config, excludedTopics: e.target.value })}
              placeholder="Excluded topics (optional)"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
            <textarea
              rows={3}
              value={config.customInstructions}
              onChange={(e) => setConfig({ ...config, customInstructions: e.target.value })}
              placeholder="Custom system instructions for this template..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <button
            type="submit"
            disabled={saving || !name.trim()}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{editingId ? 'Update Template' : 'Save Template'}</span>
          </button>
        </form>

        {/* Saved Templates List */}
        <div className="lg:col-span-7 space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search prompt templates by name, style, audience, or instruction..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-2 pl-9 pr-3 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
          {filteredTemplates.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No prompt templates match &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            filteredTemplates.map((tpl) => (
            <div
              key={tpl.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {tpl.name}
                  </h3>
                  {tpl.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {tpl.description}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onApplyTemplate(tpl)}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                  >
                    <span>Use Template</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(tpl)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteTemplate(tpl.id)}
                    aria-label={`Delete ${tpl.name}`}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                Length: {tpl.config.length} · Style: {tpl.config.style} · Tone: {tpl.config.tone} ·
                Audience: {tpl.config.audience} · Language: {tpl.config.outputLanguage}
              </p>
              {tpl.config.customInstructions && (
                <p className="text-xs text-slate-700 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-2">
                  {tpl.config.customInstructions}
                </p>
              )}
            </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   2. SAVED DOCUMENTS LIBRARY VIEW
   ═══════════════════════════════════════════════════════════════════════════ */
interface SavedDocumentsViewProps {
  documents: DocumentSummaryMeta[];
  onUploadFile: (file: File) => Promise<void>;
  onOpenInSummarizer: (docId: string) => void;
  onOpenInChat: (docId: string) => void;
  onDeleteDocument: (docId: string) => Promise<void>;
}

export function SavedDocumentsView({
  documents,
  onUploadFile,
  onOpenInSummarizer,
  onOpenInChat,
  onDeleteDocument,
}: SavedDocumentsViewProps) {
  const [query, setQuery] = useState('');
  const [previewDoc, setPreviewDoc] = useState<DocumentRecord | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.fileType.toLowerCase().includes(q) ||
        d.detectedLanguage.toLowerCase().includes(q)
    );
  }, [documents, query]);

  const handleOpenPreview = async (id: string) => {
    setLoadingPreview(true);
    try {
      const full = await fetchDocumentById(id);
      setPreviewDoc(full);
    } finally {
      setLoadingPreview(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="space-y-1">
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100">
            Saved Document Library
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Manage uploaded PDFs, DOCX files, scanned OCR documents, and saved articles with full
            preview and deletion controls.
          </p>
        </div>

        <label className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer whitespace-nowrap shrink-0">
          <Plus className="h-3.5 w-3.5" />
          <span>Upload Document</span>
          <input
            type="file"
            accept=".pdf,.docx,.txt,.md,.markdown,.csv,.json,.html,.png,.jpg,.jpeg,.webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onUploadFile(f);
              e.target.value = '';
            }}
            className="hidden"
          />
        </label>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search documents by name, format, or language..."
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-2 pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100"
        />
      </div>

      {documents.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
          <h2 className="font-serif text-xl font-semibold text-slate-900 dark:text-slate-100">
            No saved documents yet
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Upload a PDF, DOCX, TXT, or scanned image above to extract text, detect language, and
            index chunks automatically.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <th className="py-3 pl-5 pr-4">Document</th>
                <th className="px-4 py-3">Format & Language</th>
                <th className="px-4 py-3 text-right">Pages / Words / Chars</th>
                <th className="px-4 py-3 text-right">Uploaded</th>
                <th className="py-3 pl-4 pr-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filtered.map((doc) => (
                <tr
                  key={doc.id}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3.5 pl-5 pr-4 max-w-sm">
                    <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {doc.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                      {doc.previewText}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {doc.fileType} · {doc.detectedLanguage}
                    {doc.ocrApplied ? ' · OCR' : ''} · {formatBytes(doc.sizeBytes)}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                    {doc.pageCount}p · {doc.wordCount.toLocaleString()}w ·{' '}
                    {doc.charCount.toLocaleString()}c
                  </td>
                  <td className="px-4 py-3.5 text-right text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                    {formatDate(doc.createdAt)}
                  </td>
                  <td className="py-3.5 pl-4 pr-5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleOpenPreview(doc.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Preview</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenInSummarizer(doc.id)}
                        className="rounded-md bg-blue-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                      >
                        Summarize
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenInChat(doc.id)}
                        className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Chat
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteDocument(doc.id)}
                        aria-label={`Delete ${doc.name}`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Full Document Preview Modal */}
      {(previewDoc || loadingPreview) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="max-h-[85vh] w-full max-w-3xl flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {previewDoc?.name ?? 'Loading document preview...'}
                </h3>
                {previewDoc && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {previewDoc.fileType} · {previewDoc.pageCount} pages ·{' '}
                    {previewDoc.wordCount.toLocaleString()} words · {previewDoc.detectedLanguage}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                aria-label="Close document preview"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
              {previewDoc?.text ?? 'Loading...'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   3. SUMMARY HISTORY VIEW
   ═══════════════════════════════════════════════════════════════════════════ */
interface SummaryHistoryViewProps {
  summaries: SummaryRecord[];
  onOpenSummary: (record: SummaryRecord) => void;
  onDeleteSummary: (id: string) => Promise<void>;
  onClearHistory: () => Promise<void>;
}

export function SummaryHistoryView({
  summaries,
  onOpenSummary,
  onDeleteSummary,
  onClearHistory,
}: SummaryHistoryViewProps) {
  const [query, setQuery] = useState('');
  const [lengthFilter, setLengthFilter] = useState<'all' | SummaryLength>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return summaries.filter((item) => {
      if (lengthFilter !== 'all' && item.config.length !== lengthFilter) return false;
      if (!q) return true;
      return (
        item.summary.title.toLowerCase().includes(q) ||
        item.documentName.toLowerCase().includes(q) ||
        item.summary.tldr.toLowerCase().includes(q)
      );
    });
  }, [summaries, query, lengthFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="space-y-1">
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100">
            Summary History
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Search, reopen, or export any previously generated summary in PDF, DOCX, Markdown, or
            plain text.
          </p>
        </div>

        {summaries.length > 0 && (
          <div className="flex items-center gap-2">
            {confirmClear ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    void onClearHistory();
                    setConfirmClear(false);
                  }}
                  className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Confirm Clear All
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Clear History
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search summaries by title or source..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-2 pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>

        <select
          aria-label="Filter by length"
          value={lengthFilter}
          onChange={(e) => setLengthFilter(e.target.value as 'all' | SummaryLength)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200"
        >
          <option value="all">All Lengths</option>
          {SUMMARY_LENGTH_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      {summaries.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500">
          No summaries saved yet. Generate your first summary in the Text Summarizer.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <th className="py-3 pl-5 pr-4">Summary & Source</th>
                <th className="px-4 py-3">Config</th>
                <th className="px-4 py-3 text-right">Compression</th>
                <th className="px-4 py-3 text-right">Created</th>
                <th className="py-3 pl-4 pr-5 text-right">Export & Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filtered.map((item) => (
                <tr
                  key={item.id}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3.5 pl-5 pr-4 max-w-md">
                    <button
                      type="button"
                      onClick={() => onOpenSummary(item)}
                      className="text-left group cursor-pointer"
                    >
                      <p className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-700 dark:group-hover:text-blue-400">
                        {item.summary.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                        {item.documentName} · {item.summary.tldr}
                      </p>
                    </button>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {item.config.length} · {item.config.style} · {item.summary.outputLanguage}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                    {item.stats.sourceWords.toLocaleString()} →{' '}
                    {item.stats.summaryWords.toLocaleString()}w (-{item.stats.reductionPercent}%)
                  </td>
                  <td className="px-4 py-3.5 text-right text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                    {formatDate(item.createdAt)}
                  </td>
                  <td className="py-3.5 pl-4 pr-5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onOpenSummary(item)}
                        className="rounded-md bg-blue-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => exportSummaryPdf(item)}
                        title="Download PDF"
                        className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => void exportSummaryDocx(item)}
                        title="Download DOCX"
                        className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        DOCX
                      </button>
                      <button
                        type="button"
                        onClick={() => exportSummaryMarkdown(item)}
                        title="Download Markdown"
                        className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        MD
                      </button>
                      <button
                        type="button"
                        onClick={() => exportSummaryTxt(item)}
                        title="Download TXT"
                        className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteSummary(item.id)}
                        aria-label={`Delete ${item.summary.title}`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   4. SETTINGS, ACCOUNT & PLATFORM DOCS VIEW
   ═══════════════════════════════════════════════════════════════════════════ */
interface SettingsViewProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
  defaultConfig: SummaryConfig;
  onUpdateDefaultConfig: (next: SummaryConfig) => void;
  user: UserProfile | null;
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (name: string, email: string, password: string) => Promise<void>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  onLogout: () => Promise<void>;
  onOpenAuthPage: () => void;
}

export function SettingsView({
  theme,
  onToggleTheme,
  reducedMotion,
  onToggleReducedMotion,
  defaultConfig,
  onUpdateDefaultConfig,
  user,
  onLogin,
  onRegister,
  onChangePassword,
  onDeleteAccount,
  onLogout,
  onOpenAuthPage,
}: SettingsViewProps) {
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [prefSaved, setPrefSaved] = useState(false);

  const [currentPwd, setCurrentPwd] = useState('');
  const [nextPwd, setNextPwd] = useState('');
  const [pwdStatus, setPwdStatus] = useState<string | null>(null);
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    try {
      if (authTab === 'register') {
        await onRegister(name, email, password);
      } else {
        await onLogin(email, password);
      }
      setPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleChangePwdSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPwdError(null);
    setPwdStatus(null);
    try {
      await onChangePassword(currentPwd, nextPwd);
      setCurrentPwd('');
      setNextPwd('');
      setPwdStatus('Password updated successfully.');
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : 'Unable to change password.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="space-y-1 border-b border-slate-200 dark:border-white/10 pb-5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          Profile, Settings & API Reference
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Manage theme, 3D motion accessibility, workspace defaults, account security, and backend
          API endpoints.
        </p>
      </div>

      {/* Theme, 3D Motion & Default Summarization Preferences */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-slate-200 dark:border-[#813BFF]/25 bg-white dark:bg-[#0D1236] p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Appearance, 3D Motion & Defaults
          </h2>

          <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/10 pb-3.5">
            <div>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Interface Theme
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Currently using {theme === 'dark' ? 'Futuristic Dark Mode' : 'Light Mode'}
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-white/15 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-white/10 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/10 pb-3.5">
            <div>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                3D Motion & WebGL Effects
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {reducedMotion ? 'Static fallback active (battery saver)' : 'Interactive Three.js 3D active'}
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleReducedMotion}
              className="rounded-lg border border-slate-300 dark:border-white/15 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-white/10 cursor-pointer"
            >
              {reducedMotion ? 'Enable 3D' : 'Reduce Motion'}
            </button>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Default Summary Length
              </label>
              <select
                value={defaultConfig.length}
                onChange={(e) => {
                  onUpdateDefaultConfig({
                    ...defaultConfig,
                    length: e.target.value as SummaryLength,
                  });
                  setPrefSaved(true);
                  window.setTimeout(() => setPrefSaved(false), 1500);
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#080B24] px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {SUMMARY_LENGTH_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label} ({o.targetWords})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Default Output Language
              </label>
              <select
                value={defaultConfig.outputLanguage}
                onChange={(e) => {
                  onUpdateDefaultConfig({
                    ...defaultConfig,
                    outputLanguage: e.target.value,
                  });
                  setPrefSaved(true);
                  window.setTimeout(() => setPrefSaved(false), 1500);
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#080B24] px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {OUTPUT_LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>

            {prefSaved && (
              <p className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-[#27E5FF]">
                <Check className="h-3.5 w-3.5" />
                <span>Preferences updated</span>
              </p>
            )}
          </div>
        </section>

        {/* Account Authentication & Security */}
        <section className="rounded-2xl border border-slate-200 dark:border-[#813BFF]/25 bg-white dark:bg-[#0D1236] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Account & Security
            </h2>
            {!user && (
              <button
                type="button"
                onClick={onOpenAuthPage}
                className="text-xs font-semibold text-blue-700 dark:text-[#27E5FF] hover:underline cursor-pointer"
              >
                Open Full 3D Login
              </button>
            )}
          </div>

          {user ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#080B24] p-4 space-y-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{user.name}</p>
                <p className="text-xs text-slate-600 dark:text-slate-300">{user.email}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Plan: {(user.plan || 'free').toUpperCase()} ·{' '}
                  {user.emailVerified ? 'Email verified' : 'Private session active'}
                </p>
              </div>

              {/* Change Password */}
              <form onSubmit={(e) => void handleChangePwdSubmit(e)} className="space-y-2.5 border-t border-slate-200 dark:border-white/10 pt-3">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Change Password
                </p>
                <input
                  type="password"
                  required
                  value={currentPwd}
                  onChange={(e) => setCurrentPwd(e.target.value)}
                  placeholder="Current password"
                  className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#080B24] px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={nextPwd}
                  onChange={(e) => setNextPwd(e.target.value)}
                  placeholder="New password (8+ characters)"
                  className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#080B24] px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                />
                {pwdError && <p className="text-xs text-rose-500">{pwdError}</p>}
                {pwdStatus && <p className="text-xs text-emerald-500">{pwdStatus}</p>}
                <button
                  type="submit"
                  className="rounded-lg bg-[#813BFF] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
                >
                  Update Password
                </button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => void onLogout()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-white/15 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>

                {confirmDelete ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDelete(false);
                        void onDeleteAccount();
                      }}
                      className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="text-xs text-slate-400 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    Delete Account
                  </button>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 dark:bg-[#080B24] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setAuthError(null);
                  }}
                  className={`rounded-md py-1.5 text-xs font-semibold cursor-pointer ${
                    authTab === 'login'
                      ? 'bg-white dark:bg-[#813BFF] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('register');
                    setAuthError(null);
                  }}
                  className={`rounded-md py-1.5 text-xs font-semibold cursor-pointer ${
                    authTab === 'register'
                      ? 'bg-white dark:bg-[#813BFF] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {authTab === 'register' && (
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#080B24] px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              )}
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#080B24] px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min. 8 characters)"
                className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#080B24] px-3 py-2 text-xs text-slate-900 dark:text-white"
              />

              {authError && (
                <div className="flex items-start gap-1.5 text-xs text-rose-600 dark:text-rose-400">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-lg bg-gradient-to-r from-[#813BFF] to-[#18BFFF] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {authLoading
                  ? 'Please wait...'
                  : authTab === 'register'
                    ? 'Create Private Workspace Account'
                    : 'Sign In'}
              </button>
            </form>
          )}
        </section>
      </div>

      {/* REST API Reference */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Backend REST API Reference
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-4">Endpoint</th>
                <th className="py-2">Capability</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono text-[11px]">
              {[
                ['POST /api/documents/upload', 'Extract text from PDF (OCR), DOCX, TXT, MD, CSV, or scanned images'],
                ['POST /api/summarize', 'Adaptive direct or hierarchical summarization with 5 lengths & 6 styles'],
                ['POST /api/translate-summary', 'Translate structured summaries across 10 languages'],
                ['POST /api/analyze', 'Extract keywords, topics, statistics, dates, definitions, methodologies, findings'],
                ['POST /api/multi-analyze', 'Multi-document synthesis, contradiction detection, and comparative matrix'],
                ['POST /api/research-analyze', 'Structured 10-field academic research paper analysis'],
                ['POST /api/chat', 'Grounded RAG Q&A using gemini-embedding-2 cosine similarity + citations'],
                ['POST /api/write', '10 AI writing & study modes including flashcards and quizzes'],
                ['GET/POST/DELETE /api/templates', 'Manage reusable custom prompt templates'],
              ].map(([route, desc]) => (
                <tr key={route}>
                  <td className="py-2 pr-4 font-semibold text-blue-700 dark:text-blue-400 whitespace-nowrap">
                    {route}
                  </td>
                  <td className="py-2 font-sans text-xs text-slate-600 dark:text-slate-400">
                    {desc}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
