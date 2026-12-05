import { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  Check,
  FileSearch,
  FileText,
  Globe,
  GraduationCap,
  Layers,
  Menu,
  MessageSquareText,
  PenLine,
  Send,
  Upload,
  X,
} from 'lucide-react';
import { submitContactInquiry } from '../lib/platformApi.ts';
import type { UserProfile, WorkspaceAnalytics } from '../shared/platform.ts';
import type { DashboardSection } from './SidebarLayout.tsx';
import { Scene3D } from './three/Scene3D.tsx';

interface LandingPageProps {
  user: UserProfile | null;
  analytics: WorkspaceAnalytics;
  reducedMotion: boolean;
  onOpenAuth: (initialMode: 'login' | 'signup') => void;
  onLaunchDashboard: (section?: DashboardSection) => void;
  onSelectPlan: (plan: 'free' | 'pro' | 'enterprise') => Promise<void>;
}

const FEATURES: ReadonlyArray<{
  title: string;
  description: string;
  section: DashboardSection;
  icon: typeof FileText;
  accent: string;
}> = [
  {
    title: 'AI Text Summarization',
    description:
      'Generate Very Short to Comprehensive summaries across six styles with hierarchical chunking for long reports.',
    section: 'summarizer',
    icon: FileText,
    accent: 'from-[#813BFF] to-[#18BFFF]',
  },
  {
    title: 'Document Intelligence',
    description:
      'Upload PDFs, scanned images via OCR, DOCX, and TXT files to extract statistics, entities, definitions, and word clouds.',
    section: 'analyzer',
    icon: FileSearch,
    accent: 'from-[#18BFFF] to-[#27E5FF]',
  },
  {
    title: 'Research Paper Analysis',
    description:
      'Extract problem statements, methodology, datasets, results, limitations, and future scope with verbatim source excerpts.',
    section: 'research',
    icon: GraduationCap,
    accent: 'from-[#813BFF] to-[#c084fc]',
  },
  {
    title: 'Chat With Documents',
    description:
      'Ask multi-document questions powered by vector embeddings and RAG retrieval with explicit page and section citations.',
    section: 'chat',
    icon: MessageSquareText,
    accent: 'from-[#18BFFF] to-[#813BFF]',
  },
  {
    title: 'AI Writing Assistant',
    description:
      'Rewrite prose, fix grammar, draft executive emails, simplify jargon, and expand outlines grounded in your source text.',
    section: 'writing',
    icon: PenLine,
    accent: 'from-[#27E5FF] to-[#18BFFF]',
  },
  {
    title: 'Multi-Document Comparison',
    description:
      'Compare up to five reports side by side to detect shared findings, divergences, and factual contradictions.',
    section: 'multi-doc',
    icon: Layers,
    accent: 'from-[#813BFF] to-[#27E5FF]',
  },
  {
    title: 'Smart Study Mode',
    description:
      'Turn lecture slides and papers into study notes, interactive flashcards, scored quizzes, true/false drills, and 3D-style mind maps.',
    section: 'study',
    icon: BookOpen,
    accent: 'from-[#18BFFF] to-[#34d399]',
  },
  {
    title: 'Multilingual Summarization',
    description:
      'Auto-detect source languages and synthesize or translate verified summaries across 10 major world languages.',
    section: 'summarizer',
    icon: Globe,
    accent: 'from-[#a855f7] to-[#18BFFF]',
  },
];

const STEPS = [
  {
    num: '01',
    title: 'Upload Your Document',
    description:
      'Drop PDFs, scanned pages, DOCX files, pasted articles, or public URLs directly into your workspace.',
  },
  {
    num: '02',
    title: 'AI Analyzes & Indexes',
    description:
      'Automatic OCR, language detection, logical chunking, and vector embeddings structure every page.',
  },
  {
    num: '03',
    title: 'Generate Intelligent Summaries',
    description:
      'Customize length, tone, audience, and reusable prompt templates with grounded claim verification.',
  },
  {
    num: '04',
    title: 'Chat, Study & Export',
    description:
      'Interrogate findings in RAG chat, create study decks or mind maps, and export formatted PDF or DOCX reports.',
  },
];

const TESTIMONIALS = [
  {
    quote:
      'Before IntelliSummarize AI, synthesizing twelve clinical PDFs for our literature review took three full afternoons. Multi-document comparison and verbatim excerpts cut that down to under forty minutes.',
    name: 'Dr. Elena Rostova',
    role: 'Principal Research Scientist',
    organization: 'Nordic BioLabs',
  },
  {
    quote:
      'Our policy analysts rely on the grounded RAG chat and executive brief templates every week. Knowing every figure links straight back to a page reference gives leadership complete confidence.',
    name: 'Marcus Vance',
    role: 'Director of Strategy',
    organization: 'Meridian Energy Group',
  },
  {
    quote:
      'Converting 60-page seminar readings into structured study notes, interactive flashcards, and visual mind maps transformed how I prepare for graduate exams.',
    name: 'Priya Nair',
    role: 'M.S. Computer Science Candidate',
    organization: 'Pacific Tech University',
  },
];

const PRICING_PLANS: ReadonlyArray<{
  id: 'free' | 'pro' | 'enterprise';
  name: string;
  monthlyPrice: string;
  annualPrice: string;
  summary: string;
  highlighted?: boolean;
  features: string[];
}> = [
  {
    id: 'free',
    name: 'Free',
    monthlyPrice: '$0',
    annualPrice: '$0',
    summary: 'Essential AI summarization and study tools for individual students and readers.',
    features: [
      'Up to 15 documents per month (PDF, DOCX, TXT)',
      '5 summary lengths & 6 summarization styles',
      'AI Study Mode (flashcards, quizzes, mind maps)',
      'Markdown, TXT & PDF export',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    monthlyPrice: '$19',
    annualPrice: '$15',
    summary: 'Full document intelligence for researchers, analysts, and knowledge teams.',
    highlighted: true,
    features: [
      'Unlimited PDF, DOCX & scanned OCR processing',
      'Multi-document comparison & contradiction detection',
      'Vector RAG Document Chat with page citations',
      'Research Paper Analyzer & custom Prompt Library',
      'Formatted PDF & DOCX executive report exports',
    ],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    monthlyPrice: '$49',
    annualPrice: '$39',
    summary: 'Dedicated workspace controls, custom prompt governance, and priority processing.',
    features: [
      'Everything in Pro with priority large-document pipelines',
      'Team-wide reusable prompt libraries & audit trails',
      'Private isolated workspaces & SSO-ready configuration',
      'Dedicated onboarding and API integration support',
    ],
  },
];

export function LandingPage({
  user,
  analytics,
  reducedMotion,
  onOpenAuth,
  onLaunchDashboard,
  onSelectPlan,
}: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [annualBilling, setAnnualBilling] = useState(true);
  const [planNotice, setPlanNotice] = useState<string | null>(null);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactError, setContactError] = useState<string | null>(null);
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactSubmitted, setContactSubmitted] = useState(false);

  const hasLiveUsage = analytics.totalSummaries > 0 || analytics.totalDocuments > 0;

  const statsItems = hasLiveUsage
    ? [
        { label: 'Workspace Documents', value: analytics.totalDocuments.toLocaleString() },
        { label: 'Summaries Generated', value: analytics.totalSummaries.toLocaleString() },
        { label: 'Languages Supported', value: '10' },
        { label: 'Reading Time Saved', value: `${analytics.totalMinutesSaved} min` },
      ]
    : [
        { label: 'Documents Processed (Sample)', value: '12,400+' },
        { label: 'Summaries Generated (Sample)', value: '38,900+' },
        { label: 'Languages Supported', value: '10' },
        { label: 'Avg. Reading Time Saved (Sample)', value: '74%' },
      ];

  const handlePlanClick = async (planId: 'free' | 'pro' | 'enterprise') => {
    setPlanNotice(null);
    if (!user) {
      onOpenAuth('signup');
      return;
    }
    try {
      await onSelectPlan(planId);
      setPlanNotice(`Your workspace is now set to the ${planId.toUpperCase()} plan.`);
    } catch {
      setPlanNotice('Unable to update plan right now. Please try again from Settings.');
    }
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);
    if (!contactName.trim() || contactName.trim().length < 2) {
      setContactError('Please enter your name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      setContactError('Please enter a valid email address.');
      return;
    }
    if (contactMessage.trim().length < 10) {
      setContactError('Please share a brief message (at least 10 characters).');
      return;
    }
    setContactSubmitting(true);
    try {
      await submitContactInquiry({
        name: contactName.trim(),
        email: contactEmail.trim(),
        message: contactMessage.trim(),
      });
      setContactSubmitted(true);
      setContactName('');
      setContactEmail('');
      setContactMessage('');
    } catch (err) {
      setContactError(
        err instanceof Error ? err.message : 'Unable to send message right now.'
      );
    } finally {
      setContactSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen futuristic-bg text-white overflow-x-hidden">
      {/* Sticky Glassmorphism Top Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#080B24]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            IntelliSummarize AI
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300"
          >
            <a href="#features" className="hover:text-[#27E5FF] transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-[#27E5FF] transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#pricing" className="hover:text-[#27E5FF] transition-colors whitespace-nowrap shrink-0">
              Pricing
            </a>
            <a href="#contact" className="hover:text-[#27E5FF] transition-colors whitespace-nowrap shrink-0">
              Contact
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-3 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => onLaunchDashboard('home')}
                className="rounded-lg bg-gradient-to-r from-[#813BFF] to-[#18BFFF] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Dashboard
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="px-3 py-2 text-xs font-semibold text-slate-200 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="rounded-lg bg-gradient-to-r from-[#813BFF] to-[#18BFFF] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Get Started
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle menu"
            className="md:hidden rounded-lg border border-white/15 p-2 text-slate-200 hover:bg-white/5 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-white/10 bg-[#080B24] px-4 py-4 space-y-3">
            <div className="flex flex-col space-y-2 text-sm text-slate-200">
              <a href="#features" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Features
              </a>
              <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                How It Works
              </a>
              <a href="#pricing" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Pricing
              </a>
              <a href="#contact" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Contact
              </a>
            </div>
            <div className="flex items-center gap-3 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth('login');
                }}
                className="flex-1 rounded-lg border border-white/20 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onLaunchDashboard('home');
                }}
                className="flex-1 rounded-lg bg-gradient-to-r from-[#813BFF] to-[#18BFFF] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Start Free
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section id="top" className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6 space-y-6"
          >
            <p className="text-xs font-medium tracking-wide text-[#27E5FF]">
              AI Document Intelligence · Summarization · Grounded RAG · Study Suite
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight leading-[1.08] text-white">
              Transform Long Documents Into Intelligent Insights
            </h1>
            <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
              Your personal AI-powered assistant for summarizing, analyzing, understanding and
              learning from documents.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={() => onLaunchDashboard('summarizer')}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#813BFF] to-[#18BFFF] px-6 py-3 text-sm font-semibold text-white shadow-[0_12px_32px_-8px_rgba(129,59,255,0.75)] hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Start Summarizing</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <a
                href="#features"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold text-white hover:border-[#27E5FF]/60 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
              >
                Explore Features
              </a>
            </div>

            <div className="pt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-400">
              <span>PDF, DOCX, TXT & Scanned OCR</span>
              <span aria-hidden="true">·</span>
              <span>Verbatim Source Excerpts</span>
              <span aria-hidden="true">·</span>
              <span>Export PDF & DOCX</span>
            </div>
          </motion.div>

          {/* Interactive 3D Robot + Floating Documents Viewport */}
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55 }}
            className="lg:col-span-6"
          >
            <div className="relative h-[380px] sm:h-[460px] lg:h-[500px] w-full rounded-2xl border border-[#813BFF]/30 bg-[#0b0f2e]/70 overflow-hidden shadow-[0_24px_70px_-20px_rgba(24,191,255,0.3)]">
              <Scene3D
                variant="hero-robot"
                reducedMotion={reducedMotion}
                className="h-full w-full"
              />
            </div>
          </motion.div>
        </div>

        {/* Quantitative Metrics Strip (Clearly Labeled Sample vs Live) */}
        <div className="mt-14 rounded-2xl glass-panel p-6 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-white/10 mb-5">
            <h2 className="text-sm font-semibold text-white">
              {hasLiveUsage ? 'Your Live Workspace Metrics' : 'Platform Capability Benchmarks'}
            </h2>
            <p className="text-xs text-slate-400">
              {hasLiveUsage
                ? 'Calculated directly from your saved documents and summaries'
                : 'Illustrative sample metrics shown until you process your own documents'}
            </p>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            {statsItems.map((item) => (
              <div key={item.label} className="space-y-1">
                <p className="font-mono text-2xl sm:text-3xl font-bold text-[#27E5FF] tabular-nums">
                  {item.value}
                </p>
                <p className="text-xs text-slate-300">{item.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Section (8 Interactive 3D Cards) */}
      <section id="features" className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="max-w-2xl space-y-3 mb-10">
          <p className="text-xs font-semibold text-[#27E5FF]">Complete Document Intelligence Suite</p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Eight specialized AI workspaces built for deep reading
          </h2>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Every module connects to the same document library, vector index, and verification
            pipeline. Select any capability to launch directly into its workspace.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <button
                key={feat.title}
                type="button"
                onClick={() => onLaunchDashboard(feat.section)}
                className="group glass-panel card-3d-hover rounded-2xl p-5 text-left flex flex-col justify-between space-y-5 cursor-pointer"
              >
                <div className="space-y-3.5">
                  <div
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${feat.accent} text-white shadow-lg`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-base font-semibold text-white group-hover:text-[#27E5FF] transition-colors">
                    {feat.title}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">{feat.description}</p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#27E5FF]">
                  <span>Launch tool</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* How It Works */}
      <section
        id="how-it-works"
        className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 py-16 lg:py-20 border-t border-white/10"
      >
        <div className="max-w-2xl space-y-3 mb-12">
          <p className="text-xs font-semibold text-[#18BFFF]">How It Works</p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
            From raw 80-page files to cited answers in four steps
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {STEPS.map((step) => (
            <div key={step.num} className="glass-panel-cyan rounded-2xl p-6 space-y-3">
              <span className="font-mono text-sm font-semibold text-[#27E5FF]">{step.num}.</span>
              <h3 className="font-display text-lg font-semibold text-white">{step.title}</h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {step.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Testimonials */}
      <section className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 py-16 lg:py-20 border-t border-white/10">
        <div className="max-w-2xl space-y-3 mb-10">
          <p className="text-xs font-semibold text-[#27E5FF]">Researcher & Team Feedback</p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Built for people who read complex material daily
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {TESTIMONIALS.map((item) => (
            <div
              key={item.name}
              className="glass-panel rounded-2xl p-6 flex flex-col justify-between space-y-6"
            >
              <p className="text-sm text-slate-200 leading-relaxed">“{item.quote}”</p>
              <div className="border-t border-white/10 pt-4">
                <p className="text-sm font-semibold text-white">{item.name}</p>
                <p className="text-xs text-slate-400">
                  {item.role} · {item.organization}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing Section */}
      <section
        id="pricing"
        className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 py-16 lg:py-20 border-t border-white/10"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
          <div className="max-w-xl space-y-2.5">
            <p className="text-xs font-semibold text-[#27E5FF]">Transparent Plans</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Start free, scale when your research grows
            </h2>
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 p-1">
            <button
              type="button"
              onClick={() => setAnnualBilling(false)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                !annualBilling ? 'bg-[#813BFF] text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setAnnualBilling(true)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                annualBilling ? 'bg-[#813BFF] text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Annual (Save 20%)
            </button>
          </div>
        </div>

        {planNotice && (
          <div className="mb-6 rounded-xl border border-[#27E5FF]/40 bg-[#18BFFF]/10 px-4 py-3 text-xs text-[#27E5FF]">
            {planNotice}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {PRICING_PLANS.map((plan) => {
            const isCurrent = user?.plan === plan.id;
            return (
              <div
                key={plan.id}
                className={`rounded-2xl p-6 flex flex-col justify-between space-y-6 ${
                  plan.highlighted
                    ? 'glass-panel-cyan ring-1 ring-[#27E5FF]/50'
                    : 'glass-panel'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-xl font-bold text-white">{plan.name}</h3>
                    {plan.highlighted && (
                      <span className="text-xs font-semibold text-[#27E5FF]">Most Popular</span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-mono text-4xl font-bold text-white tabular-nums">
                      {annualBilling ? plan.annualPrice : plan.monthlyPrice}
                    </span>
                    <span className="text-xs text-slate-400">/ month</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{plan.summary}</p>
                  <ul className="space-y-2.5 pt-2">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2 text-xs text-slate-200">
                        <Check className="h-4 w-4 text-[#27E5FF] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => void handlePlanClick(plan.id)}
                  className={`w-full rounded-xl px-4 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                    plan.highlighted
                      ? 'bg-gradient-to-r from-[#813BFF] to-[#18BFFF] text-white hover:opacity-95'
                      : 'border border-white/20 bg-white/5 text-white hover:bg-white/10'
                  }`}
                >
                  {isCurrent ? 'Current Active Plan' : `Choose ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Contact Section */}
      <section
        id="contact"
        className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 py-16 lg:py-20 border-t border-white/10"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-3">
            <p className="text-xs font-semibold text-[#27E5FF]">Contact & Enterprise Inquiries</p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-white">
              Need custom document workflows or team onboarding?
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Send us a message about university licenses, custom prompt engineering templates, or
              private deployments. Or jump right in and upload your first file now.
            </p>
            <div className="pt-3">
              <button
                type="button"
                onClick={() => onLaunchDashboard('home')}
                className="inline-flex items-center gap-2 rounded-xl border border-[#27E5FF]/40 bg-[#18BFFF]/10 px-4 py-2.5 text-xs font-semibold text-[#27E5FF] hover:bg-[#18BFFF]/20 transition-colors cursor-pointer"
              >
                <Upload className="h-4 w-4" />
                <span>Try Document Upload Now</span>
              </button>
            </div>
          </div>

          <form
            onSubmit={handleContactSubmit}
            className="lg:col-span-7 glass-panel rounded-2xl p-6 space-y-4"
          >
            {contactSubmitted ? (
              <div className="py-6 space-y-2 text-center">
                <p className="font-display text-lg font-semibold text-[#27E5FF]">
                  Message received
                </p>
                <p className="text-xs text-slate-300">
                  Thank you for reaching out to IntelliSummarize AI. Our team will reply shortly.
                </p>
                <button
                  type="button"
                  onClick={() => setContactSubmitted(false)}
                  className="mt-3 rounded-lg border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
                >
                  Send another message
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="contact-name" className="block text-xs font-medium text-slate-200">
                      Full Name
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Alex Chen"
                      className="w-full rounded-xl border border-white/15 bg-[#080B24]/80 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#27E5FF] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="contact-email" className="block text-xs font-medium text-slate-200">
                      Work or Academic Email
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="alex@university.edu"
                      className="w-full rounded-xl border border-white/15 bg-[#080B24]/80 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#27E5FF] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="contact-msg" className="block text-xs font-medium text-slate-200">
                    How can we help?
                  </label>
                  <textarea
                    id="contact-msg"
                    rows={4}
                    value={contactMessage}
                    onChange={(e) => setContactMessage(e.target.value)}
                    placeholder="Tell us about your documents, team size, or workflow goals..."
                    className="w-full rounded-xl border border-white/15 bg-[#080B24]/80 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#27E5FF] focus:outline-none"
                  />
                </div>
                {contactError && <p className="text-xs text-rose-400">{contactError}</p>}
                <button
                  type="submit"
                  disabled={contactSubmitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#813BFF] to-[#18BFFF] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{contactSubmitting ? 'Sending...' : 'Send Message'}</span>
                </button>
              </>
            )}
          </form>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-white/10 bg-[#06081c]">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 py-10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-3">
            <span className="font-display font-semibold text-white">IntelliSummarize AI</span>
            <span aria-hidden="true">·</span>
            <span>© {new Date().getFullYear()} IntelliSummarize AI</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#features" className="hover:text-white transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-white transition-colors">
              How It Works
            </a>
            <a href="#pricing" className="hover:text-white transition-colors">
              Pricing
            </a>
            <a href="#contact" className="hover:text-white transition-colors">
              Contact
            </a>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
