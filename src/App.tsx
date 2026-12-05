/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { LandingPage } from './components/LandingPage.tsx';
import { SidebarLayout } from './components/SidebarLayout.tsx';
import type { DashboardSection } from './components/SidebarLayout.tsx';
import { HomeView } from './components/views/HomeView.tsx';
import { SummarizerView } from './components/views/SummarizerView.tsx';
import type { SampleDocument } from './data/samples.ts';

const AuthPage = lazy(() =>
  import('./components/AuthPage.tsx').then((m) => ({ default: m.AuthPage }))
);
const AnalyzerView = lazy(() =>
  import('./components/views/AnalyzerView.tsx').then((m) => ({ default: m.AnalyzerView }))
);
const DocumentChatView = lazy(() =>
  import('./components/views/DocumentChatView.tsx').then((m) => ({ default: m.DocumentChatView }))
);
const ResearchAnalyzerView = lazy(() =>
  import('./components/views/ResearchAnalyzerView.tsx').then((m) => ({
    default: m.ResearchAnalyzerView,
  }))
);
const StudyModeView = lazy(() =>
  import('./components/views/StudyModeView.tsx').then((m) => ({ default: m.StudyModeView }))
);
const WritingAssistantView = lazy(() =>
  import('./components/views/WritingAssistantView.tsx').then((m) => ({
    default: m.WritingAssistantView,
  }))
);
const PromptLibraryView = lazy(() =>
  import('./components/views/LibraryViews.tsx').then((m) => ({ default: m.PromptLibraryView }))
);
const SavedDocumentsView = lazy(() =>
  import('./components/views/LibraryViews.tsx').then((m) => ({ default: m.SavedDocumentsView }))
);
const SummaryHistoryView = lazy(() =>
  import('./components/views/LibraryViews.tsx').then((m) => ({ default: m.SummaryHistoryView }))
);
const SettingsView = lazy(() =>
  import('./components/views/LibraryViews.tsx').then((m) => ({ default: m.SettingsView }))
);

function ViewFallback() {
  return (
    <div className="flex min-h-[260px] items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70">
      <div className="flex items-center gap-2.5 text-xs font-medium text-slate-500 dark:text-slate-400">
        <span className="h-3.5 w-3.5 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
        <span>Loading workspace module...</span>
      </div>
    </div>
  );
}
import {
  changePassword,
  clearAllSummaries,
  deleteAccount,
  fetchAnalytics,
  fetchCurrentUser,
  fetchDocumentById,
  fetchDocuments,
  fetchSummaries,
  fetchTemplates,
  generateSummary,
  importUrlDocument,
  loginAccount,
  logoutAccount,
  registerAccount,
  removeDocument,
  removePromptTemplate,
  removeSummary,
  savePromptTemplate,
  saveTextAsDocument,
  updateAccountPlan,
  uploadFileDocument,
} from './lib/platformApi.ts';
import { DEFAULT_SUMMARY_CONFIG } from './shared/platform.ts';
import type {
  DocumentSummaryMeta,
  PromptTemplate,
  SummaryConfig,
  SummaryRecord,
  UserProfile,
  WorkspaceAnalytics,
} from './shared/platform.ts';

type AppView = 'landing' | 'auth' | 'dashboard';

const THEME_KEY = 'intellisummarize_theme';
const MOTION_KEY = 'intellisummarize_reduced_motion';

const EMPTY_ANALYTICS: WorkspaceAnalytics = {
  totalDocuments: 0,
  totalSummaries: 0,
  totalTemplates: 0,
  totalSourceWordsProcessed: 0,
  averageCompressionPercent: 0,
  totalMinutesSaved: 0,
  totalKeyPointsExtracted: 0,
};

export default function App() {
  const [appView, setAppView] = useState<AppView>('landing');
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'signup'>('login');
  const [activeSection, setActiveSection] = useState<DashboardSection>('home');

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore
    }
    return 'dark';
  });

  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(MOTION_KEY);
      if (saved === 'true') return true;
      if (saved === 'false') return false;
    } catch {
      // ignore
    }
    return false;
  });

  // Workspace data
  const [user, setUser] = useState<UserProfile | null>(null);
  const [analytics, setAnalytics] = useState<WorkspaceAnalytics>(EMPTY_ANALYTICS);
  const [documents, setDocuments] = useState<DocumentSummaryMeta[]>([]);
  const [summaries, setSummaries] = useState<SummaryRecord[]>([]);
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);

  // Active Summarizer state
  const [sourceText, setSourceText] = useState('');
  const [documentName, setDocumentName] = useState('Untitled Document');
  const [activeDocumentId, setActiveDocumentId] = useState<string | null>(null);
  const [activeDocMeta, setActiveDocMeta] = useState<DocumentSummaryMeta | null>(null);
  const [chatFocusDocId, setChatFocusDocId] = useState<string | null>(null);
  const [config, setConfig] = useState<SummaryConfig>({ ...DEFAULT_SUMMARY_CONFIG });
  const [currentSummary, setCurrentSummary] = useState<SummaryRecord | null>(null);

  // Loading & Error states
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [summarizeError, setSummarizeError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(MOTION_KEY, String(reducedMotion));
    } catch {
      // ignore
    }
  }, [reducedMotion]);

  const refreshWorkspace = useCallback(async () => {
    try {
      const [an, docs, sums, tpls] = await Promise.all([
        fetchAnalytics(),
        fetchDocuments(),
        fetchSummaries(),
        fetchTemplates(),
      ]);
      setAnalytics(an);
      setDocuments(docs);
      setSummaries(sums);
      setTemplates(tpls);
    } catch {
      // Initial load error handled gracefully inside individual views
    }
  }, []);

  useEffect(() => {
    void fetchCurrentUser().then((u) => setUser(u)).catch(() => null);
    void refreshWorkspace();
    // Preload lazy views during browser idle time for instantaneous tab switching
    const timer = window.setTimeout(() => {
      void import('./components/views/DocumentChatView.tsx');
      void import('./components/views/AnalyzerView.tsx');
      void import('./components/views/ResearchAnalyzerView.tsx');
      void import('./components/views/StudyModeView.tsx');
      void import('./components/views/WritingAssistantView.tsx');
      void import('./components/views/LibraryViews.tsx');
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [refreshWorkspace]);

  const handleUploadFile = async (file: File): Promise<string | null> => {
    setIsUploading(true);
    setUploadError(null);
    setSummarizeError(null);
    try {
      const uploaded = await uploadFileDocument(file);
      setSourceText(uploaded.text);
      setDocumentName(uploaded.name);
      setActiveDocumentId(uploaded.id);
      setActiveDocMeta(uploaded);
      setCurrentSummary(null);
      setDocuments((prev) => [uploaded, ...prev.filter((d) => d.id !== uploaded.id)]);
      if (activeSection === 'home') {
        setActiveSection('summarizer');
      }
      void refreshWorkspace();
      return uploaded.id;
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Unable to process uploaded file.'
      );
      return null;
    } finally {
      setIsUploading(false);
    }
  };

  const handleImportUrl = async (url: string) => {
    setUploadError(null);
    const imported = await importUrlDocument(url);
    setSourceText(imported.text);
    setDocumentName(imported.name);
    setActiveDocumentId(imported.id);
    setActiveDocMeta(imported);
    setCurrentSummary(null);
    setDocuments((prev) => [imported, ...prev.filter((d) => d.id !== imported.id)]);
    setActiveSection('summarizer');
    void refreshWorkspace();
  };

  const handleSaveTextToLibrary = async () => {
    if (!sourceText.trim()) return;
    const saved = await saveTextAsDocument(
      documentName.trim() || 'Saved Document',
      sourceText
    );
    setActiveDocumentId(saved.id);
    setActiveDocMeta(saved);
    setDocuments((prev) => [saved, ...prev.filter((d) => d.id !== saved.id)]);
    void refreshWorkspace();
  };

  const handleSelectSavedDocument = async (docId: string) => {
    try {
      const doc = await fetchDocumentById(docId);
      setSourceText(doc.text);
      setDocumentName(doc.name);
      setActiveDocumentId(doc.id);
      setActiveDocMeta({
        id: doc.id,
        name: doc.name,
        fileType: doc.fileType,
        sizeBytes: doc.sizeBytes,
        pageCount: doc.pageCount,
        wordCount: doc.wordCount,
        charCount: doc.charCount,
        detectedLanguage: doc.detectedLanguage,
        ocrApplied: doc.ocrApplied,
        previewText: doc.text.slice(0, 320),
        createdAt: doc.createdAt,
      });
      setCurrentSummary(null);
      setSummarizeError(null);
      setActiveSection('summarizer');
    } catch (err) {
      setSummarizeError(
        err instanceof Error ? err.message : 'Unable to load document.'
      );
    }
  };

  const handleSummarize = async (skipCache = false) => {
    setIsSummarizing(true);
    setSummarizeError(null);
    try {
      const record = await generateSummary({
        documentId: activeDocumentId ?? undefined,
        documentName: documentName.trim() || 'Pasted Document',
        text: activeDocumentId ? undefined : sourceText,
        config,
        skipCache,
      });
      setCurrentSummary(record);
      setSummaries((prev) => [record, ...prev.filter((s) => s.id !== record.id)]);
      void refreshWorkspace();
    } catch (err) {
      setSummarizeError(
        err instanceof Error ? err.message : 'Unable to generate summary.'
      );
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleSelectSample = (sample: SampleDocument) => {
    setSourceText(sample.content);
    setDocumentName(sample.title);
    setActiveDocumentId(null);
    setActiveDocMeta(null);
    setCurrentSummary(null);
    setSummarizeError(null);
    setActiveSection('summarizer');
  };

  const handleNewDocument = () => {
    setSourceText('');
    setDocumentName('Untitled Document');
    setActiveDocumentId(null);
    setActiveDocMeta(null);
    setCurrentSummary(null);
    setSummarizeError(null);
    setUploadError(null);
    setActiveSection('summarizer');
  };

  const handleOpenSummary = (record: SummaryRecord) => {
    setSourceText(record.sourceText);
    setDocumentName(record.documentName);
    setActiveDocumentId(record.documentId ?? null);
    setActiveDocMeta(null);
    setConfig({ ...record.config });
    setCurrentSummary(record);
    setSummarizeError(null);
    setActiveSection('summarizer');
  };

  const handleSaveTemplate = async (
    name: string,
    description: string,
    tplConfig: SummaryConfig,
    id?: string
  ) => {
    await savePromptTemplate({ id, name, description, config: tplConfig });
    await refreshWorkspace();
  };

  const handleDeleteTemplate = async (id: string) => {
    await removePromptTemplate(id);
    await refreshWorkspace();
  };

  const handleDeleteDocument = async (id: string) => {
    await removeDocument(id);
    if (activeDocumentId === id) {
      setActiveDocumentId(null);
      setActiveDocMeta(null);
    }
    await refreshWorkspace();
  };

  const handleDeleteSummary = async (id: string) => {
    await removeSummary(id);
    if (currentSummary?.id === id) setCurrentSummary(null);
    await refreshWorkspace();
  };

  const handleClearHistory = async () => {
    await clearAllSummaries();
    setCurrentSummary(null);
    await refreshWorkspace();
  };

  const handleLogin = async (email: string, password: string) => {
    const session = await loginAccount({ email, password });
    setUser(session.user);
    setCurrentSummary(null);
    setActiveDocumentId(null);
    await refreshWorkspace();
    setAppView('dashboard');
  };

  const handleRegister = async (name: string, email: string, password: string) => {
    const session = await registerAccount({ name, email, password });
    setUser(session.user);
    setCurrentSummary(null);
    setActiveDocumentId(null);
    await refreshWorkspace();
    return { verificationCode: session.verificationCode };
  };

  const handleRegisterFromSettings = async (name: string, email: string, password: string) => {
    await handleRegister(name, email, password);
  };

  const handleLogout = async () => {
    await logoutAccount();
    setUser(null);
    setCurrentSummary(null);
    setActiveDocumentId(null);
    await refreshWorkspace();
  };

  const handleDeleteAccount = async () => {
    await deleteAccount();
    setUser(null);
    setCurrentSummary(null);
    setActiveDocumentId(null);
    await refreshWorkspace();
    setAppView('landing');
  };

  const handleSelectPlan = async (plan: 'free' | 'pro' | 'enterprise') => {
    const updated = await updateAccountPlan(plan);
    setUser(updated);
  };

  if (appView === 'landing') {
    return (
      <LandingPage
        user={user}
        analytics={analytics}
        reducedMotion={reducedMotion}
        onOpenAuth={(mode) => {
          setAuthInitialMode(mode);
          setAppView('auth');
        }}
        onLaunchDashboard={(section = 'home') => {
          setActiveSection(section);
          setAppView('dashboard');
        }}
        onSelectPlan={handleSelectPlan}
      />
    );
  }

  if (appView === 'auth') {
    return (
      <Suspense fallback={<ViewFallback />}>
        <AuthPage
          initialMode={authInitialMode}
          reducedMotion={reducedMotion}
          onLogin={handleLogin}
          onRegister={handleRegister}
          onEmailVerified={(verifiedUser) => {
            setUser(verifiedUser);
            setAppView('dashboard');
          }}
          onBackToLanding={() => setAppView('landing')}
          onContinueAsGuest={() => {
            setActiveSection('home');
            setAppView('dashboard');
          }}
        />
      </Suspense>
    );
  }

  return (
    <SidebarLayout
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      documentCount={documents.length}
      summaryCount={summaries.length}
      theme={theme}
      onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
      user={user}
      onNewDocument={handleNewDocument}
      onOpenLanding={() => setAppView('landing')}
      onOpenAuth={() => {
        setAuthInitialMode('login');
        setAppView('auth');
      }}
    >
      {activeSection === 'home' && (
        <HomeView
          user={user}
          analytics={analytics}
          documents={documents}
          summaries={summaries}
          isUploading={isUploading}
          uploadError={uploadError}
          reducedMotion={reducedMotion}
          theme={theme}
          onUploadFile={async (file) => {
            await handleUploadFile(file);
          }}
          onImportUrl={handleImportUrl}
          onLoadSample={handleSelectSample}
          onNavigate={setActiveSection}
          onOpenSummary={handleOpenSummary}
          onOpenDocumentInSummarizer={(id) => void handleSelectSavedDocument(id)}
        />
      )}

      {activeSection === 'summarizer' && (
        <SummarizerView
          sourceText={sourceText}
          documentName={documentName}
          activeDocumentId={activeDocumentId}
          activeDocMeta={activeDocMeta}
          documents={documents}
          templates={templates}
          config={config}
          currentSummary={currentSummary}
          isSummarizing={isSummarizing}
          isUploading={isUploading}
          error={summarizeError || uploadError}
          theme={theme}
          onChangeSourceText={(next) => {
            setSourceText(next);
            if (activeDocumentId) {
              setActiveDocumentId(null);
              setActiveDocMeta(null);
            }
          }}
          onChangeDocumentName={setDocumentName}
          onChangeConfig={setConfig}
          onSelectSavedDocument={handleSelectSavedDocument}
          onUploadFile={async (file) => {
            await handleUploadFile(file);
          }}
          onSaveTextToLibrary={handleSaveTextToLibrary}
          onSelectSample={handleSelectSample}
          onClearInput={() => {
            setSourceText('');
            setDocumentName('Untitled Document');
            setActiveDocumentId(null);
            setActiveDocMeta(null);
            setCurrentSummary(null);
            setSummarizeError(null);
            setUploadError(null);
          }}
          onSummarize={handleSummarize}
          onUpdateCurrentSummary={setCurrentSummary}
          onSaveTemplate={(n, d, c) => handleSaveTemplate(n, d, c)}
        />
      )}

      <Suspense fallback={<ViewFallback />}>
        {(activeSection === 'analyzer' || activeSection === 'multi-doc') && (
          <AnalyzerView
            documents={documents}
            activeSourceText={sourceText}
            activeDocumentName={documentName}
            theme={theme}
            initialMode={activeSection === 'multi-doc' ? 'multi' : 'single'}
          />
        )}

        {activeSection === 'chat' && (
          <DocumentChatView
            userId={user?.id ?? 'guest'}
            initialDocumentId={chatFocusDocId}
            documents={documents}
            activeSourceText={sourceText}
            activeDocumentName={documentName}
            isUploading={isUploading}
            uploadError={uploadError}
            onUploadFile={handleUploadFile}
            onLoadSampleIntoWorkbench={(text, name) => {
              setSourceText(text);
              setDocumentName(name);
              setActiveDocumentId(null);
            }}
          />
        )}

        {activeSection === 'research' && (
          <ResearchAnalyzerView
            documents={documents}
            activeSourceText={sourceText}
            activeDocumentName={documentName}
          />
        )}

        {activeSection === 'writing' && (
          <WritingAssistantView
            documents={documents}
            activeSourceText={sourceText}
          />
        )}

        {activeSection === 'study' && (
          <StudyModeView
            documents={documents}
            activeSourceText={sourceText}
          />
        )}

        {activeSection === 'prompts' && (
          <PromptLibraryView
            templates={templates}
            onSaveTemplate={handleSaveTemplate}
            onDeleteTemplate={handleDeleteTemplate}
            onApplyTemplate={(tpl) => {
              setConfig({ ...tpl.config });
              setActiveSection('summarizer');
            }}
          />
        )}

        {activeSection === 'documents' && (
          <SavedDocumentsView
            documents={documents}
            onUploadFile={async (file) => {
              await handleUploadFile(file);
            }}
            onOpenInSummarizer={(id) => void handleSelectSavedDocument(id)}
            onOpenInChat={(docId) => {
              setChatFocusDocId(docId);
              setActiveSection('chat');
            }}
            onDeleteDocument={handleDeleteDocument}
          />
        )}

        {activeSection === 'history' && (
          <SummaryHistoryView
            summaries={summaries}
            onOpenSummary={handleOpenSummary}
            onDeleteSummary={handleDeleteSummary}
            onClearHistory={handleClearHistory}
          />
        )}

        {activeSection === 'settings' && (
          <SettingsView
            theme={theme}
            onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            reducedMotion={reducedMotion}
            onToggleReducedMotion={() => setReducedMotion((prev) => !prev)}
            defaultConfig={config}
            onUpdateDefaultConfig={setConfig}
            user={user}
            onLogin={handleLogin}
            onRegister={handleRegisterFromSettings}
            onChangePassword={async (currentPassword, newPassword) => {
              await changePassword({ currentPassword, newPassword });
            }}
            onDeleteAccount={handleDeleteAccount}
            onLogout={handleLogout}
            onOpenAuthPage={() => {
              setAuthInitialMode('login');
              setAppView('auth');
            }}
          />
        )}
      </Suspense>
    </SidebarLayout>
  );
}
