# IntelliSummarize AI – Advanced Document Intelligence & Summarization Platform

Full-stack AI-powered document summarization, grounded RAG Q&A, research paper analysis, multi-document comparison, AI writing studio, and smart study platform built with React, TypeScript, Tailwind CSS, Three.js, D3, Express, and the `@google/genai` SDK (`gemini-4-hydrogen` with automatic `gemini-3.1-flash-lite` quota failover + `gemini-embedding-2`).

## Key Features

- **AI Text Summarization**: 5 lengths (`Very Short`, `Short`, `Medium`, `Detailed`, `Comprehensive`), 6 styles (`Bullet`, `Paragraph`, `Executive`, `Academic`, `Simple`, `Technical`), custom prompt controls (tone, audience, priority/excluded topics, custom instructions), and 10 output languages with instant one-click translation.
- **Document Processing & OCR**: Upload PDF (digital & scanned OCR), DOCX (`mammoth`), TXT, Markdown, CSV, JSON, HTML, images (PNG/JPG/WEBP), or import public article URLs. Includes automatic whitespace/duplicate-paragraph cleaning, live word/character/page/reading-time counters, Clear Input & Output button, and hierarchical map-reduce chunking for long documents (>3,800 words).
- **Grounded Document Chat & General AI**: Vector + lexical RAG Q&A with verified source citations and strict out-of-document hallucination refusal, plus General AI assistant mode and persisted per-user chat history.
- **Document & Research Analyzers**: Structured extraction of keywords, topics, key statistics, dates/names, definitions, methodologies, findings, limitations, recommendations, plus a 10-field academic research breakdown and multi-document contradiction matrix.
- **AI Writing Studio & Smart Study Mode**: 16 modes (`introduction`, `conclusion`, `rewrite` with target tone, `grammar`, `simplify`, `bullets`, `study-notes`, `faqs`, `flashcards`, `quiz`, `mind-map`, `true-false`, `short-answer`, `definitions`, `email`, `expand`).
- **Visualization & Exports**: Interactive D3 Word Cloud (click any term to prioritize it in summaries) and formatted exports to **PDF**, **DOCX**, **Markdown**, **TXT**, and **Clipboard**.
- **Performance Architecture**: Automatic text normalization/deduplication, bounded server-side LRU response cache (<10ms repeat responses with `Regenerate` cache bypass), concurrency-paced Gemini failover, lazy-loaded React views with idle preloading, memoized live word counting, and Vite vendor chunk splitting.

## Project Structure

- `server.ts` — Express API server, security headers, rate limiting, SSRF-protected URL importer, Vite middleware
- `src/server/geminiClient.ts` — `@google/genai` client, automatic model failover, concurrency gate, LRU cache
- `src/server/aiEngine.ts` — Summarization, translation, RAG chat, document/research/multi-doc analyzers, 16 writing/study pipelines
- `src/server/docProcessor.ts` — Text cleaner/deduplicator, language heuristic, overlapping chunker, PDF/DOCX/image OCR extractor
- `src/server/store.ts` — `scrypt`-hashed auth, hashed session tokens, brute-force lockout, multi-tenant document/summary/chat/template storage
- `src/components/` — 3D Landing Page, Auth Page, Dashboard, Summarizer, Chat, Analyzers, Writing Studio, Study Mode, Word Cloud, Library & Settings
- `data/sample_articles.txt` — Sample short, news, and academic input texts
- `tests/platform.test.ts` — Unit, security isolation, and PDF/DOCX export tests
- `tests/live-e2e.ts` — Live end-to-end API & Gemini verification suite
- `tests/test_cases.md` — Recorded guideline test table with observed latencies and pass/fail results

## Setup & Installation

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables (see `.env.example`, never commit secrets):
   - `GEMINI_API_KEY`: Gemini API key (configured via **Settings > Secrets** in AI Studio)
   - `PORT`: Server port (defaults to `3000`)
3. Start the development server:
   ```bash
   npm run dev
   ```
4. Type-check, build, and run production:
   ```bash
   npm run lint
   npm run build
   npm start
   ```

## Deploying on Zoho Catalyst

Because this app uses a server-side Express API ([server.ts](server.ts)) to keep `GEMINI_API_KEY` secure, **static-only Zoho Catalyst Slate deployments will return HTTP 405 on `POST /api/*`**. Deploy using **Zoho Catalyst AppSail**:

1. **Option A — Full-Stack AppSail (Recommended)**:
   - Connect this repository to **Catalyst AppSail** (`app-config.json` is preconfigured for `node24`, `npm run build`, and `npm start`, and `server.ts` listens on `X_ZOHO_CATALYST_LISTEN_PORT`).
   - Add `GEMINI_API_KEY` under **Catalyst Console → AppSail → Environment Variables** (never commit secrets).
2. **Option B — Catalyst Slate Frontend + Catalyst AppSail Backend**:
   - Deploy the backend on **Catalyst AppSail** with `GEMINI_API_KEY` configured there (`*.onslate.in` CORS is enabled automatically in `server.ts`).
   - In **Catalyst Slate** build environment variables, set `VITE_API_BASE_URL` to your AppSail service URL and rebuild Slate.

## Sample Input & Generated Summary

- **Sample Input** (`data/sample_articles.txt` — Sample 2, 174 words): Utility-scale LFP battery storage reached 84 GWh in 2026 after a 31% cost drop, cutting peak summer outage duration by 42% (4.8h to 2.7h) across 14 substations, while interconnection permitting averaged 11 months.
- **Generated Short Summary Output**: Preserves exact figures (`84 GWh`, `31%`, `42%`, `4.8` to `2.7` hours, `14 substations`, `11 months`) across structured TL;DR, key bullet sections, metrics badges, and verbatim source excerpts (cold: ~2.1s, cached repeat: <10ms).

## Testing

```bash
npx tsx --test tests/platform.test.ts
npx tsx tests/live-e2e.ts
```

See `tests/test_cases.md` for full recorded test cases and observed results.
