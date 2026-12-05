# Test Cases & Verification Results — IntelliSummarize AI

All test cases below follow the **AI Text Summarizer Project Guidance** (Section 7 & Step 7) and were executed live against `http://localhost:3000`.

## Summary Table

| ID | Input Type | Selected Format / Action | Expected Outcome | Observed Output / Latency | Result |
| --- | --- | --- | --- | --- | --- |
| TC-01 | Short paragraph (`data/sample_articles.txt` Sample 1 — 54 words) | Medium · Paragraph · English | Clear summary preserving main ideas and exact metrics (65%) | HTTP 200 · `2.45s` · Structured TL;DR, overview, sections, and verbatim excerpts | **PASS** |
| TC-02a | Long news article (`data/sample_articles.txt` Sample 2 — 174 words, cold) | Short · Bullet · English | Concise summary highlighting 84 GWh, 31% cost drop, 42% outage cut, 11-month permitting | HTTP 200 · `2.09s` · 180 words structured output with metrics preserved | **PASS** |
| TC-02b | Identical long news article repeat (LRU cache hit) | Short · Bullet · English | Instant cached response without redundant LLM call | HTTP 200 · **`0ms` server (`7.54ms` HTTP round-trip)** | **PASS** |
| TC-03 | Academic research paper (`data/sample_articles.txt` Sample 3 — 164 words) | Detailed · Academic · English | Detailed summary covering objectives, methodology, 96.4%/98.1% results, limitations | HTTP 200 · `3.76s` · 425-word detailed structured synthesis | **PASS** |
| TC-04 | Empty / whitespace input (`"   "`) | Short · English | Reject with clear prompt asking the user to enter text | HTTP 400 · `4.67ms` · `"Please provide at least 20 words of text or upload a document to summarize."` | **PASS** |
| TC-05 | Noisy whitespace + duplicated paragraph (108 raw words) | Short · Executive · English | Normalize spaces/newlines and deduplicate consecutive repeated paragraphs before LLM call | HTTP 200 · `2.52s` · Cleaned to `54` unique source words | **PASS** |
| TC-06 | Multilingual summarization (`data/sample_articles.txt` Sample 1) | Short · Bullet · Spanish | Accurate natural Spanish summary preserving source facts | HTTP 200 · `3.08s` · Fluent Spanish output (`outputLanguage: "Spanish"`) | **PASS** |
| TC-07 | Unrelated out-of-document question via Document Chat | Grounded RAG mode | Refuse without hallucinating facts outside the provided text | HTTP 200 · `grounded: false` · `"The uploaded document does not contain information to answer this question."` | **PASS** |
| TC-08 | Multi-format document upload (TXT, DOCX, PDF OCR, corrupted/unsupported files) | `POST /api/documents/upload` | Extract text & metadata for valid files; reject `.exe`, empty, corrupt PDF/DOCX with HTTP 400 | HTTP 201 for valid TXT/DOCX/PDF; HTTP 400 for all 4 invalid cases | **PASS** |
| TC-09 | Automated E2E Suite (28 checks × 3 consecutive runs) | `npx tsx tests/live-e2e.ts` | Consistent pass across auth, upload, summarization, RAG chat, analysis, study mode, templates, contact | **84 / 84 PASS (0 failures)** across 3 back-to-back runs | **PASS** |
| TC-10 | All 10 Additional Writing & Study Modes (× 2 runs) | `POST /api/write` | Valid structured outputs for `short-answer`, `definitions`, `faqs`, `bullets`, `introduction`, `conclusion`, `simplify`, `study-notes`, `email`, `expand` | **20 / 20 PASS (0 failures)** across 2 back-to-back runs | **PASS** |
| TC-11 | Unit & Export Engine Tests (× 3 runs) | `npx tsx --test tests/platform.test.ts` | Prompt builder, D3 word cloud, language detection, chunking, auth lockout/isolation, PDF & DOCX export | **30 / 30 PASS (0 failures)** across 3 runs | **PASS** |

## Running the Test Suites

```bash
# Offline unit, document processing, auth isolation, and PDF/DOCX export tests
npx tsx --test tests/platform.test.ts

# Live end-to-end API + Gemini integration suite (with dev server running on port 3000)
npx tsx tests/live-e2e.ts
```
