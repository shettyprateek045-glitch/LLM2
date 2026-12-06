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

## Deploying on Zoho Catalyst (GitHub Auto-Deploy)

Because this app uses a server-side Express API ([server.ts](server.ts)) to keep `GEMINI_API_KEY` secure, **static-only Zoho Catalyst Slate deployments will return HTTP 405 on `POST /api/*`**. Deploy the backend via **Zoho Catalyst AppSail** using the included CI/CD configs:

- **`catalyst-pipelines.yaml`** — Zoho Catalyst DevOps Pipelines config (auto-triggers on push to `main`).
- **`.github/workflows/catalyst-appsail.yml`** — GitHub Actions workflow (auto-triggers on push to `main` once repository secrets are set).
- **`scripts/prepare-appsail.mjs`** — Packages a slim `appsail-dist/` bundle (built `dist/` + Express server + only the 6 server runtime dependencies) so deployments stay well within AppSail's 256 MB disk limit.

### Setup Steps
1. In **Zoho Catalyst Console → AppSail**, create a Node.js 24 AppSail service (e.g., `intellisummarize-api`) and add **`GEMINI_API_KEY`** under **AppSail → Environment Variables**.
2. Generate a **Catalyst CLI Token** (`CATALYST_TOKEN`) and configure these variables in either **Catalyst DevOps → Pipelines** (`catalyst-pipelines.yaml`) or **GitHub Repository Secrets & Variables** (`.github/workflows/catalyst-appsail.yml`):
   - `CATALYST_TOKEN` (secret)
   - `CATALYST_PROJECT` (project ID or name)
   - `CATALYST_ORG_ID` (Catalyst organization ID)
   - `APPSAIL_NAME` (your AppSail service name)
3. **Optional (if keeping your `*.onslate.in` Slate URL)**: Copy your deployed AppSail URL, set `VITE_API_BASE_URL=<your-appsail-url>` in **Catalyst Slate → Environment Variables**, and redeploy Slate (`*.onslate.in` CORS is enabled automatically in `server.ts`). Otherwise, open your AppSail URL directly to use both the UI and API from one host.

## Sample Input & Generated Summary

- **Sample Input** (`data/sample_articles.txt` — Sample 2, 174 words): Utility-scale LFP battery storage reached 84 GWh in 2026 after a 31% cost drop, cutting peak summer outage duration by 42% (4.8h to 2.7h) across 14 substations, while interconnection permitting averaged 11 months.
- **Generated Short Summary Output**: Preserves exact figures (`84 GWh`, `31%`, `42%`, `4.8` to `2.7` hours, `14 substations`, `11 months`) across structured TL;DR, key bullet sections, metrics badges, and verbatim source excerpts (cold: ~2.1s, cached repeat: <10ms).

## Testing

```bash
npx tsx --test tests/platform.test.ts
npx tsx tests/live-e2e.ts
```

See `tests/test_cases.md` for full recorded test cases and observed results.
