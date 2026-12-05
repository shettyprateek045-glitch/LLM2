import { useMemo, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  FileSearch,
  FileText,
  GraduationCap,
  Layers,
  Link2,
  Loader2,
  MessageSquareText,
  PenLine,
  Upload,
} from 'lucide-react';
import { SAMPLE_DOCUMENTS } from '../../data/samples.ts';
import type { SampleDocument } from '../../data/samples.ts';
import { formatBytes } from '../../lib/platformApi.ts';
import type {
  DocumentSummaryMeta,
  SummaryRecord,
  UserProfile,
  WorkspaceAnalytics,
} from '../../shared/platform.ts';
import type { DashboardSection } from '../SidebarLayout.tsx';
import { Scene3D } from '../three/Scene3D.tsx';

interface HomeViewProps {
  user: UserProfile | null;
  analytics: WorkspaceAnalytics;
  documents: DocumentSummaryMeta[];
  summaries: SummaryRecord[];
  isUploading: boolean;
  uploadError: string | null;
  reducedMotion: boolean;
  theme: 'light' | 'dark';
  onUploadFile: (file: File) => Promise<void>;
  onImportUrl: (url: string) => Promise<void>;
  onLoadSample: (sample: SampleDocument) => void;
  onNavigate: (section: DashboardSection) => void;
  onOpenSummary: (record: SummaryRecord) => void;
  onOpenDocumentInSummarizer: (docId: string) => void;
}

const SAMPLE_CHART_DATA = [
  { name: 'Doc 1', sourceWords: 1850, summaryWords: 220, reduction: 88 },
  { name: 'Doc 2', sourceWords: 3200, summaryWords: 410, reduction: 87 },
  { name: 'Doc 3', sourceWords: 1400, summaryWords: 195, reduction: 86 },
  { name: 'Doc 4', sourceWords: 4600, summaryWords: 540, reduction: 88 },
  { name: 'Doc 5', sourceWords: 2450, summaryWords: 310, reduction: 87 },
];

export function HomeView({
  user,
  analytics,
  documents,
  summaries,
  isUploading,
  uploadError,
  reducedMotion,
  theme,
  onUploadFile,
  onImportUrl,
  onLoadSample,
  onNavigate,
  onOpenSummary,
  onOpenDocumentInSummarizer,
}: HomeViewProps) {
  const [dragActive, setDragActive] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [urlLoading, setUrlLoading] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const handleUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setUrlLoading(true);
    setUrlError(null);
    try {
      await onImportUrl(urlInput.trim());
      setUrlInput('');
    } catch (err) {
      setUrlError(err instanceof Error ? err.message : 'Unable to import URL.');
    } finally {
      setUrlLoading(false);
    }
  };

  const chartData = useMemo(() => {
    if (summaries.length === 0) return SAMPLE_CHART_DATA;
    return summaries
      .slice(0, 7)
      .reverse()
      .map((s, idx) => ({
        name:
          s.documentName.length > 14
            ? `${s.documentName.slice(0, 13)}…`
            : s.documentName || `Run ${idx + 1}`,
        sourceWords: s.stats.sourceWords,
        summaryWords: s.stats.summaryWords,
        reduction: s.stats.reductionPercent,
      }));
  }, [summaries]);

  const featureCards: ReadonlyArray<{
    id: DashboardSection;
    title: string;
    description: string;
    icon: typeof FileText;
  }> = [
    {
      id: 'summarizer',
      title: 'Text Summarizer',
      description: '5 lengths, 6 styles, custom prompts, and side-by-side verification.',
      icon: FileText,
    },
    {
      id: 'chat',
      title: 'Chat With Documents',
      description: 'Grounded RAG question answering with page references & excerpts.',
      icon: MessageSquareText,
    },
    {
      id: 'research',
      title: 'Research Paper Analyzer',
      description: 'Extract problem, methodology, datasets, results, and limitations.',
      icon: GraduationCap,
    },
    {
      id: 'multi-doc',
      title: 'Multi-Doc Comparison',
      description: 'Synthesize up to 5 files, spot contradictions, and compare evidence.',
      icon: Layers,
    },
    {
      id: 'study',
      title: 'AI Study Mode',
      description: 'Flashcards, MCQ quizzes, true/false drills, definitions & mind maps.',
      icon: BookOpen,
    },
    {
      id: 'writing',
      title: 'AI Writing Assistant',
      description: 'Grammar polish, executive emails, simplification, and expansion.',
      icon: PenLine,
    },
  ];

  const isDark = theme === 'dark';
  const axisTickColor = isDark ? '#94a3b8' : '#64748b';
  const gridStroke = isDark ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)';

  return (
    <div className="space-y-8">
      {/* Welcome Banner + 3D Holographic Document Visualization */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-[#813BFF]/30 bg-white dark:bg-gradient-to-br dark:from-[#171044]/90 dark:via-[#0E1338] dark:to-[#080B24] p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold text-blue-700 dark:text-[#27E5FF]">
              {user ? `Signed in as ${user.name}` : 'IntelliSummarize AI Overview'}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
              Welcome back! Your AI document assistant is ready.
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Upload documents, summarize lengthy content with hierarchical precision, interrogate
              findings through vector RAG chat, or transform reports into interactive study decks.
            </p>
          </div>

          {/* 4 Quick Action Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-xl bg-gradient-to-r from-[#813BFF] to-[#18BFFF] px-3.5 py-2.5 text-xs font-semibold text-white hover:opacity-95 transition-opacity text-center cursor-pointer whitespace-nowrap"
            >
              Upload Document
            </button>
            <button
              type="button"
              onClick={() => onNavigate('summarizer')}
              className="rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-white hover:border-[#27E5FF]/60 transition-colors text-center cursor-pointer whitespace-nowrap"
            >
              Summarize Text
            </button>
            <button
              type="button"
              onClick={() => onNavigate('chat')}
              className="rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-white hover:border-[#27E5FF]/60 transition-colors text-center cursor-pointer whitespace-nowrap"
            >
              Chat With AI
            </button>
            <button
              type="button"
              onClick={() => onNavigate('research')}
              className="rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-white hover:border-[#27E5FF]/60 transition-colors text-center cursor-pointer whitespace-nowrap"
            >
              Research Paper
            </button>
          </div>
        </div>

        {/* Interactive 3D Holographic Document Visualization */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-[#18BFFF]/30 bg-[#0b0f2e] overflow-hidden min-h-[260px] lg:min-h-[290px] shadow-[0_18px_50px_-22px_rgba(24,191,255,0.45)]">
          <Scene3D
            variant="dashboard-doc"
            reducedMotion={reducedMotion}
            className="h-full w-full min-h-[260px]"
          />
        </div>
      </section>

      {/* 4 Quantitative KPI Analytics Cards */}
      <section
        aria-label="Workspace metrics"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        {[
          {
            label: 'Total Documents',
            value: analytics.totalDocuments.toLocaleString(),
            detail: `${analytics.totalTemplates} saved prompt templates`,
          },
          {
            label: 'Summaries Generated',
            value: analytics.totalSummaries.toLocaleString(),
            detail: `${analytics.totalKeyPointsExtracted.toLocaleString()} key insights extracted`,
          },
          {
            label: 'Reading Time Saved',
            value:
              analytics.totalMinutesSaved >= 60
                ? `${(analytics.totalMinutesSaved / 60).toFixed(1)} hrs`
                : `${analytics.totalMinutesSaved} min`,
            detail: 'Estimated at 225 words / min',
          },
          {
            label: 'Avg. Compression',
            value:
              analytics.totalSummaries > 0
                ? `${analytics.averageCompressionPercent}%`
                : '—',
            detail: `${analytics.totalSourceWordsProcessed.toLocaleString()} words analyzed`,
          },
        ].map((metric) => (
          <div
            key={metric.label}
            className="rounded-2xl border border-slate-200 dark:border-[#813BFF]/25 bg-white dark:bg-[#0D1236] p-5 space-y-1.5"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {metric.label}
            </p>
            <p className="font-mono text-2xl sm:text-3xl font-bold text-slate-900 dark:text-[#27E5FF] tabular-nums">
              {metric.value}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {metric.detail}
            </p>
          </div>
        ))}
      </section>

      {/* Glowing Upload Zone + Interactive Recharts Analytics */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Glowing Document Upload + URL Import Card */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`lg:col-span-5 rounded-2xl border-2 border-dashed p-6 flex flex-col justify-between space-y-5 transition-colors ${
            dragActive
              ? 'border-[#27E5FF] bg-blue-50/70 dark:bg-[#18BFFF]/15'
              : 'border-slate-300 dark:border-[#813BFF]/45 bg-white dark:bg-[#0D1236]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt,.md,.markdown,.csv,.json,.html,.png,.jpg,.jpeg,.webp"
            onChange={handleFileChange}
            className="hidden"
          />

          <div className="flex flex-col items-center text-center space-y-3 pt-2">
            {isUploading ? (
              <div className="space-y-3 py-4" role="status">
                <Loader2 className="h-8 w-8 animate-spin text-[#27E5FF] mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Extracting text, running OCR & indexing chunks...
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Preparing document for summarization and vector RAG search
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#813BFF] to-[#18BFFF] text-white shadow-lg">
                  <Upload className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Drop a Document to Analyze
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    PDF (digital or scanned OCR), DOCX, TXT, Markdown, CSV, or images up to 12 MB
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-xl border border-slate-300 dark:border-[#27E5FF]/40 bg-white dark:bg-[#171044] px-4 py-2 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-[#813BFF]/30 transition-colors cursor-pointer"
                >
                  Choose File from Device
                </button>
              </>
            )}
          </div>

          {/* Public Article URL Importer */}
          <form
            onSubmit={(e) => void handleUrlSubmit(e)}
            className="border-t border-slate-200 dark:border-white/10 pt-4 space-y-2"
          >
            <label
              htmlFor="home-url-import"
              className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400"
            >
              Or import a public article URL
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Link2 className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  id="home-url-import"
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://example.org/article"
                  className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#080B24] pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-[#27E5FF] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={urlLoading || !urlInput.trim()}
                className="rounded-lg bg-[#813BFF] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {urlLoading ? 'Importing...' : 'Import'}
              </button>
            </div>
          </form>

          {(uploadError || urlError) && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-rose-500/40 bg-red-50 dark:bg-rose-950/50 px-3 py-2 text-xs text-red-800 dark:text-rose-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{uploadError || urlError}</span>
            </div>
          )}
        </div>

        {/* Interactive Summary Analytics Chart (Recharts) */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-[#813BFF]/25 bg-white dark:bg-[#0D1236] p-6 flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Document Compression & Activity Analytics
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {summaries.length > 0
                  ? 'Live source vs. summary word counts from your recent runs'
                  : 'Sample preview visualization — updates automatically as you generate summaries'}
              </p>
            </div>
            <span className="text-xs font-mono text-blue-700 dark:text-[#27E5FF]">
              {summaries.length > 0 ? 'Live Data' : 'Sample Preview'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 h-[230px]">
            <div className="h-full w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="name" tick={{ fill: axisTickColor, fontSize: 11 }} />
                  <YAxis tick={{ fill: axisTickColor, fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#080B24' : '#ffffff',
                      borderColor: isDark ? 'rgba(129,59,255,0.4)' : '#e2e8f0',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="sourceWords" name="Source Words" fill="#813BFF" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="summaryWords" name="Summary Words" fill="#27E5FF" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="h-full w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="reductionGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#18BFFF" stopOpacity={0.5} />
                      <stop offset="95%" stopColor="#18BFFF" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="name" tick={{ fill: axisTickColor, fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: axisTickColor, fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#080B24' : '#ffffff',
                      borderColor: isDark ? 'rgba(24,191,255,0.4)' : '#e2e8f0',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="reduction"
                    name="Compression %"
                    stroke="#27E5FF"
                    strokeWidth={2}
                    fill="url(#reductionGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>

      {/* AI-Powered Feature Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            AI Intelligence Workspaces
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('analyzer')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-[#27E5FF] hover:underline cursor-pointer"
          >
            <FileSearch className="h-3.5 w-3.5" />
            <span>Open Document Analyzer</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {featureCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onNavigate(card.id)}
                className="group card-3d-hover rounded-2xl border border-slate-200 dark:border-[#813BFF]/25 bg-white dark:bg-[#0D1236] p-5 text-left flex flex-col justify-between space-y-4 cursor-pointer"
              >
                <div className="space-y-2.5">
                  <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-gradient-to-br dark:from-[#813BFF]/30 dark:to-[#18BFFF]/20 dark:text-[#27E5FF]">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white group-hover:text-blue-700 dark:group-hover:text-[#27E5FF] transition-colors">
                    {card.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {card.description}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-[#27E5FF]">
                  <span>Open workspace</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Summaries & Saved Documents */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-[#813BFF]/25 bg-white dark:bg-[#0D1236] overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 px-5 py-3.5">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Recent Summaries
            </h2>
            {summaries.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="text-xs font-semibold text-blue-700 dark:text-[#27E5FF] hover:underline cursor-pointer"
              >
                View all
              </button>
            )}
          </div>

          {summaries.length === 0 ? (
            <div className="p-5 space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                No summaries yet. Load one of these curated long-form sample documents to test the
                live Gemini pipeline:
              </p>
              <div className="divide-y divide-slate-200 dark:divide-white/10 border-y border-slate-200 dark:border-white/10">
                {SAMPLE_DOCUMENTS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => onLoadSample(sample)}
                    className="group flex w-full items-center justify-between gap-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-white/5 px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white group-hover:text-blue-700 dark:group-hover:text-[#27E5FF] truncate">
                        {sample.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {sample.category} · {sample.readTime}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-blue-700 dark:text-[#27E5FF] whitespace-nowrap shrink-0">
                      Load & Summarize
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-white/10">
              {summaries.slice(0, 5).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenSummary(item)}
                  className="flex w-full items-start justify-between gap-4 px-5 py-3.5 text-left hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {item.summary.title}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1">
                      {item.summary.tldr}
                    </p>
                    <p className="text-xs text-slate-400 dark:text-slate-400 tabular-nums">
                      {item.documentName} · {item.config.length} · {item.config.style} ·{' '}
                      {new Date(item.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-blue-700 dark:text-[#27E5FF] tabular-nums whitespace-nowrap shrink-0">
                    -{item.stats.reductionPercent}%
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-[#813BFF]/25 bg-white dark:bg-[#0D1236] overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 px-5 py-3.5">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Saved Documents
            </h2>
            {documents.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="text-xs font-semibold text-blue-700 dark:text-[#27E5FF] hover:underline cursor-pointer"
              >
                Open library
              </button>
            )}
          </div>

          {documents.length === 0 ? (
            <div className="p-6 space-y-2">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                No uploaded files yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Drop a PDF, DOCX, TXT, or scanned image above (or import a public article URL) to
                unlock RAG chat, multi-document comparison, and Study Mode.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-white/10">
              {documents.slice(0, 5).map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onOpenDocumentInSummarizer(doc.id)}
                  className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {doc.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {doc.fileType} · {doc.pageCount} {doc.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                      {doc.wordCount.toLocaleString()} words · {formatBytes(doc.sizeBytes)}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
