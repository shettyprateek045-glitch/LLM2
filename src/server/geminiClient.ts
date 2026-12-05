import crypto from 'node:crypto';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { GenerateContentParameters, GenerateContentResponse } from '@google/genai';

export const GENERATION_MODEL = 'gemini-4-hydrogen';
export const FALLBACK_GENERATION_MODEL = 'gemini-3.1-flash-lite';
export const EMBEDDING_MODEL = 'gemini-embedding-2';

const PRIMARY_COOLDOWN_MS = 5 * 60_000;
let primaryRateLimitedUntil = 0;

// Lightweight concurrency & spacing gate tuned for ultra-low latency while preventing bursts
const MAX_CONCURRENT_CALLS = 4;
const MIN_START_GAP_MS = 60;
let activeCalls = 0;
let lastStartTs = 0;
const waitQueue: Array<() => void> = [];

// Bounded in-memory LRU cache for instant (<2ms) repeat responses
const MAX_CACHE_ENTRIES = 160;
const CACHE_TTL_MS = 15 * 60_000;
const responseCache = new Map<string, { expiresAt: number; value: unknown }>();

export function buildCacheKey(namespace: string, payload: unknown): string {
  const hash = crypto
    .createHash('sha256')
    .update(JSON.stringify(payload))
    .digest('hex');
  return `${namespace}:${hash}`;
}

export function getCachedResult<T>(key: string): T | null {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  // Refresh LRU order
  responseCache.delete(key);
  responseCache.set(key, entry);
  return entry.value as T;
}

export function setCachedResult<T>(key: string, value: T): void {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }
  responseCache.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    value,
  });
}

async function acquireSlot(): Promise<void> {
  if (activeCalls >= MAX_CONCURRENT_CALLS) {
    await new Promise<void>((resolve) => waitQueue.push(resolve));
  }
  activeCalls += 1;
  const elapsed = Date.now() - lastStartTs;
  if (elapsed < MIN_START_GAP_MS) {
    await new Promise((r) => setTimeout(r, MIN_START_GAP_MS - elapsed));
  }
  lastStartTs = Date.now();
}

function releaseSlot(): void {
  activeCalls = Math.max(0, activeCalls - 1);
  const next = waitQueue.shift();
  if (next) next();
}

export function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function isRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.toLowerCase().includes('quota')
  );
}

export function isRetryableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;
  return (
    isRateLimitError(err) ||
    status === 500 ||
    status === 503 ||
    msg.includes('503') ||
    msg.includes('500') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('ECONNRESET')
  );
}

function parseSuggestedDelayMs(err: unknown): number | null {
  const msg = err instanceof Error ? err.message : String(err);
  const match = msg.match(/retryDelay["']?\s*:\s*["']?(\d+(?:\.\d+)?)s/i);
  if (!match) return null;
  const secs = Number.parseFloat(match[1]);
  if (!Number.isFinite(secs) || secs <= 0) return null;
  return Math.min(Math.ceil(secs * 1000) + 400, 14_000);
}

export async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 4): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts && isRetryableError(err)) {
        const suggested = parseSuggestedDelayMs(err);
        const backoff = isRateLimitError(err)
          ? Math.min(2000 * Math.pow(2, attempt - 1), 12_000)
          : 600 * attempt;
        const delayMs = suggested ?? backoff;
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

export async function generateWithFallback(
  ai: GoogleGenAI,
  params: Omit<GenerateContentParameters, 'model'>
): Promise<{ response: GenerateContentResponse; modelUsed: string }> {
  const now = Date.now();
  const primaryInCooldown = now < primaryRateLimitedUntil;
  const candidates = primaryInCooldown
    ? [FALLBACK_GENERATION_MODEL]
    : [GENERATION_MODEL, FALLBACK_GENERATION_MODEL];

  let lastErr: unknown;

  for (let idx = 0; idx < candidates.length; idx += 1) {
    const model = candidates[idx];
    const isLastCandidate = idx === candidates.length - 1;
    const attemptsForModel = isLastCandidate ? 4 : 1;

    const effectiveConfig =
      model === FALLBACK_GENERATION_MODEL &&
      params.config?.thinkingConfig?.thinkingLevel === ThinkingLevel.LOW
        ? {
            ...params.config,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          }
        : params.config;

    try {
      const response = await withRetry(async () => {
        await acquireSlot();
        try {
          return await ai.models.generateContent({
            ...params,
            model,
            config: effectiveConfig,
          });
        } finally {
          releaseSlot();
        }
      }, attemptsForModel);

      if (model === GENERATION_MODEL) {
        primaryRateLimitedUntil = 0;
      }
      return { response, modelUsed: model };
    } catch (err) {
      lastErr = err;
      if (model === GENERATION_MODEL && isRateLimitError(err)) {
        primaryRateLimitedUntil = Date.now() + PRIMARY_COOLDOWN_MS;
      }
      if (!isLastCandidate && isRetryableError(err)) {
        continue;
      }
      throw err;
    }
  }

  throw lastErr;
}
