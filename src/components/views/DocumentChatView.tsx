import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  Bot,
  Check,
  FileText,
  Loader2,
  MessageSquareText,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { SAMPLE_DOCUMENTS } from '../../data/samples.ts';
import {
  askDocumentChat,
  clearChatHistory,
  fetchChatHistory,
} from '../../lib/platformApi.ts';
import { OUTPUT_LANGUAGE_OPTIONS } from '../../shared/platform.ts';
import type { ChatMessage, DocumentSummaryMeta } from '../../shared/platform.ts';

interface DocumentChatViewProps {
  userId: string;
  initialDocumentId?: string | null;
  documents: DocumentSummaryMeta[];
  activeSourceText: string;
  activeDocumentName: string;
  isUploading: boolean;
  uploadError: string | null;
  onUploadFile: (file: File) => Promise<string | null>;
  onLoadSampleIntoWorkbench: (text: string, name: string) => void;
}

const DOC_STARTER_QUESTIONS: ReadonlyArray<string> = [
  'What is this document about?',
  'Explain the important points clearly.',
  'What are the main conclusions?',
  'What problems or risks are discussed?',
  'Give me the key quantitative findings.',
  'Explain this document in simple English.',
];

const GENERAL_STARTER_QUESTIONS: ReadonlyArray<string> = [
  'How do transformer neural networks work?',
  'Compare supervised, unsupervised, and reinforcement learning.',
  'What makes an executive summary clear and persuasive?',
  'Help me outline a structured research paper abstract.',
  'Explain retrieval-augmented generation (RAG) simply.',
  'What are the best active-recall techniques for studying?',
];

export function DocumentChatView({
  userId,
  initialDocumentId,
  documents,
  activeSourceText,
  activeDocumentName,
  isUploading,
  uploadError,
  onUploadFile,
  onLoadSampleIntoWorkbench,
}: DocumentChatViewProps) {
  const initialHasDoc = documents.length > 0 || activeSourceText.trim().length > 20;
  const [chatMode, setChatMode] = useState<'document' | 'general'>(
    initialDocumentId || initialHasDoc ? 'document' : 'general'
  );
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>(() => {
    if (initialDocumentId && documents.some((d) => d.id === initialDocumentId)) {
      return [initialDocumentId];
    }
    return documents.length > 0 ? [documents[0].id] : [];
  });
  const [useWorkbenchText, setUseWorkbenchText] = useState(
    !initialDocumentId && documents.length === 0
  );
  const [outputLanguage, setOutputLanguage] = useState('English');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [questionInput, setQuestionInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastRetrievalMode, setLastRetrievalMode] = useState<
    'vector-rag' | 'lexical-rag' | 'general-ai' | null
  >(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    void fetchChatHistory()
      .then((history) => {
        if (active) setMessages(history);
      })
      .catch(() => {
        if (active) setMessages([]);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    if (initialDocumentId && documents.some((d) => d.id === initialDocumentId)) {
      setChatMode('document');
      setUseWorkbenchText(false);
      setSelectedDocIds([initialDocumentId]);
    }
  }, [initialDocumentId, documents]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  const hasDocumentContext = useWorkbenchText
    ? activeSourceText.trim().length > 20
    : selectedDocIds.some((id) => documents.some((d) => d.id === id));

  const effectiveMode: 'document' | 'general' =
    chatMode === 'document' && hasDocumentContext ? 'document' : 'general';

  const toggleDoc = (id: string) => {
    setChatMode('document');
    setUseWorkbenchText(false);
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    const uploadedId = await onUploadFile(file);
    if (uploadedId) {
      setChatMode('document');
      setUseWorkbenchText(false);
      setSelectedDocIds([uploadedId]);
    }
  };

  const sendQuestion = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || isSending) return;

    const userMsg: ChatMessage = {
      id: `msg_${Date.now()}_u`,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setQuestionInput('');
    setIsSending(true);
    setError(null);

    try {
      const res = await askDocumentChat({
        mode: effectiveMode,
        documentIds:
          effectiveMode === 'document' && !useWorkbenchText ? selectedDocIds : undefined,
        inlineText:
          effectiveMode === 'document' && useWorkbenchText ? activeSourceText : undefined,
        inlineName:
          effectiveMode === 'document' && useWorkbenchText
            ? activeDocumentName || 'Workbench Document'
            : undefined,
        question: trimmed,
        history: messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        outputLanguage,
      });

      setLastRetrievalMode(res.retrievalMode);
      const assistantMsg: ChatMessage = res.assistantMessage ?? {
        id: `msg_${Date.now()}_a`,
        role: 'assistant',
        content: res.answer,
        citations: res.citations,
        grounded: res.grounded,
        retrievalMode: res.retrievalMode,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [
        ...prev.map((m) => (m.id === userMsg.id && res.userMessage ? res.userMessage : m)),
        assistantMsg,
      ]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to answer question right now.'
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendQuestion(questionInput);
  };

  const starterQuestions =
    effectiveMode === 'document' ? DOC_STARTER_QUESTIONS : GENERAL_STARTER_QUESTIONS;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[calc(100vh-8.5rem)]">
      {/* Left Scope & Mode Panel */}
      <aside className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1236]/85 backdrop-blur-xl p-5 flex flex-col justify-between space-y-5">
        <div className="space-y-4">
          <div className="space-y-1">
            <h1 className="font-serif text-xl font-semibold text-slate-900 dark:text-white">
              AI Assistant &amp; Document Chat
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300/80 leading-relaxed">
              Ask any general question immediately, or select/upload documents for strictly cited
              RAG answers with exact source excerpts.
            </p>
          </div>

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 dark:bg-[#080B24] p-1 border border-slate-200/80 dark:border-white/10">
            <button
              type="button"
              onClick={() => setChatMode('document')}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                chatMode === 'document'
                  ? 'bg-gradient-to-r from-[#813BFF] to-[#18BFFF] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Document RAG</span>
            </button>
            <button
              type="button"
              onClick={() => setChatMode('general')}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                chatMode === 'general'
                  ? 'bg-gradient-to-r from-[#813BFF] to-[#18BFFF] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>General AI</span>
            </button>
          </div>

          {/* Answer Language */}
          <div className="space-y-1.5">
            <label
              htmlFor="chat-lang"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Answer Language
            </label>
            <select
              id="chat-lang"
              value={outputLanguage}
              onChange={(e) => setOutputLanguage(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#080B24] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-[#18BFFF] focus:outline-none"
            >
              {OUTPUT_LANGUAGE_OPTIONS.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>

          {/* Document Knowledge Scope */}
          <div className="space-y-2.5 border-t border-slate-200 dark:border-white/10 pt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Document Knowledge Scope
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt,.md,.csv"
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg border border-[#813BFF]/40 bg-[#813BFF]/10 px-2.5 py-1 text-[11px] font-semibold text-[#6425DB] dark:text-[#27E5FF] hover:bg-[#813BFF]/20 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {isUploading ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Upload className="h-3 w-3" />
                )}
                <span>{isUploading ? 'Uploading...' : 'Upload File'}</span>
              </button>
            </div>

            {uploadError && (
              <div className="rounded-lg border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-950/40 px-2.5 py-2 text-[11px] text-red-700 dark:text-red-300">
                {uploadError}
              </div>
            )}

            {/* Active Workbench Option */}
            <button
              type="button"
              onClick={() => {
                setChatMode('document');
                setUseWorkbenchText(true);
              }}
              className={`flex w-full items-start justify-between gap-2 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                chatMode === 'document' && useWorkbenchText
                  ? 'border-[#18BFFF] bg-[#18BFFF]/10 dark:bg-[#18BFFF]/10'
                  : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  Active Summarizer Text
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {activeSourceText.trim()
                    ? activeDocumentName || 'Current pasted document'
                    : 'No text loaded in Summarizer yet'}
                </p>
              </div>
              <span
                className={`mt-0.5 flex h-4 w-4 items-center justify-center rounded-full border shrink-0 ${
                  chatMode === 'document' && useWorkbenchText
                    ? 'border-[#18BFFF] bg-[#18BFFF] text-[#080B24]'
                    : 'border-slate-300 dark:border-white/25'
                }`}
              >
                {chatMode === 'document' && useWorkbenchText && <Check className="h-2.5 w-2.5" />}
              </span>
            </button>

            {/* Saved Documents Multi-Select */}
            {documents.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Saved Library Documents (select one or more)
                </p>
                <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                  {documents.map((doc) => {
                    const checked =
                      chatMode === 'document' &&
                      !useWorkbenchText &&
                      selectedDocIds.includes(doc.id);
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => toggleDoc(doc.id)}
                        className={`flex w-full items-start justify-between gap-2 rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                          checked
                            ? 'border-[#18BFFF] bg-[#18BFFF]/10'
                            : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                            {doc.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {doc.pageCount}p · {doc.wordCount.toLocaleString()} words
                          </p>
                        </div>
                        <span
                          className={`mt-0.5 flex h-4 w-4 items-center justify-center rounded border shrink-0 ${
                            checked
                              ? 'border-[#18BFFF] bg-[#18BFFF] text-[#080B24]'
                              : 'border-slate-300 dark:border-white/25'
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {!hasDocumentContext && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onLoadSampleIntoWorkbench(
                      SAMPLE_DOCUMENTS[1].content,
                      SAMPLE_DOCUMENTS[1].title
                    );
                    setChatMode('document');
                    setUseWorkbenchText(true);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6425DB] dark:text-[#27E5FF] hover:underline cursor-pointer"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Load sample Q3 report for cited Q&amp;A</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Starter Questions */}
        <div className="border-t border-slate-200 dark:border-white/10 pt-4 space-y-2">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            {effectiveMode === 'document' ? 'Suggested Document Questions' : 'Quick Prompts'}
          </p>
          <div className="space-y-1">
            {starterQuestions.map((q) => (
              <button
                key={q}
                type="button"
                disabled={isSending}
                onClick={() => void sendQuestion(q)}
                className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 transition-colors cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Right Chat Conversation Panel */}
      <section className="lg:col-span-8 flex flex-col rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1236]/85 backdrop-blur-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            {effectiveMode === 'document' ? (
              <FileText className="h-4 w-4 text-[#27E5FF]" />
            ) : (
              <Bot className="h-4 w-4 text-[#813BFF] dark:text-[#27E5FF]" />
            )}
            <span className="font-semibold text-slate-900 dark:text-white">
              {effectiveMode === 'document'
                ? 'Grounded Document Q&A (Citations On)'
                : 'General AI Assistant'}
            </span>
            {chatMode === 'document' && !hasDocumentContext && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                · No document selected yet (answering in General AI mode)
              </span>
            )}
            {lastRetrievalMode && effectiveMode === 'document' && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                · {lastRetrievalMode === 'vector-rag' ? 'Vector RAG' : 'Chunk retrieval'}
              </span>
            )}
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setError(null);
                void clearChatHistory().catch(() => undefined);
              }}
              className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Chat</span>
            </button>
          )}
        </div>

        {/* Messages Thread */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center max-w-md mx-auto space-y-3 py-12">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#813BFF]/20 to-[#18BFFF]/20 border border-[#813BFF]/30">
                <MessageSquareText className="h-6 w-6 text-[#813BFF] dark:text-[#27E5FF]" aria-hidden="true" />
              </div>
              <h2 className="font-serif text-xl font-semibold text-slate-900 dark:text-white">
                {effectiveMode === 'document'
                  ? 'Ask anything about your documents'
                  : 'Ask IntelliSummarize AI anything'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300/80 leading-relaxed">
                {effectiveMode === 'document'
                  ? 'Ask a question about your selected document. Responses cite exact page or section excerpts and never invent facts outside your source.'
                  : 'Type any question below to get a direct, accurate AI answer right away — or upload a PDF, DOCX, or TXT file on the left for cited document Q&A.'}
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col space-y-2 ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-gradient-to-r from-[#813BFF] to-[#18BFFF] text-white shadow-md shadow-[#813BFF]/20'
                      : 'border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#080B24]/80 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.content}</p>

                  {msg.role === 'assistant' && msg.retrievalMode === 'general-ai' && (
                    <p className="mt-2 pt-2 border-t border-slate-200 dark:border-white/10 text-[11px] font-medium text-[#6425DB] dark:text-[#27E5FF]">
                      Answered by IntelliSummarize General AI
                    </p>
                  )}

                  {msg.role === 'assistant' &&
                    msg.retrievalMode !== 'general-ai' &&
                    msg.grounded === false && (
                      <p className="mt-2 pt-2 border-t border-slate-200 dark:border-white/10 text-xs font-medium text-amber-700 dark:text-amber-400">
                        Not found in uploaded document context
                      </p>
                    )}

                  {msg.citations && msg.citations.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-slate-200 dark:border-white/10 space-y-2">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Verified Source Citations
                      </p>
                      {msg.citations.map((cit, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl bg-white dark:bg-[#0D1236] border border-slate-200 dark:border-white/10 p-2.5 text-xs space-y-0.5"
                        >
                          <p className="font-semibold text-slate-800 dark:text-slate-100">
                            {cit.documentName} ·{' '}
                            <span className="font-mono text-[#6425DB] dark:text-[#27E5FF]">
                              {cit.pageOrSection}
                            </span>
                          </p>
                          <p className="italic text-slate-600 dark:text-slate-300">
                            &ldquo;{cit.excerpt}&rdquo;
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {isSending && (
            <div className="flex flex-col items-start">
              <div
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-2.5 rounded-2xl border border-[#813BFF]/25 bg-slate-50 dark:bg-[#080B24]/85 px-4 py-3 text-xs text-slate-700 dark:text-slate-200"
              >
                <Loader2 className="h-4 w-4 animate-spin text-[#813BFF] dark:text-[#27E5FF] shrink-0" />
                <span>
                  {effectiveMode === 'document'
                    ? 'Searching document embeddings and verifying citations...'
                    : 'IntelliSummarize AI is composing your answer...'}
                </span>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-950/50 p-3 text-xs text-red-800 dark:text-red-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={handleSubmit}
          className="border-t border-slate-200 dark:border-white/10 p-4 flex items-center gap-2.5 bg-slate-50/70 dark:bg-[#080B24]/70"
        >
          <input
            type="text"
            value={questionInput}
            onChange={(e) => setQuestionInput(e.target.value)}
            disabled={isSending}
            placeholder={
              effectiveMode === 'document'
                ? 'Ask a grounded question about your document...'
                : 'Ask any question — IntelliSummarize AI will answer directly...'
            }
            className="flex-1 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0D1236] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#18BFFF] focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={isSending || !questionInput.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#813BFF] to-[#18BFFF] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer shrink-0 shadow-md shadow-[#813BFF]/20"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Ask</span>
          </button>
        </form>
      </section>
    </div>
  );
}
