import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  BookMarked,
  BookOpen,
  Clock,
  FileSearch,
  FileText,
  FolderOpen,
  Globe,
  GraduationCap,
  Home,
  Layers,
  LogIn,
  Menu,
  MessageSquareText,
  Moon,
  PenLine,
  Plus,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import type { UserProfile } from '../shared/platform.ts';

export type DashboardSection =
  | 'home'
  | 'summarizer'
  | 'analyzer'
  | 'chat'
  | 'research'
  | 'writing'
  | 'multi-doc'
  | 'study'
  | 'prompts'
  | 'documents'
  | 'history'
  | 'settings';

interface SidebarLayoutProps {
  activeSection: DashboardSection;
  onSelectSection: (section: DashboardSection) => void;
  documentCount: number;
  summaryCount: number;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  user: UserProfile | null;
  onNewDocument: () => void;
  onOpenLanding: () => void;
  onOpenAuth: () => void;
  children: ReactNode;
}

const NAV_GROUPS: ReadonlyArray<{
  label: string;
  items: ReadonlyArray<{
    id: DashboardSection;
    label: string;
    icon: typeof Home;
  }>;
}> = [
  {
    label: 'Intelligence',
    items: [
      { id: 'home', label: 'Overview', icon: Home },
      { id: 'summarizer', label: 'Text Summarizer', icon: FileText },
      { id: 'analyzer', label: 'Document Analyzer', icon: FileSearch },
      { id: 'chat', label: 'Chat With Documents', icon: MessageSquareText },
      { id: 'research', label: 'Research Paper Analyzer', icon: GraduationCap },
      { id: 'writing', label: 'AI Writing Assistant', icon: PenLine },
      { id: 'multi-doc', label: 'Multi-Document Analysis', icon: Layers },
      { id: 'study', label: 'Study Mode', icon: BookOpen },
    ],
  },
  {
    label: 'Workspace',
    items: [
      { id: 'prompts', label: 'Prompt Library', icon: BookMarked },
      { id: 'documents', label: 'Saved Documents', icon: FolderOpen },
      { id: 'history', label: 'Summary History', icon: Clock },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

const SECTION_LABELS: Record<DashboardSection, string> = {
  home: 'Overview Dashboard',
  summarizer: 'Text Summarizer',
  analyzer: 'Document Analyzer',
  chat: 'Chat With Documents',
  research: 'Research Paper Analyzer',
  writing: 'AI Writing Assistant',
  'multi-doc': 'Multi-Document Analysis',
  study: 'AI Study Mode',
  prompts: 'Prompt Engineering Lab',
  documents: 'Saved Documents',
  history: 'Summary History',
  settings: 'Profile & Settings',
};

export function SidebarLayout({
  activeSection,
  onSelectSection,
  documentCount,
  summaryCount,
  theme,
  onToggleTheme,
  user,
  onNewDocument,
  onOpenLanding,
  onOpenAuth,
  children,
}: SidebarLayoutProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const handleNavClick = (section: DashboardSection) => {
    onSelectSection(section);
    setMobileNavOpen(false);
  };

  const renderNavContent = () => (
    <div className="flex h-full flex-col">
      {/* Brand Header */}
      <div className="flex h-14 items-center justify-between border-b border-slate-200 dark:border-[#813BFF]/20 px-5">
        <button
          type="button"
          onClick={() => handleNavClick('home')}
          className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#813BFF] rounded-sm"
        >
          IntelliSummarize AI
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Groups */}
      <nav
        aria-label="Dashboard sections"
        className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-1">
            <p className="px-2.5 pb-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
              {group.label}
            </p>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              const countText =
                item.id === 'documents' && documentCount > 0
                  ? String(documentCount)
                  : item.id === 'history' && summaryCount > 0
                    ? String(summaryCount)
                    : null;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#813BFF] ${
                    isActive
                      ? 'bg-blue-50 text-blue-700 dark:bg-gradient-to-r dark:from-[#813BFF]/25 dark:to-[#18BFFF]/15 dark:text-[#27E5FF] dark:border dark:border-[#813BFF]/40'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {countText && (
                    <span className="font-mono text-xs text-slate-400 dark:text-slate-400 tabular-nums shrink-0">
                      {countText}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Landing & Account Footer */}
      <div className="border-t border-slate-200 dark:border-[#813BFF]/20 p-3 space-y-2">
        <button
          type="button"
          onClick={() => {
            setMobileNavOpen(false);
            onOpenLanding();
          }}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white transition-colors cursor-pointer"
        >
          <Globe className="h-3.5 w-3.5 shrink-0" />
          <span>3D Product Showcase</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileNavOpen(false);
            if (user) {
              handleNavClick('settings');
            } else {
              onOpenAuth();
            }
          }}
          className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-[#813BFF]/25 bg-slate-50/70 dark:bg-[#171044]/60 px-2.5 py-2 text-left hover:border-[#27E5FF]/50 transition-colors cursor-pointer"
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {user ? user.name : 'Workspace Guest'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {user ? user.email : 'Sign in to sync privately'}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-[#27E5FF] whitespace-nowrap shrink-0">
            {!user && <LogIn className="h-3 w-3" />}
            <span>{user ? 'Profile' : 'Login'}</span>
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900 dark:bg-[#080B24] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[258px] lg:shrink-0 lg:flex-col border-r border-slate-200 dark:border-[#813BFF]/20 bg-white dark:bg-[#0B0F2E] sticky top-0 h-screen">
        {renderNavContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#080B24]/70 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 flex w-[272px] max-w-[82vw] flex-col bg-white dark:bg-[#0B0F2E] border-r border-slate-200 dark:border-[#813BFF]/25 h-full">
            {renderNavContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Contextual Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 dark:border-[#813BFF]/20 bg-white/95 dark:bg-[#080B24]/90 backdrop-blur-md px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg border border-slate-200 dark:border-white/15 p-2 text-slate-600 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10 cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 dark:text-slate-400 whitespace-nowrap shrink-0">
                IntelliSummarize AI
              </span>
              <span
                aria-hidden="true"
                className="hidden sm:inline text-slate-300 dark:text-slate-600"
              >
                /
              </span>
              <span className="font-display font-semibold text-slate-900 dark:text-white truncate">
                {SECTION_LABELS[activeSection]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#11163A] p-2 text-slate-600 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onNewDocument}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#813BFF] to-[#18BFFF] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Summary</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
