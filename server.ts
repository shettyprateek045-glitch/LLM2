import 'dotenv/config';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  countWords,
  DEFAULT_SUMMARY_CONFIG,
} from './src/shared/platform.ts';
import type {
  ChatMessage,
  DocumentRecord,
  PromptTemplate,
  StructuredSummaryOutput,
  SummaryConfig,
  SummaryRecord,
  WritingToolMode,
} from './src/shared/platform.ts';
import {
  appendChatMessages,
  changeUserPassword,
  clearChatHistory,
  clearSummaries,
  confirmPasswordReset,
  deleteDocument,
  deleteSummary,
  deleteTemplate,
  deleteUserAccount,
  getDocumentById,
  getDocumentsByIds,
  getWorkspaceAnalytics,
  GUEST_OWNER_ID,
  listChatHistory,
  listDocuments,
  listSummaries,
  listTemplates,
  loginUser,
  registerUser,
  requestPasswordReset,
  resolveUserFromToken,
  revokeSession,
  saveContactInquiry,
  saveDocument,
  saveSummary,
  saveTemplate,
  toDocumentMeta,
  updateUserPlan,
  verifyUserEmail,
} from './src/server/store.ts';
import {
  chunkDocumentText,
  cleanSourceText,
  detectLanguageHeuristic,
  extractDocumentContent,
} from './src/server/docProcessor.ts';
import {
  createGeminiClient,
  GENERATION_MODEL,
  mapApiError,
  runDocumentAnalysis,
  runDocumentChatRAG,
  runGeneralAssistantChat,
  runMultiDocumentAnalysis,
  runResearchPaperAnalysis,
  runSmartSummarization,
  runTranslateSummary,
  runWritingAssistant,
} from './src/server/aiEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_TEXT_CHARS = 240_000;
const ALLOWED_WRITING_MODES = new Set<WritingToolMode>([
  'introduction',
  'conclusion',
  'rewrite',
  'grammar',
  'simplify',
  'bullets',
  'study-notes',
  'faqs',
  'flashcards',
  'quiz',
  'mind-map',
  'true-false',
  'short-answer',
  'definitions',
  'email',
  'expand',
]);

function isPrivateOrBlockedIp(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower.startsWith('::ffff:')) {
    const mapped = lower.slice(7);
    if (net.isIPv4(mapped)) {
      return isPrivateOrBlockedIp(mapped);
    }
    return true;
  }
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    return (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80')
    );
  }
  return true;
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function createRateLimiter(options: { windowMs: number; max: number; message: string }) {
  const buckets = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = getClientIp(req);
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const recent = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= options.max) {
      res.status(429).json({ error: options.message });
      return;
    }
    recent.push(now);
    buckets.set(key, recent);
    if (buckets.size > 2000) {
      for (const [k, timestamps] of buckets.entries()) {
        if (timestamps.every((ts) => ts <= cutoff)) {
          buckets.delete(k);
        }
      }
    }
    next();
  };
}

function extractBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim() || undefined;
}

function resolveOwnerOrReject(req: Request, res: Response): string | null {
  const rawAuth = req.headers.authorization;
  if (rawAuth !== undefined) {
    const token = extractBearerToken(req);
    const user = resolveUserFromToken(token);
    if (!user) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return null;
    }
    return user.id;
  }
  return GUEST_OWNER_ID;
}

function sanitizeConfig(raw: Partial<SummaryConfig> | undefined): SummaryConfig {
  return {
    length: raw?.length ?? DEFAULT_SUMMARY_CONFIG.length,
    style: raw?.style ?? DEFAULT_SUMMARY_CONFIG.style,
    tone: raw?.tone ?? DEFAULT_SUMMARY_CONFIG.tone,
    audience: raw?.audience ?? DEFAULT_SUMMARY_CONFIG.audience,
    outputLanguage:
      typeof raw?.outputLanguage === 'string' && raw.outputLanguage.trim()
        ? raw.outputLanguage.trim().slice(0, 40)
        : 'English',
    customInstructions:
      typeof raw?.customInstructions === 'string'
        ? raw.customInstructions.trim().slice(0, 500)
        : '',
    priorityTopics:
      typeof raw?.priorityTopics === 'string' ? raw.priorityTopics.trim().slice(0, 300) : '',
    excludedTopics:
      typeof raw?.excludedTopics === 'string' ? raw.excludedTopics.trim().slice(0, 300) : '',
  };
}

function sendError(res: Response, err: unknown): void {
  const { status, message } = mapApiError(err);
  res.status(status).json({ error: message });
}

const CATALYST_ORIGIN_RE =
  /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:onslate|catalystserverless|catalystappsail)\.(?:in|com|eu|com\.au|jp)$/i;

function isAllowedCorsOrigin(origin: string): boolean {
  const configured = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
    configured.push(process.env.APP_URL.trim().replace(/\/+$/, ''));
  }
  const normalized = origin.trim().replace(/\/+$/, '');
  return configured.includes(normalized) || CATALYST_ORIGIN_RE.test(normalized);
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('X-DNS-Prefetch-Control', 'off');

    const origin = req.headers.origin;
    if (typeof origin === 'string' && isAllowedCorsOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      if (req.method === 'OPTIONS') {
        res.sendStatus(204);
        return;
      }
    }
    next();
  });
  app.use(express.json({ limit: '18mb', type: ['application/json', 'text/plain'] }));

  const authRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 120,
    message: 'Too many authentication requests. Please wait a few minutes and try again.',
  });
  const aiRateLimiter = createRateLimiter({
    windowMs: 5 * 60 * 1000,
    max: 240,
    message: 'Rate limit reached for AI requests. Please wait a moment and try again.',
  });
  const contactRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 30,
    message: 'Too many contact submissions. Please try again shortly.',
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      platform: 'IntelliSummarize AI',
      model: GENERATION_MODEL,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/contact', contactRateLimiter, (req, res) => {
    const { name, email, message } = req.body as {
      name?: string;
      email?: string;
      message?: string;
    };
    if (!name?.trim() || name.trim().length < 2) {
      res.status(400).json({ error: 'Please enter your name (at least 2 characters).' });
      return;
    }
    if (!email?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!message?.trim() || message.trim().length < 10) {
      res.status(400).json({ error: 'Please share a brief message (at least 10 characters).' });
      return;
    }
    const inquiry = saveContactInquiry({
      name: name.trim(),
      email: email.trim(),
      message: message.trim(),
    });
    res.status(201).json({ ok: true, inquiryId: inquiry.id });
  });

  // ── Authentication Routes ──────────────────────────────────────────────
  app.get('/api/auth/me', (req, res) => {
    const user = resolveUserFromToken(extractBearerToken(req));
    res.json({ user });
  });

  app.post('/api/auth/register', authRateLimiter, (req, res) => {
    try {
      const { name, email, password } = req.body as {
        name?: string;
        email?: string;
        password?: string;
      };
      if (!name?.trim() || name.trim().length < 2) {
        res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
        return;
      }
      if (!email?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (!password || password.length < 8) {
        res.status(400).json({ error: 'Password must be at least 8 characters long.' });
        return;
      }
      const session = registerUser(name, email, password);
      res.status(201).json(session);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to register account.',
      });
    }
  });

  app.post('/api/auth/login', authRateLimiter, (req, res) => {
    try {
      const { email, password } = req.body as { email?: string; password?: string };
      if (!email?.trim() || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }
      const session = loginUser(email, password);
      res.json(session);
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Invalid email or password.',
      });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) revokeSession(token);
    res.json({ ok: true });
  });

  app.post('/api/auth/verify-email', authRateLimiter, (req, res) => {
    try {
      const user = resolveUserFromToken(extractBearerToken(req));
      if (!user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const { code } = req.body as { code?: string };
      if (!code?.trim()) {
        res.status(400).json({ error: 'Verification code is required.' });
        return;
      }
      const updated = verifyUserEmail(user.id, code);
      res.json({ user: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Verification failed.' });
    }
  });

  app.post('/api/auth/forgot-password', authRateLimiter, (req, res) => {
    const { email } = req.body as { email?: string };
    if (!email?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const result = requestPasswordReset(email);
    res.json({
      ok: true,
      message: 'If an account matches that email, a 6-digit recovery code has been generated.',
      // Returned in preview workspace so users can test reset end-to-end without external SMTP
      demoResetCode: result.resetCode,
    });
  });

  app.post('/api/auth/reset-password', authRateLimiter, (req, res) => {
    try {
      const { email, code, newPassword } = req.body as {
        email?: string;
        code?: string;
        newPassword?: string;
      };
      if (!email?.trim() || !code?.trim() || !newPassword || newPassword.length < 8) {
        res.status(400).json({
          error: 'Valid email, 6-digit code, and new password (8+ characters) are required.',
        });
        return;
      }
      confirmPasswordReset(email, code, newPassword);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Reset failed.' });
    }
  });

  app.post('/api/auth/change-password', (req, res) => {
    try {
      const user = resolveUserFromToken(extractBearerToken(req));
      if (!user) {
        res.status(401).json({ error: 'Sign in to change your password.' });
        return;
      }
      const { currentPassword, newPassword } = req.body as {
        currentPassword?: string;
        newPassword?: string;
      };
      if (!currentPassword || !newPassword || newPassword.length < 8) {
        res.status(400).json({ error: 'Provide your current password and a new password (8+ characters).' });
        return;
      }
      changeUserPassword(user.id, currentPassword, newPassword);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to change password.' });
    }
  });

  app.post('/api/auth/plan', (req, res) => {
    try {
      const user = resolveUserFromToken(extractBearerToken(req));
      if (!user) {
        res.status(401).json({ error: 'Sign in to update your subscription plan.' });
        return;
      }
      const { plan } = req.body as { plan?: 'free' | 'pro' | 'enterprise' };
      if (plan !== 'free' && plan !== 'pro' && plan !== 'enterprise') {
        res.status(400).json({ error: 'Invalid plan selected.' });
        return;
      }
      const updated = updateUserPlan(user.id, plan);
      res.json({ user: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update plan.' });
    }
  });

  app.delete('/api/auth/account', (req, res) => {
    const user = resolveUserFromToken(extractBearerToken(req));
    if (!user) {
      res.status(401).json({ error: 'Sign in required to delete account.' });
      return;
    }
    deleteUserAccount(user.id);
    res.json({ ok: true });
  });

  app.post('/api/documents/import-url', aiRateLimiter, async (req, res) => {
    try {
      const ownerId = resolveOwnerOrReject(req, res);
      if (!ownerId) return;
      const { url } = req.body as { url?: string };
      if (!url?.trim()) {
        res.status(400).json({ error: 'Please provide a public article URL.' });
        return;
      }
      let parsed: URL;
      try {
        parsed = new URL(url.trim());
      } catch {
        res.status(400).json({ error: 'Please enter a valid http(s) URL.' });
        return;
      }
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        res.status(400).json({ error: 'Only HTTP and HTTPS article URLs are supported.' });
        return;
      }
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host.endsWith('.local') ||
        host.endsWith('.internal') ||
        net.isIP(host) !== 0
      ) {
        res.status(400).json({ error: 'Only public web hostnames are allowed.' });
        return;
      }

      const addresses = await dns.lookup(host, { all: true });
      if (!addresses.length || addresses.some((a) => isPrivateOrBlockedIp(a.address))) {
        res.status(400).json({ error: 'This URL points to a restricted network address.' });
        return;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      let html = '';
      try {
        const response = await fetch(parsed.toString(), {
          signal: controller.signal,
          redirect: 'error',
          headers: { 'User-Agent': 'IntelliSummarize-Fetcher/1.0' },
        });
        if (!response.ok) {
          res.status(400).json({ error: `Could not fetch article (HTTP ${response.status}).` });
          return;
        }
        const raw = await response.text();
        html = raw.slice(0, 1_200_000);
      } finally {
        clearTimeout(timer);
      }

      const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const pageTitle = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim().slice(0, 140) : host;
      const cleaned = html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, MAX_TEXT_CHARS);

      if (countWords(cleaned) < 25) {
        res.status(400).json({
          error: 'Could not extract readable article text from that URL. Try pasting the text directly.',
        });
        return;
      }

      const now = new Date().toISOString();
      const doc: DocumentRecord = {
        id: `doc_${crypto.randomUUID()}`,
        ownerId,
        name: pageTitle,
        fileType: 'URL',
        sizeBytes: Buffer.byteLength(cleaned, 'utf8'),
        pageCount: Math.max(1, Math.ceil(countWords(cleaned) / 450)),
        wordCount: countWords(cleaned),
        charCount: cleaned.length,
        detectedLanguage: detectLanguageHeuristic(cleaned),
        ocrApplied: false,
        text: cleaned,
        chunks: chunkDocumentText(cleaned),
        createdAt: now,
        updatedAt: now,
      };
      saveDocument(doc);
      res.status(201).json({
        document: {
          ...toDocumentMeta(doc),
          text: doc.text,
        },
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to import article URL.',
      });
    }
  });

  // ── Workspace Analytics ────────────────────────────────────────────────
  app.get('/api/analytics', (req, res) => {
    const ownerId = resolveOwnerOrReject(req, res);
    if (!ownerId) return;
    res.json(getWorkspaceAnalytics(ownerId));
  });

  // ── Document Library & Processing Pipeline ─────────────────────────────
  app.get('/api/documents', (req, res) => {
    const ownerId = resolveOwnerOrReject(req, res);
    if (!ownerId) return;
    res.json({ documents: listDocuments(ownerId) });
  });

  app.get('/api/documents/:id', (req, res) => {
    const ownerId = resolveOwnerOrReject(req, res);
    if (!ownerId) return;
    const doc = getDocumentById(ownerId, req.params.id);
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json({
      document: {
        ...doc,
        // Strip raw embedding float arrays from payload to keep responses light
        chunks: doc.chunks.map(({ index, pageLabel, text }) => ({
          index,
          pageLabel,
          text,
        })),
      },
    });
  });

  app.post('/api/documents/upload', aiRateLimiter, async (req, res) => {
    try {
      const ownerId = resolveOwnerOrReject(req, res);
      if (!ownerId) return;
      const body = req.body as {
        fileName?: string;
        mimeType?: string;
        dataBase64?: string;
        text?: string;
      };

      const now = new Date().toISOString();

      if (body.dataBase64 && body.fileName) {
        const extracted = await extractDocumentContent({
          fileName: body.fileName.trim().slice(0, 180),
          mimeType: body.mimeType || 'application/octet-stream',
          dataBase64: body.dataBase64,
          ai: createGeminiClient,
        });

        const decodedSizeBytes = Buffer.from(body.dataBase64, 'base64').byteLength;
        const doc: DocumentRecord = {
          id: `doc_${crypto.randomUUID()}`,
          ownerId,
          name: body.fileName.trim().slice(0, 180),
          fileType: extracted.fileType,
          sizeBytes: decodedSizeBytes,
          pageCount: extracted.pageCount,
          wordCount: extracted.wordCount,
          charCount: extracted.charCount,
          detectedLanguage: extracted.detectedLanguage,
          ocrApplied: extracted.ocrApplied,
          text: extracted.text,
          chunks: extracted.chunks,
          createdAt: now,
          updatedAt: now,
        };

        saveDocument(doc);
        res.status(201).json({
          document: {
            ...toDocumentMeta(doc),
            text: doc.text,
          },
        });
        return;
      }

      if (typeof body.text === 'string' && body.text.trim().length > 0) {
        const cleanText = cleanSourceText(body.text);
        if (cleanText.length > MAX_TEXT_CHARS) {
          res.status(400).json({ error: 'Document text exceeds maximum allowed size.' });
          return;
        }
        const wordCount = countWords(cleanText);
        const doc: DocumentRecord = {
          id: `doc_${crypto.randomUUID()}`,
          ownerId,
          name: body.fileName?.trim().slice(0, 180) || `Untitled Document (${new Date().toLocaleDateString()})`,
          fileType: 'TEXT',
          sizeBytes: Buffer.byteLength(cleanText, 'utf8'),
          pageCount: Math.max(1, Math.ceil(wordCount / 450)),
          wordCount,
          charCount: cleanText.length,
          detectedLanguage: detectLanguageHeuristic(cleanText),
          ocrApplied: false,
          text: cleanText,
          chunks: chunkDocumentText(cleanText),
          createdAt: now,
          updatedAt: now,
        };
        saveDocument(doc);
        res.status(201).json({
          document: {
            ...toDocumentMeta(doc),
            text: doc.text,
          },
        });
        return;
      }

      res.status(400).json({ error: 'Provide a file upload or text content to process.' });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.delete('/api/documents/:id', (req, res) => {
    const ownerId = resolveOwnerOrReject(req, res);
    if (!ownerId) return;
    const removed = deleteDocument(ownerId, req.params.id);
    if (!removed) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // ── Smart Summarization & History ──────────────────────────────────────
  app.post('/api/summarize', aiRateLimiter, async (req, res) => {
    const startedAt = Date.now();
    try {
      const ownerId = resolveOwnerOrReject(req, res);
      if (!ownerId) return;
      const body = req.body as {
        documentId?: string;
        documentName?: string;
        text?: string;
        config?: Partial<SummaryConfig>;
        skipCache?: boolean;
      };

      let sourceText = typeof body.text === 'string' ? cleanSourceText(body.text) : '';
      let documentName = body.documentName?.trim() || 'Pasted Document';
      let documentId: string | undefined;

      if (body.documentId) {
        const doc = getDocumentById(ownerId, body.documentId);
        if (!doc) {
          res.status(404).json({ error: 'Selected document could not be found.' });
          return;
        }
        sourceText = cleanSourceText(doc.text);
        documentName = doc.name;
        documentId = doc.id;
      }

      if (!sourceText || countWords(sourceText) < 20) {
        res.status(400).json({
          error: 'Please provide at least 20 words of text or upload a document to summarize.',
        });
        return;
      }

      if (sourceText.length > MAX_TEXT_CHARS) {
        res.status(400).json({
          error: `Document exceeds the ${MAX_TEXT_CHARS.toLocaleString()}-character processing limit.`,
        });
        return;
      }

      const config = sanitizeConfig(body.config);
      const { summary, stats, promptUsed } = await runSmartSummarization({
        text: sourceText,
        config,
        skipCache: Boolean(body.skipCache),
      });

      const record: SummaryRecord = {
        id: `sum_${crypto.randomUUID()}`,
        ownerId,
        documentId,
        documentName,
        sourceText: sourceText.slice(0, 60_000),
        config,
        summary,
        stats,
        promptUsed,
        durationMs: Date.now() - startedAt,
        createdAt: new Date().toISOString(),
      };

      saveSummary(record);
      res.json({ record });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/translate-summary', aiRateLimiter, async (req, res) => {
    try {
      const ownerId = resolveOwnerOrReject(req, res);
      if (!ownerId) return;
      const body = req.body as {
        summary?: StructuredSummaryOutput;
        targetLanguage?: string;
      };
      if (!body.summary || !body.targetLanguage?.trim()) {
        res.status(400).json({ error: 'Summary object and target language are required.' });
        return;
      }
      const translated = await runTranslateSummary({
        summary: body.summary,
        targetLanguage: body.targetLanguage.trim().slice(0, 40),
      });
      res.json({ summary: translated });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get('/api/summaries', (req, res) => {
    const ownerId = resolveOwnerOrReject(req, res);
    if (!ownerId) return;
    res.json({ summaries: listSummaries(ownerId) });
  });

  app.delete('/api/summaries/:id', (req, res) => {
    const ownerId = resolveOwnerOrReject(req, res);
    if (!ownerId) return;
    const removed = deleteSummary(ownerId, req.params.id);
    if (!removed) {
      res.status(404).json({ error: 'Summary not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/summaries', (req, res) => {
    const ownerId = resolveOwnerOrReject(req, res);
    if (!ownerId) return;
    clearSummaries(ownerId);
    res.json({ ok: true });
  });

  // ── Document Analyzer & Intelligent Content Extraction ─────────────────
  app.post('/api/analyze', aiRateLimiter, async (req, res) => {
    try {
      const ownerId = resolveOwnerOrReject(req, res);
      if (!ownerId) return;
      const body = req.body as {
        documentId?: string;
        documentName?: string;
        text?: string;
      };

      let text = typeof body.text === 'string' ? body.text.trim() : '';
      let documentName = body.documentName?.trim() || 'Active Document';

      if (body.documentId) {
        const doc = getDocumentById(ownerId, body.documentId);
        if (!doc) {
          res.status(404).json({ error: 'Document not found.' });
          return;
        }
        text = doc.text;
        documentName = doc.name;
      }

      if (countWords(text) < 20) {
        res.status(400).json({ error: 'Provide at least 20 words to run document analysis.' });
        return;
      }

      const analysis = await runDocumentAnalysis({ documentName, text });
      res.json({ analysis });
    } catch (err) {
      sendError(res, err);
    }
  });

  // ── Multi-Document Comparative Synthesis ───────────────────────────────
  app.post('/api/multi-analyze', aiRateLimiter, async (req, res) => {
    try {
      const ownerId = resolveOwnerOrReject(req, res);
      if (!ownerId) return;
      const body = req.body as {
        documentIds?: string[];
        inlineDocuments?: Array<{ name: string; text: string }>;
        focus?: string;
      };

      const docs: Array<{ name: string; text: string }> = [];
      if (Array.isArray(body.documentIds) && body.documentIds.length > 0) {
        const fetched = getDocumentsByIds(ownerId, body.documentIds);
        for (const d of fetched) {
          docs.push({ name: d.name, text: d.text });
        }
      }
      if (Array.isArray(body.inlineDocuments)) {
        for (const d of body.inlineDocuments) {
          if (d.text?.trim() && countWords(d.text) >= 15) {
            docs.push({ name: d.name?.trim() || 'Document', text: d.text.trim() });
          }
        }
      }

      if (docs.length < 2) {
        res.status(400).json({
          error: 'Select or provide at least 2 documents to run multi-document comparison.',
        });
        return;
      }

      const result = await runMultiDocumentAnalysis({
        documents: docs.slice(0, 5),
        focus: body.focus,
      });
      res.json({ result });
    } catch (err) {
      sendError(res, err);
    }
  });

  // ── Research Paper Analyzer ────────────────────────────────────────────
  app.post('/api/research-analyze', aiRateLimiter, async (req, res) => {
    try {
      const ownerId = resolveOwnerOrReject(req, res);
      if (!ownerId) return;
      const body = req.body as {
        documentId?: string;
        documentName?: string;
        text?: string;
      };

      let text = typeof body.text === 'string' ? body.text.trim() : '';
      let documentName = body.documentName?.trim() || 'Research Paper';

      if (body.documentId) {
        const doc = getDocumentById(ownerId, body.documentId);
        if (!doc) {
          res.status(404).json({ error: 'Selected document not found.' });
          return;
        }
        text = doc.text;
        documentName = doc.name;
      }

      if (countWords(text) < 30) {
        res.status(400).json({
          error: 'Provide at least 30 words from a paper or report to analyze.',
        });
        return;
      }

      const analysis = await runResearchPaperAnalysis({ documentName, text });
      res.json({ analysis });
    } catch (err) {
      sendError(res, err);
    }
  });

  // ── RAG Document Chat & General AI Assistant ───────────────────────────
  app.get('/api/chat/history', (req, res) => {
    const ownerId = resolveOwnerOrReject(req, res);
    if (!ownerId) return;
    res.json({ messages: listChatHistory(ownerId) });
  });

  app.delete('/api/chat/history', (req, res) => {
    const ownerId = resolveOwnerOrReject(req, res);
    if (!ownerId) return;
    clearChatHistory(ownerId);
    res.json({ ok: true });
  });

  app.post('/api/chat', aiRateLimiter, async (req, res) => {
    try {
      const ownerId = resolveOwnerOrReject(req, res);
      if (!ownerId) return;
      const body = req.body as {
        mode?: 'document' | 'general';
        documentIds?: string[];
        inlineText?: string;
        inlineName?: string;
        question?: string;
        history?: Array<{ role: 'user' | 'assistant'; content: string }>;
        outputLanguage?: string;
      };

      const question = body.question?.trim();
      if (!question) {
        res.status(400).json({ error: 'Please enter a question to ask.' });
        return;
      }

      const history = Array.isArray(body.history)
        ? body.history
            .filter(
              (m): m is { role: 'user' | 'assistant'; content: string } =>
                Boolean(m) &&
                (m.role === 'user' || m.role === 'assistant') &&
                typeof m.content === 'string' &&
                m.content.trim().length > 0
            )
            .slice(-10)
        : [];

      const targetDocs: DocumentRecord[] = [];
      const ragInputs: Array<{ name: string; chunks: DocumentRecord['chunks'] }> = [];

      if (body.mode !== 'general') {
        if (Array.isArray(body.documentIds) && body.documentIds.length > 0) {
          const stored = getDocumentsByIds(ownerId, body.documentIds);
          for (const doc of stored) {
            targetDocs.push(doc);
            ragInputs.push({ name: doc.name, chunks: doc.chunks });
          }
        } else if (body.inlineText?.trim()) {
          ragInputs.push({
            name: body.inlineName?.trim() || 'Current Document',
            chunks: chunkDocumentText(body.inlineText.trim()),
          });
        }
      }

      const userCreatedAt = new Date().toISOString();
      const userMessage: ChatMessage = {
        id: `msg_${crypto.randomUUID()}`,
        role: 'user',
        content: question,
        createdAt: userCreatedAt,
      };

      // If general mode is selected OR no document context is attached, answer via General AI Assistant
      if (body.mode === 'general' || ragInputs.length === 0) {
        const generalRes = await runGeneralAssistantChat({
          question,
          history,
          outputLanguage: body.outputLanguage,
        });
        const assistantMessage: ChatMessage = {
          id: `msg_${crypto.randomUUID()}`,
          role: 'assistant',
          content: generalRes.answer,
          citations: generalRes.citations,
          grounded: generalRes.grounded,
          retrievalMode: generalRes.retrievalMode,
          createdAt: new Date().toISOString(),
        };
        appendChatMessages(ownerId, [userMessage, assistantMessage]);
        res.json({
          ...generalRes,
          userMessage,
          assistantMessage,
        });
        return;
      }

      const chatRes = await runDocumentChatRAG({
        documents: ragInputs,
        question,
        history,
        outputLanguage: body.outputLanguage,
      });

      // Persist newly computed chunk embeddings back to stored docs for fast follow-ups
      if (chatRes.embeddingsUpdated && targetDocs.length > 0) {
        for (const doc of targetDocs) {
          saveDocument(doc);
        }
      }

      const assistantMessage: ChatMessage = {
        id: `msg_${crypto.randomUUID()}`,
        role: 'assistant',
        content: chatRes.answer,
        citations: chatRes.citations,
        grounded: chatRes.grounded,
        retrievalMode: chatRes.retrievalMode,
        createdAt: new Date().toISOString(),
      };
      appendChatMessages(ownerId, [userMessage, assistantMessage]);

      res.json({
        answer: chatRes.answer,
        citations: chatRes.citations,
        grounded: chatRes.grounded,
        retrievalMode: chatRes.retrievalMode,
        userMessage,
        assistantMessage,
      });
    } catch (err) {
      sendError(res, err);
    }
  });

  // ── AI Writing Assistant (16 Modes) ────────────────────────────────────
  app.post('/api/write', aiRateLimiter, async (req, res) => {
    try {
      const ownerId = resolveOwnerOrReject(req, res);
      if (!ownerId) return;
      const body = req.body as {
        mode?: WritingToolMode;
        documentId?: string;
        text?: string;
        outputLanguage?: string;
        customInstructions?: string;
      };

      if (!body.mode || !ALLOWED_WRITING_MODES.has(body.mode)) {
        res.status(400).json({ error: 'Please select a valid AI writing mode.' });
        return;
      }

      let text = typeof body.text === 'string' ? body.text.trim() : '';
      if (body.documentId) {
        const doc = getDocumentById(ownerId, body.documentId);
        if (!doc) {
          res.status(404).json({ error: 'Selected document not found.' });
          return;
        }
        text = doc.text;
      }

      if (countWords(text) < 10) {
        res.status(400).json({ error: 'Provide at least 10 words of source content.' });
        return;
      }

      const result = await runWritingAssistant({
        mode: body.mode,
        text,
        outputLanguage: body.outputLanguage,
        customInstructions: body.customInstructions,
      });

      res.json({ result });
    } catch (err) {
      sendError(res, err);
    }
  });

  // ── Prompt Library Templates ───────────────────────────────────────────
  app.get('/api/templates', (req, res) => {
    const ownerId = resolveOwnerOrReject(req, res);
    if (!ownerId) return;
    res.json({ templates: listTemplates(ownerId) });
  });

  app.post('/api/templates', (req, res) => {
    try {
      const ownerId = resolveOwnerOrReject(req, res);
      if (!ownerId) return;
      const body = req.body as {
        id?: string;
        name?: string;
        description?: string;
        config?: Partial<SummaryConfig>;
      };

      if (!body.name?.trim() || body.name.trim().length < 2) {
        res.status(400).json({ error: 'Template name must be at least 2 characters.' });
        return;
      }

      const template: PromptTemplate = {
        id: body.id?.trim() || `tpl_${crypto.randomUUID()}`,
        ownerId,
        name: body.name.trim().slice(0, 100),
        description: body.description?.trim().slice(0, 240) || '',
        config: sanitizeConfig(body.config),
        createdAt: new Date().toISOString(),
      };

      saveTemplate(template);
      res.status(201).json({ template });
    } catch (err) {
      sendError(res, err);
    }
  });

  app.delete('/api/templates/:id', (req, res) => {
    const ownerId = resolveOwnerOrReject(req, res);
    if (!ownerId) return;
    const removed = deleteTemplate(ownerId, req.params.id);
    if (!removed) {
      res.status(404).json({ error: 'Template not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // ── Frontend Serving (Vite dev middleware or Production dist) ──────────
  const distDir = path.resolve(__dirname, 'dist');
  const isProduction =
    (process.env.NODE_ENV === 'production' ||
      process.argv.includes('--production') ||
      Boolean(process.env.X_ZOHO_CATALYST_LISTEN_PORT)) &&
    fs.existsSync(distDir);

  if (isProduction) {
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.X_ZOHO_CATALYST_LISTEN_PORT || process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`IntelliSummarize AI server running on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
