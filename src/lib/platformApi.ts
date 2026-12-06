import type {
  ChatCitation,
  ChatMessage,
  DocumentAnalysisResult,
  DocumentRecord,
  DocumentSummaryMeta,
  MultiDocAnalysisResult,
  PromptTemplate,
  ResearchPaperAnalysisResult,
  StructuredSummaryOutput,
  SummaryConfig,
  SummaryRecord,
  UserProfile,
  WorkspaceAnalytics,
  WritingAssistantResult,
  WritingToolMode,
} from '../shared/platform.ts';

const API_BASE = String(import.meta.env.VITE_API_BASE_URL ?? '')
  .trim()
  .replace(/\/+$/, '');

function resolveApiUrl(url: string): string {
  if (!API_BASE || /^https?:\/\//i.test(url)) return url;
  return `${API_BASE}${url.startsWith('/') ? url : `/${url}`}`;
}

let authTokenInMemory: string | null = null;

export function setAuthToken(token: string | null): void {
  authTokenInMemory = token;
}

export function getAuthToken(): string | null {
  return authTokenInMemory;
}

async function apiFetch<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.body && !headers['Content-Type']) {
    // Use CORS-safelisted text/plain on cross-origin requests without Bearer auth
    // so Catalyst AppSail's edge proxy does not intercept OPTIONS preflight requests.
    headers['Content-Type'] =
      API_BASE && !authTokenInMemory
        ? 'text/plain;charset=UTF-8'
        : 'application/json';
  }
  if (authTokenInMemory) {
    headers['Authorization'] = `Bearer ${authTokenInMemory}`;
  }

  const res = await fetch(resolveApiUrl(url), { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  const data = (await res.json().catch(() => null)) as
    | (T & { error?: string; data?: { message?: string } })
    | { error?: string; data?: { message?: string } }
    | null;

  if (!res.ok) {
    if (res.status === 401 && authTokenInMemory && !url.startsWith('/api/auth/login')) {
      authTokenInMemory = null;
    }
    if (res.status === 405) {
      throw new Error(
        'Backend API is not running on this static host (HTTP 405). Deploy the Node server on Zoho Catalyst AppSail or configure VITE_API_BASE_URL.'
      );
    }
    throw new Error(
      data && typeof data.error === 'string'
        ? data.error
        : data?.data && typeof data.data.message === 'string'
          ? data.data.message
          : `Request failed with status ${res.status}.`
    );
  }

  if (data === null || contentType.includes('text/html')) {
    throw new Error(
      'Received HTML instead of JSON from the API endpoint. Ensure the Express backend is running or VITE_API_BASE_URL points to your Catalyst AppSail server.'
    );
  }
  return data as T;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// ── Auth ───────────────────────────────────────────────────────────────
export async function fetchCurrentUser(): Promise<UserProfile | null> {
  const res = await apiFetch<{ user: UserProfile | null }>('/api/auth/me');
  return res.user;
}

export async function registerAccount(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<{ user: UserProfile; token: string; verificationCode?: string }> {
  const res = await apiFetch<{ user: UserProfile; token: string; verificationCode?: string }>(
    '/api/auth/register',
    { method: 'POST', body: JSON.stringify(payload) }
  );
  setAuthToken(res.token);
  return res;
}

export async function loginAccount(payload: {
  email: string;
  password: string;
}): Promise<{ user: UserProfile; token: string }> {
  const res = await apiFetch<{ user: UserProfile; token: string }>(
    '/api/auth/login',
    { method: 'POST', body: JSON.stringify(payload) }
  );
  setAuthToken(res.token);
  return res;
}

export async function logoutAccount(): Promise<void> {
  try {
    await apiFetch('/api/auth/logout', { method: 'POST' });
  } finally {
    setAuthToken(null);
  }
}

export async function verifyEmailCode(code: string): Promise<UserProfile> {
  const res = await apiFetch<{ user: UserProfile }>('/api/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
  return res.user;
}

export async function requestPasswordResetCode(
  email: string
): Promise<{ message: string; demoResetCode?: string }> {
  return apiFetch('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function confirmPasswordResetCode(payload: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<void> {
  await apiFetch('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function changePassword(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  await apiFetch('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateAccountPlan(
  plan: 'free' | 'pro' | 'enterprise'
): Promise<UserProfile> {
  const res = await apiFetch<{ user: UserProfile }>('/api/auth/plan', {
    method: 'POST',
    body: JSON.stringify({ plan }),
  });
  return res.user;
}

export async function deleteAccount(): Promise<void> {
  await apiFetch('/api/auth/account', { method: 'DELETE' });
  setAuthToken(null);
}

// ── Analytics ──────────────────────────────────────────────────────────
export async function fetchAnalytics(): Promise<WorkspaceAnalytics> {
  return apiFetch<WorkspaceAnalytics>('/api/analytics');
}

// ── Documents ──────────────────────────────────────────────────────────
export async function fetchDocuments(): Promise<DocumentSummaryMeta[]> {
  const res = await apiFetch<{ documents: DocumentSummaryMeta[] }>('/api/documents');
  return res.documents;
}

export async function fetchDocumentById(id: string): Promise<DocumentRecord> {
  const res = await apiFetch<{ document: DocumentRecord }>(
    `/api/documents/${encodeURIComponent(id)}`
  );
  return res.document;
}

export async function uploadFileDocument(
  file: File
): Promise<DocumentSummaryMeta & { text: string }> {
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('File exceeds the 12 MB upload limit.');
  }
  const buffer = await file.arrayBuffer();
  const dataBase64 = arrayBufferToBase64(buffer);
  const res = await apiFetch<{ document: DocumentSummaryMeta & { text: string } }>(
    '/api/documents/upload',
    {
      method: 'POST',
      body: JSON.stringify({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        dataBase64,
      }),
    }
  );
  return res.document;
}

export async function saveTextAsDocument(
  fileName: string,
  text: string
): Promise<DocumentSummaryMeta & { text: string }> {
  const res = await apiFetch<{ document: DocumentSummaryMeta & { text: string } }>(
    '/api/documents/upload',
    {
      method: 'POST',
      body: JSON.stringify({ fileName, text }),
    }
  );
  return res.document;
}

export async function importUrlDocument(
  url: string
): Promise<DocumentSummaryMeta & { text: string }> {
  const res = await apiFetch<{ document: DocumentSummaryMeta & { text: string } }>(
    '/api/documents/import-url',
    {
      method: 'POST',
      body: JSON.stringify({ url }),
    }
  );
  return res.document;
}

export async function removeDocument(id: string): Promise<void> {
  await apiFetch(`/api/documents/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// ── Summaries ──────────────────────────────────────────────────────────
export async function generateSummary(payload: {
  documentId?: string;
  documentName?: string;
  text?: string;
  config: SummaryConfig;
  skipCache?: boolean;
}): Promise<SummaryRecord> {
  const res = await apiFetch<{ record: SummaryRecord }>('/api/summarize', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.record;
}

export async function translateSummary(payload: {
  summary: StructuredSummaryOutput;
  targetLanguage: string;
}): Promise<StructuredSummaryOutput> {
  const res = await apiFetch<{ summary: StructuredSummaryOutput }>(
    '/api/translate-summary',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return res.summary;
}

export async function fetchSummaries(): Promise<SummaryRecord[]> {
  const res = await apiFetch<{ summaries: SummaryRecord[] }>('/api/summaries');
  return res.summaries;
}

export async function removeSummary(id: string): Promise<void> {
  await apiFetch(`/api/summaries/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function clearAllSummaries(): Promise<void> {
  await apiFetch('/api/summaries', { method: 'DELETE' });
}

// ── Analysis & Research & Multi-Doc ────────────────────────────────────
export async function analyzeDocumentContent(payload: {
  documentId?: string;
  documentName?: string;
  text?: string;
}): Promise<DocumentAnalysisResult> {
  const res = await apiFetch<{ analysis: DocumentAnalysisResult }>('/api/analyze', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.analysis;
}

export async function analyzeResearchPaper(payload: {
  documentId?: string;
  documentName?: string;
  text?: string;
}): Promise<ResearchPaperAnalysisResult> {
  const res = await apiFetch<{ analysis: ResearchPaperAnalysisResult }>(
    '/api/research-analyze',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return res.analysis;
}

export async function analyzeMultipleDocuments(payload: {
  documentIds?: string[];
  inlineDocuments?: Array<{ name: string; text: string }>;
  focus?: string;
}): Promise<MultiDocAnalysisResult> {
  const res = await apiFetch<{ result: MultiDocAnalysisResult }>(
    '/api/multi-analyze',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return res.result;
}

// ── Document Chat (RAG & General AI) ───────────────────────────────────
export async function fetchChatHistory(): Promise<ChatMessage[]> {
  const res = await apiFetch<{ messages: ChatMessage[] }>('/api/chat/history');
  return res.messages;
}

export async function clearChatHistory(): Promise<void> {
  await apiFetch('/api/chat/history', { method: 'DELETE' });
}

export async function askDocumentChat(payload: {
  mode?: 'document' | 'general';
  documentIds?: string[];
  inlineText?: string;
  inlineName?: string;
  question: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  outputLanguage?: string;
}): Promise<{
  answer: string;
  citations: ChatCitation[];
  grounded: boolean;
  retrievalMode: 'vector-rag' | 'lexical-rag' | 'general-ai';
  userMessage?: ChatMessage;
  assistantMessage?: ChatMessage;
}> {
  return apiFetch('/api/chat', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ── Contact Inquiry ────────────────────────────────────────────────────
export async function submitContactInquiry(payload: {
  name: string;
  email: string;
  message: string;
}): Promise<{ ok: boolean; inquiryId: string }> {
  return apiFetch('/api/contact', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ── AI Writing Assistant ───────────────────────────────────────────────
export async function generateWritingOutput(payload: {
  mode: WritingToolMode;
  documentId?: string;
  text?: string;
  outputLanguage?: string;
  customInstructions?: string;
}): Promise<WritingAssistantResult> {
  const res = await apiFetch<{ result: WritingAssistantResult }>('/api/write', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.result;
}

// ── Prompt Templates ───────────────────────────────────────────────────
export async function fetchTemplates(): Promise<PromptTemplate[]> {
  const res = await apiFetch<{ templates: PromptTemplate[] }>('/api/templates');
  return res.templates;
}

export async function savePromptTemplate(payload: {
  id?: string;
  name: string;
  description: string;
  config: SummaryConfig;
}): Promise<PromptTemplate> {
  const res = await apiFetch<{ template: PromptTemplate }>('/api/templates', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.template;
}

export async function removePromptTemplate(id: string): Promise<void> {
  await apiFetch(`/api/templates/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
