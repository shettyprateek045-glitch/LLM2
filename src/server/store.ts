import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  ChatMessage,
  DocumentRecord,
  DocumentSummaryMeta,
  PromptTemplate,
  SummaryRecord,
  UserProfile,
  WorkspaceAnalytics,
} from '../shared/platform.ts';
import { DEFAULT_SUMMARY_CONFIG } from '../shared/platform.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');

function resolveWritableDataDir(): string {
  const preferred = process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.resolve(PROJECT_ROOT, '.data');
  try {
    fs.mkdirSync(preferred, { recursive: true });
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    const fallback = path.resolve(os.tmpdir(), 'intellisummarize-data');
    fs.mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

const DATA_DIR = resolveWritableDataDir();
const STORE_PATH = path.resolve(DATA_DIR, 'intellisummarize-store.json');

// Strict path confinement check
if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid store path configuration.');
}

interface StoredUser extends UserProfile {
  passwordHash: string;
  passwordSalt: string;
  emailVerified?: boolean;
  plan?: 'free' | 'pro' | 'enterprise';
}

interface PersistedSessionEntry {
  tokenHash: string;
  userId: string;
  expiresAt: number;
}

export interface StoredChatMessage extends ChatMessage {
  ownerId: string;
}

export interface ContactInquiry {
  id: string;
  name: string;
  email: string;
  message: string;
  createdAt: string;
}

interface StoreData {
  users: StoredUser[];
  sessions: PersistedSessionEntry[];
  documents: DocumentRecord[];
  summaries: SummaryRecord[];
  templates: PromptTemplate[];
  chatMessages: StoredChatMessage[];
  contactInquiries: ContactInquiry[];
}

export const GUEST_OWNER_ID = 'workspace-default';

const STARTER_TEMPLATES: Omit<PromptTemplate, 'id' | 'ownerId' | 'createdAt'>[] = [
  {
    name: 'Boardroom Executive Brief',
    description: 'Concise decision memo focusing on ROI, risks, and next steps.',
    config: {
      ...DEFAULT_SUMMARY_CONFIG,
      length: 'short',
      style: 'executive',
      tone: 'executive',
      audience: 'executives',
      priorityTopics: 'Financial impact, strategic risks, deadlines, ownership',
      customInstructions: 'Lead with bottom-line business implications and measurable targets.',
    },
  },
  {
    name: 'Academic Literature Review',
    description: 'Scholarly synthesis highlighting research gap, methodology, and limitations.',
    config: {
      ...DEFAULT_SUMMARY_CONFIG,
      length: 'detailed',
      style: 'academic',
      tone: 'academic',
      audience: 'researchers',
      priorityTopics: 'Research methodology, sample size, empirical findings, limitations',
      customInstructions: 'Preserve statistical significance figures and experimental caveats.',
    },
  },
  {
    name: 'Student Exam Study Guide',
    description: 'Plain-language breakdown with key concepts for rapid revision.',
    config: {
      ...DEFAULT_SUMMARY_CONFIG,
      length: 'medium',
      style: 'simple',
      tone: 'friendly',
      audience: 'students',
      priorityTopics: 'Core definitions, cause-and-effect relationships, key examples',
      customInstructions: 'Explain technical concepts intuitively without jargon.',
    },
  },
  {
    name: 'Engineering Technical Spec Digest',
    description: 'Preserves architecture, constraints, benchmarks, and failure modes.',
    config: {
      ...DEFAULT_SUMMARY_CONFIG,
      length: 'detailed',
      style: 'technical',
      tone: 'neutral',
      audience: 'engineers',
      priorityTopics: 'System architecture, latency/efficiency metrics, trade-offs, failure modes',
      customInstructions: 'Do not round or generalize numerical specifications.',
    },
  },
];

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;
const passwordResetCodes = new Map<string, { code: string; expiresAt: number; attempts: number }>();
const emailVerificationCodes = new Map<string, { code: string; expiresAt: number; attempts: number }>();

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function createInitialStore(): StoreData {
  const now = new Date().toISOString();
  return {
    users: [],
    sessions: [],
    documents: [],
    summaries: [],
    templates: STARTER_TEMPLATES.map((tpl, idx) => ({
      ...tpl,
      id: `tpl-starter-${idx + 1}`,
      ownerId: GUEST_OWNER_ID,
      createdAt: now,
    })),
    chatMessages: [],
    contactInquiries: [],
  };
}

let cachedStore: StoreData | null = null;

function readStore(): StoreData {
  if (cachedStore) return cachedStore;
  ensureDataDir();
  if (!fs.existsSync(STORE_PATH)) {
    cachedStore = createInitialStore();
    persistStore(cachedStore);
    return cachedStore;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    cachedStore = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      documents: Array.isArray(parsed.documents) ? parsed.documents : [],
      summaries: Array.isArray(parsed.summaries) ? parsed.summaries : [],
      templates: Array.isArray(parsed.templates) ? parsed.templates : [],
      chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : [],
      contactInquiries: Array.isArray(parsed.contactInquiries) ? parsed.contactInquiries : [],
    };
    return cachedStore;
  } catch {
    cachedStore = createInitialStore();
    persistStore(cachedStore);
    return cachedStore;
  }
}

function persistStore(data: StoreData): void {
  ensureDataDir();
  const tempPath = path.resolve(DATA_DIR, `.store-${process.pid}-${Date.now()}.tmp`);
  if (!tempPath.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid temporary path.');
  }
  fs.writeFileSync(tempPath, JSON.stringify(data), 'utf8');
  fs.renameSync(tempPath, STORE_PATH);
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function toUserProfile(u: StoredUser): UserProfile {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    emailVerified: u.emailVerified ?? false,
    plan: u.plan ?? 'free',
    createdAt: u.createdAt,
  };
}

export function registerUser(
  name: string,
  email: string,
  password: string
): { user: UserProfile; token: string; verificationCode: string } {
  const store = readStore();
  const normalizedEmail = email.trim().toLowerCase();
  if (store.users.some((u) => u.email === normalizedEmail)) {
    throw new Error('An account with this email already exists.');
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, salt);
  const now = new Date().toISOString();
  const newUser: StoredUser = {
    id: `usr_${crypto.randomUUID()}`,
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    passwordSalt: salt,
    emailVerified: false,
    plan: 'free',
    createdAt: now,
  };

  store.users.push(newUser);
  for (let i = 0; i < STARTER_TEMPLATES.length; i += 1) {
    store.templates.push({
      ...STARTER_TEMPLATES[i],
      id: `tpl_${crypto.randomUUID()}`,
      ownerId: newUser.id,
      createdAt: now,
    });
  }
  persistStore(store);

  const verificationCode = String(crypto.randomInt(100000, 999999));
  emailVerificationCodes.set(normalizedEmail, {
    code: verificationCode,
    expiresAt: Date.now() + 15 * 60 * 1000,
    attempts: 0,
  });

  const token = issueSession(newUser.id);
  return {
    user: toUserProfile(newUser),
    token,
    verificationCode,
  };
}

export function loginUser(
  email: string,
  password: string
): { user: UserProfile; token: string } {
  const store = readStore();
  const normalizedEmail = email.trim().toLowerCase();
  const found = store.users.find((u) => u.email === normalizedEmail);
  if (!found || !verifyPassword(password, found.passwordSalt, found.passwordHash)) {
    throw new Error('Invalid email or password.');
  }
  const token = issueSession(found.id);
  return {
    user: toUserProfile(found),
    token,
  };
}

export function verifyUserEmail(userId: string, code: string): UserProfile {
  const store = readStore();
  const found = store.users.find((u) => u.id === userId);
  if (!found) throw new Error('Account not found.');
  const entry = emailVerificationCodes.get(found.email);
  if (!entry || Date.now() > entry.expiresAt) {
    emailVerificationCodes.delete(found.email);
    throw new Error('Invalid or expired verification code.');
  }
  if (entry.code !== code.trim()) {
    entry.attempts += 1;
    if (entry.attempts >= MAX_CODE_ATTEMPTS) {
      emailVerificationCodes.delete(found.email);
      throw new Error('Too many failed verification attempts. Please request a new code.');
    }
    throw new Error('Invalid or expired verification code.');
  }
  found.emailVerified = true;
  emailVerificationCodes.delete(found.email);
  persistStore(store);
  return toUserProfile(found);
}

export function requestPasswordReset(email: string): { resetCode?: string } {
  const store = readStore();
  const normalizedEmail = email.trim().toLowerCase();
  const found = store.users.find((u) => u.email === normalizedEmail);
  if (!found) {
    return {};
  }
  const code = String(crypto.randomInt(100000, 999999));
  passwordResetCodes.set(normalizedEmail, {
    code,
    expiresAt: Date.now() + 15 * 60 * 1000,
    attempts: 0,
  });
  return { resetCode: code };
}

export function confirmPasswordReset(
  email: string,
  code: string,
  newPassword: string
): void {
  const store = readStore();
  const normalizedEmail = email.trim().toLowerCase();
  const entry = passwordResetCodes.get(normalizedEmail);
  if (!entry || Date.now() > entry.expiresAt) {
    passwordResetCodes.delete(normalizedEmail);
    throw new Error('Invalid or expired reset code.');
  }
  if (entry.code !== code.trim()) {
    entry.attempts += 1;
    if (entry.attempts >= MAX_CODE_ATTEMPTS) {
      passwordResetCodes.delete(normalizedEmail);
      throw new Error('Too many failed reset attempts. Please request a new reset code.');
    }
    throw new Error('Invalid or expired reset code.');
  }
  const found = store.users.find((u) => u.email === normalizedEmail);
  if (!found) throw new Error('Account not found.');
  const salt = crypto.randomBytes(16).toString('hex');
  found.passwordSalt = salt;
  found.passwordHash = hashPassword(newPassword, salt);
  // Invalidate existing sessions on password reset
  store.sessions = store.sessions.filter((s) => s.userId !== found.id);
  passwordResetCodes.delete(normalizedEmail);
  persistStore(store);
}

export function changeUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): void {
  const store = readStore();
  const found = store.users.find((u) => u.id === userId);
  if (!found || !verifyPassword(currentPassword, found.passwordSalt, found.passwordHash)) {
    throw new Error('Current password is incorrect.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  found.passwordSalt = salt;
  found.passwordHash = hashPassword(newPassword, salt);
  persistStore(store);
}

export function updateUserPlan(
  userId: string,
  plan: 'free' | 'pro' | 'enterprise'
): UserProfile {
  const store = readStore();
  const found = store.users.find((u) => u.id === userId);
  if (!found) throw new Error('Account not found.');
  found.plan = plan;
  persistStore(store);
  return toUserProfile(found);
}

export function deleteUserAccount(userId: string): void {
  const store = readStore();
  store.users = store.users.filter((u) => u.id !== userId);
  store.documents = store.documents.filter((d) => d.ownerId !== userId);
  store.summaries = store.summaries.filter((s) => s.ownerId !== userId);
  store.templates = store.templates.filter((t) => t.ownerId !== userId);
  store.chatMessages = store.chatMessages.filter((m) => m.ownerId !== userId);
  store.sessions = store.sessions.filter((s) => s.userId !== userId);
  persistStore(store);
}

function issueSession(userId: string): string {
  const store = readStore();
  const now = Date.now();
  store.sessions = store.sessions.filter((s) => s.expiresAt > now);
  const token = crypto.randomBytes(32).toString('hex');
  store.sessions.push({
    tokenHash: hashSessionToken(token),
    userId,
    expiresAt: now + SESSION_TTL_MS,
  });
  persistStore(store);
  return token;
}

export function revokeSession(token: string): void {
  const store = readStore();
  const tokenHash = hashSessionToken(token);
  const before = store.sessions.length;
  store.sessions = store.sessions.filter((s) => s.tokenHash !== tokenHash);
  if (store.sessions.length !== before) {
    persistStore(store);
  }
}

export function resolveUserFromToken(token?: string): UserProfile | null {
  if (!token) return null;
  const store = readStore();
  const tokenHash = hashSessionToken(token);
  const entry = store.sessions.find((s) => s.tokenHash === tokenHash);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    store.sessions = store.sessions.filter((s) => s.tokenHash !== tokenHash);
    persistStore(store);
    return null;
  }
  const found = store.users.find((u) => u.id === entry.userId);
  if (!found) return null;
  return toUserProfile(found);
}

export function toDocumentMeta(doc: DocumentRecord): DocumentSummaryMeta {
  return {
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
  };
}

export function listDocuments(ownerId: string): DocumentSummaryMeta[] {
  const store = readStore();
  return store.documents
    .filter((d) => d.ownerId === ownerId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(toDocumentMeta);
}

export function getDocumentById(ownerId: string, id: string): DocumentRecord | null {
  const store = readStore();
  return store.documents.find((d) => d.id === id && d.ownerId === ownerId) ?? null;
}

export function getDocumentsByIds(ownerId: string, ids: string[]): DocumentRecord[] {
  const idSet = new Set(ids);
  const store = readStore();
  return store.documents.filter((d) => d.ownerId === ownerId && idSet.has(d.id));
}

export function saveDocument(doc: DocumentRecord): DocumentRecord {
  const store = readStore();
  const existingIdx = store.documents.findIndex(
    (d) => d.id === doc.id && d.ownerId === doc.ownerId
  );
  if (existingIdx >= 0) {
    store.documents[existingIdx] = doc;
  } else {
    store.documents.unshift(doc);
    // Cap per-owner stored documents cleanly
    const ownerDocs = store.documents.filter((d) => d.ownerId === doc.ownerId);
    if (ownerDocs.length > 60) {
      const oldestId = ownerDocs[ownerDocs.length - 1].id;
      store.documents = store.documents.filter((d) => d.id !== oldestId);
    }
  }
  persistStore(store);
  return doc;
}

export function deleteDocument(ownerId: string, id: string): boolean {
  const store = readStore();
  const before = store.documents.length;
  store.documents = store.documents.filter(
    (d) => !(d.id === id && d.ownerId === ownerId)
  );
  if (store.documents.length !== before) {
    persistStore(store);
    return true;
  }
  return false;
}

export function listSummaries(ownerId: string): SummaryRecord[] {
  const store = readStore();
  return store.summaries
    .filter((s) => s.ownerId === ownerId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function saveSummary(record: SummaryRecord): SummaryRecord {
  const store = readStore();
  store.summaries.unshift(record);
  const ownerSummaries = store.summaries.filter((s) => s.ownerId === record.ownerId);
  if (ownerSummaries.length > 80) {
    const oldestId = ownerSummaries[ownerSummaries.length - 1].id;
    store.summaries = store.summaries.filter((s) => s.id !== oldestId);
  }
  persistStore(store);
  return record;
}

export function deleteSummary(ownerId: string, id: string): boolean {
  const store = readStore();
  const before = store.summaries.length;
  store.summaries = store.summaries.filter(
    (s) => !(s.id === id && s.ownerId === ownerId)
  );
  if (store.summaries.length !== before) {
    persistStore(store);
    return true;
  }
  return false;
}

export function clearSummaries(ownerId: string): void {
  const store = readStore();
  store.summaries = store.summaries.filter((s) => s.ownerId !== ownerId);
  persistStore(store);
}

export function listTemplates(ownerId: string): PromptTemplate[] {
  const store = readStore();
  let owned = store.templates.filter((t) => t.ownerId === ownerId);
  if (owned.length === 0 && ownerId === GUEST_OWNER_ID) {
    const now = new Date().toISOString();
    const seeded = STARTER_TEMPLATES.map((tpl, idx) => ({
      ...tpl,
      id: `tpl-starter-${idx + 1}`,
      ownerId: GUEST_OWNER_ID,
      createdAt: now,
    }));
    store.templates.push(...seeded);
    persistStore(store);
    owned = seeded;
  }
  return owned.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function saveTemplate(template: PromptTemplate): PromptTemplate {
  const store = readStore();
  const idx = store.templates.findIndex(
    (t) => t.id === template.id && t.ownerId === template.ownerId
  );
  if (idx >= 0) {
    store.templates[idx] = template;
  } else {
    store.templates.unshift(template);
  }
  persistStore(store);
  return template;
}

export function deleteTemplate(ownerId: string, id: string): boolean {
  const store = readStore();
  const before = store.templates.length;
  store.templates = store.templates.filter(
    (t) => !(t.id === id && t.ownerId === ownerId)
  );
  if (store.templates.length !== before) {
    persistStore(store);
    return true;
  }
  return false;
}

export function getWorkspaceAnalytics(ownerId: string): WorkspaceAnalytics {
  const store = readStore();
  const docs = store.documents.filter((d) => d.ownerId === ownerId);
  const sums = store.summaries.filter((s) => s.ownerId === ownerId);
  const tpls = store.templates.filter((t) => t.ownerId === ownerId);

  const totalSourceWordsProcessed = sums.reduce(
    (acc, s) => acc + s.stats.sourceWords,
    0
  );
  const totalMinutesSaved = sums.reduce(
    (acc, s) => acc + s.stats.timeSavedMinutes,
    0
  );
  const totalKeyPointsExtracted = sums.reduce(
    (acc, s) => acc + s.stats.keyPointsCount,
    0
  );
  const averageCompressionPercent =
    sums.length > 0
      ? Math.round(
          sums.reduce((acc, s) => acc + s.stats.reductionPercent, 0) / sums.length
        )
      : 0;

  return {
    totalDocuments: docs.length,
    totalSummaries: sums.length,
    totalTemplates: tpls.length,
    totalSourceWordsProcessed,
    averageCompressionPercent,
    totalMinutesSaved,
    totalKeyPointsExtracted,
  };
}

export function listChatHistory(ownerId: string): ChatMessage[] {
  const store = readStore();
  return store.chatMessages
    .filter((m) => m.ownerId === ownerId)
    .map(({ ownerId: _ownerId, ...msg }) => msg);
}

export function appendChatMessages(ownerId: string, messages: ChatMessage[]): void {
  if (messages.length === 0) return;
  const store = readStore();
  for (const msg of messages) {
    store.chatMessages.push({ ...msg, ownerId });
  }
  // Keep latest 100 chat messages per owner
  const ownerMsgs = store.chatMessages.filter((m) => m.ownerId === ownerId);
  if (ownerMsgs.length > 100) {
    const dropCount = ownerMsgs.length - 100;
    const dropIds = new Set(ownerMsgs.slice(0, dropCount).map((m) => m.id));
    store.chatMessages = store.chatMessages.filter(
      (m) => !(m.ownerId === ownerId && dropIds.has(m.id))
    );
  }
  persistStore(store);
}

export function clearChatHistory(ownerId: string): void {
  const store = readStore();
  const before = store.chatMessages.length;
  store.chatMessages = store.chatMessages.filter((m) => m.ownerId !== ownerId);
  if (store.chatMessages.length !== before) {
    persistStore(store);
  }
}

export function saveContactInquiry(payload: {
  name: string;
  email: string;
  message: string;
}): ContactInquiry {
  const store = readStore();
  const entry: ContactInquiry = {
    id: `inq_${crypto.randomUUID()}`,
    name: payload.name.trim().slice(0, 120),
    email: payload.email.trim().toLowerCase().slice(0, 160),
    message: payload.message.trim().slice(0, 2000),
    createdAt: new Date().toISOString(),
  };
  store.contactInquiries.unshift(entry);
  if (store.contactInquiries.length > 200) {
    store.contactInquiries = store.contactInquiries.slice(0, 200);
  }
  persistStore(store);
  return entry;
}
