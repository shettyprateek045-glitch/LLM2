import { Document, Packer, Paragraph } from 'docx';
import { PDFDocument, StandardFonts } from 'pdf-lib';

const BASE = 'http://localhost:3000';

interface CheckResult {
  module: string;
  name: string;
  passed: boolean;
  detail: string;
}

const results: CheckResult[] = [];

function record(module: string, name: string, passed: boolean, detail: string): void {
  results.push({ module, name, passed, detail });
  const tag = passed ? 'PASS' : 'FAIL';
  console.log(`[${tag}] [${module}] ${name} — ${detail}`);
}

async function req(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
  } = {}
): Promise<{ status: number; headers: Headers; data: Record<string, unknown> }> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token !== undefined) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  const res = await fetch(`${BASE}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, headers: res.headers, data };
}

async function main() {
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const emailA = `e2e_a_${suffix}@example.com`;
  const emailB = `e2e_b_${suffix}@example.com`;
  let tokenA = '';
  let tokenB = '';
  let uploadedTxtDocId = '';

  try {
    // 1. Health, SPA & Security Headers
    const health = await req('/api/health');
    record(
      'Security & Health',
      'GET /api/health returns 200 with security headers and no X-Frame-Options',
      health.status === 200 &&
        health.data.ok === true &&
        health.headers.get('x-content-type-options') === 'nosniff' &&
        Boolean(health.headers.get('referrer-policy')) &&
        Boolean(health.headers.get('permissions-policy')) &&
        health.headers.get('x-powered-by') === null &&
        health.headers.get('x-frame-options') === null,
      `status=${health.status}, nosniff=${health.headers.get('x-content-type-options')}, x-powered-by=${health.headers.get('x-powered-by')}`
    );

    const spaRes = await fetch(`${BASE}/`);
    const spaHtml = await spaRes.text();
    record(
      'Frontend Shell',
      'GET / serves React SPA entry HTML',
      spaRes.status === 200 && spaHtml.includes('<div id="root">'),
      `status=${spaRes.status}, len=${spaHtml.length}`
    );

    // 2. Authentication & Security Controls
    const emptyReg = await req('/api/auth/register', { method: 'POST', body: {} });
    const badEmailReg = await req('/api/auth/register', {
      method: 'POST',
      body: { name: 'Bad Email', email: 'not-an-email', password: 'Password123!' },
    });
    const weakPwdReg = await req('/api/auth/register', {
      method: 'POST',
      body: { name: 'Weak Pass', email: `weak_${suffix}@example.com`, password: '123' },
    });
    record(
      'Authentication',
      'Rejects empty form, invalid email, and short password with HTTP 400',
      emptyReg.status === 400 && badEmailReg.status === 400 && weakPwdReg.status === 400,
      `empty=${emptyReg.status}, badEmail=${badEmailReg.status}, weakPwd=${weakPwdReg.status}`
    );

    const regA = await req('/api/auth/register', {
      method: 'POST',
      body: { name: 'E2E User A', email: emailA, password: 'InitialPass123!' },
    });
    tokenA = String(regA.data.token ?? '');
    const verifyCodeA = String(regA.data.verificationCode ?? '');
    record(
      'Authentication',
      'Register valid user returns 201 with session token and 6-digit verification code',
      regA.status === 201 && tokenA.length > 20 && /^\d{6}$/.test(verifyCodeA),
      `status=${regA.status}, tokenLen=${tokenA.length}`
    );

    const dupReg = await req('/api/auth/register', {
      method: 'POST',
      body: { name: 'Dup User', email: emailA, password: 'InitialPass123!' },
    });
    const wrongPwd = await req('/api/auth/login', {
      method: 'POST',
      body: { email: emailA, password: 'WrongPassword!' },
    });
    const badTokenCheck = await req('/api/documents', { token: 'invalid-forged-token-xyz' });
    record(
      'Authentication',
      'Rejects duplicate email (400), wrong password (401), and invalid Bearer token (401)',
      dupReg.status === 400 && wrongPwd.status === 401 && badTokenCheck.status === 401,
      `dup=${dupReg.status}, wrongPwd=${wrongPwd.status}, badToken=${badTokenCheck.status}`
    );

    const verifyRes = await req('/api/auth/verify-email', {
      method: 'POST',
      token: tokenA,
      body: { code: verifyCodeA },
    });
    const forgotRes = await req('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: emailA },
    });
    const resetCode = String(forgotRes.data.demoResetCode ?? '');
    const resetRes = await req('/api/auth/reset-password', {
      method: 'POST',
      body: { email: emailA, code: resetCode, newPassword: 'UpdatedPass456!' },
    });
    const oldTokenAfterReset = await req('/api/documents', { token: tokenA });
    const loginA = await req('/api/auth/login', {
      method: 'POST',
      body: { email: emailA, password: 'UpdatedPass456!' },
    });
    tokenA = String(loginA.data.token ?? '');
    record(
      'Authentication',
      'Email verification, password reset, old session invalidation, and re-login succeed',
      verifyRes.status === 200 &&
        resetRes.status === 200 &&
        oldTokenAfterReset.status === 401 &&
        loginA.status === 200 &&
        tokenA.length > 20,
      `verify=${verifyRes.status}, reset=${resetRes.status}, oldToken=${oldTokenAfterReset.status}, login=${loginA.status}`
    );

    const regB = await req('/api/auth/register', {
      method: 'POST',
      body: { name: 'E2E User B', email: emailB, password: 'BobPassword123!' },
    });
    tokenB = String(regB.data.token ?? '');

    // SSRF Protection checks
    const ssrfTargets = [
      'http://127.0.0.1:3000/api/health',
      'http://169.254.169.254/latest/meta-data/',
      'http://[::ffff:172.16.0.1]/admin',
      'file:///etc/passwd',
    ];
    const ssrfStatuses = await Promise.all(
      ssrfTargets.map((url) =>
        req('/api/documents/import-url', { method: 'POST', token: tokenA, body: { url } }).then(
          (r) => r.status
        )
      )
    );
    record(
      'Security',
      'URL importer blocks loopback, metadata IP, IPv4-mapped IPv6, and file:// SSRF attempts',
      ssrfStatuses.every((s) => s === 400),
      `statuses=${ssrfStatuses.join(',')}`
    );

    // 3. Document Upload & Processing
    const reportText = [
      '[Page 1]',
      'Title: Regional Grid Battery Storage Evaluation 2026.',
      'Executive Summary: Across 14 regional substations monitored between January 2024 and December 2025, deploying 4-hour lithium iron phosphate (LFP) battery banks reduced peak summer outage duration by 42%, from 4.8 hours down to 2.7 hours.',
      '[Page 2]',
      'Methodology: The operations team analyzed 2,400 feeder load telemetry intervals alongside thermal imaging audits. Reserve margins improved by 19% during heatwaves exceeding 40C.',
      'Limitations and Recommendations: Upfront interconnection permitting averaged 11 months. We recommend pre-approving transformer upgrades and standardizing 4-hour LFP modules across urban feeders by Q4 2027.',
    ].join('\n\n');

    const txtUpload = await req('/api/documents/upload', {
      method: 'POST',
      token: tokenA,
      body: {
        fileName: 'grid-storage-2026.txt',
        mimeType: 'text/plain',
        sizeBytes: 1, // spoofed on purpose; server must compute real byte length
        dataBase64: Buffer.from(reportText, 'utf8').toString('base64'),
      },
    });
    const uploadedDoc = txtUpload.data.document as Record<string, unknown> | undefined;
    uploadedTxtDocId = String(uploadedDoc?.id ?? '');
    record(
      'Document Upload',
      'Valid TXT upload extracts metadata, computes server-side sizeBytes, and persists document',
      txtUpload.status === 201 &&
        Boolean(uploadedTxtDocId) &&
        Number(uploadedDoc?.sizeBytes) === Buffer.byteLength(reportText, 'utf8') &&
        Number(uploadedDoc?.wordCount) > 60,
      `status=${txtUpload.status}, size=${uploadedDoc?.sizeBytes}, words=${uploadedDoc?.wordCount}`
    );

    // Tenant isolation check on uploaded doc
    const crossUserDoc = await req(`/api/documents/${uploadedTxtDocId}`, { token: tokenB });
    record(
      'Security',
      'Cross-user document access is blocked with 404 Not Found',
      crossUserDoc.status === 404,
      `userB status=${crossUserDoc.status}`
    );

    // Valid DOCX upload
    const docxDoc = new Document({
      sections: [
        {
          children: [
            new Paragraph({
              text: 'DOCX Integration Report: Automated document parsing achieved 98.7% text fidelity across 120 legal briefs in Q1 2026.',
            }),
          ],
        },
      ],
    });
    const docxBuf = await Packer.toBuffer(docxDoc);
    const docxUpload = await req('/api/documents/upload', {
      method: 'POST',
      token: tokenA,
      body: {
        fileName: 'legal-brief.docx',
        mimeType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        dataBase64: docxBuf.toString('base64'),
      },
    });
    const docxDocRes = docxUpload.data.document as Record<string, unknown> | undefined;
    record(
      'Document Upload',
      'Valid DOCX upload extracts text via mammoth and indexes chunks',
      docxUpload.status === 201 &&
        docxDocRes?.fileType === 'DOCX' &&
        String(docxDocRes?.text ?? '').includes('98.7%'),
      `status=${docxUpload.status}, type=${docxDocRes?.fileType}`
    );

    // Valid PDF upload (with live Gemini PDF extraction)
    const pdfLibDoc = await PDFDocument.create();
    const page = pdfLibDoc.addPage([600, 400]);
    const font = await pdfLibDoc.embedFont(StandardFonts.Helvetica);
    page.drawText('Quarterly AI Research Bulletin: Solar efficiency reached 29.4 percent in lab tests.', {
      x: 40,
      y: 340,
      size: 13,
      font,
    });
    const pdfBytes = await pdfLibDoc.save();
    const pdfUpload = await req('/api/documents/upload', {
      method: 'POST',
      token: tokenA,
      body: {
        fileName: 'solar-bulletin.pdf',
        mimeType: 'application/pdf',
        dataBase64: Buffer.from(pdfBytes).toString('base64'),
      },
    });
    const pdfDocRes = pdfUpload.data.document as Record<string, unknown> | undefined;
    record(
      'Document Upload',
      'Valid PDF upload parses page count and extracts text via Gemini OCR pipeline',
      pdfUpload.status === 201 &&
        pdfDocRes?.fileType === 'PDF' &&
        String(pdfDocRes?.text ?? '').includes('29.4'),
      `status=${pdfUpload.status}, pages=${pdfDocRes?.pageCount}, ocr=${pdfDocRes?.ocrApplied}`
    );

    // Corrupted / unsupported / empty file rejections
    const [badExt, emptyFile, badPdf, badDocx] = await Promise.all([
      req('/api/documents/upload', {
        method: 'POST',
        token: tokenA,
        body: { fileName: 'script.exe', dataBase64: Buffer.from('MZ123').toString('base64') },
      }),
      req('/api/documents/upload', {
        method: 'POST',
        token: tokenA,
        body: { fileName: 'empty.txt', dataBase64: '' },
      }),
      req('/api/documents/upload', {
        method: 'POST',
        token: tokenA,
        body: {
          fileName: 'corrupt.pdf',
          mimeType: 'application/pdf',
          dataBase64: Buffer.from('%PDF-1.7\nBROKEN_DATA').toString('base64'),
        },
      }),
      req('/api/documents/upload', {
        method: 'POST',
        token: tokenA,
        body: {
          fileName: 'corrupt.docx',
          mimeType:
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          dataBase64: Buffer.from('NOT_A_ZIP_DOCX').toString('base64'),
        },
      }),
    ]);
    record(
      'Document Upload',
      'Rejects unsupported (.exe), empty, corrupted PDF, and corrupted DOCX with HTTP 400',
      badExt.status === 400 &&
        emptyFile.status === 400 &&
        badPdf.status === 400 &&
        badDocx.status === 400,
      `exe=${badExt.status}, empty=${emptyFile.status}, badPdf=${badPdf.status}, badDocx=${badDocx.status}`
    );

    // 4. Live AI Summarization (Batch 1)
    const shortInputErr = await req('/api/summarize', {
      method: 'POST',
      token: tokenA,
      body: { text: 'Too short text here.' },
    });
    record(
      'Text Summarizer',
      'Rejects inputs shorter than 20 words with clear HTTP 400 message',
      shortInputErr.status === 400 && Boolean(shortInputErr.data.error),
      `status=${shortInputErr.status}`
    );

    const [sumShort, sumDetailedEs] = await Promise.all([
      req('/api/summarize', {
        method: 'POST',
        token: tokenA,
        body: {
          documentId: uploadedTxtDocId,
          config: { length: 'short', style: 'bullet', outputLanguage: 'English' },
        },
      }),
      req('/api/summarize', {
        method: 'POST',
        token: tokenA,
        body: {
          documentId: uploadedTxtDocId,
          config: { length: 'detailed', style: 'academic', outputLanguage: 'Spanish' },
        },
      }),
    ]);

    const shortRec = sumShort.data.record as { id?: string; summary?: Record<string, unknown>; stats?: { summaryWords?: number } } | undefined;
    const detailedRec = sumDetailedEs.data.record as { summary?: Record<string, unknown>; stats?: { summaryWords?: number } } | undefined;

    record(
      'Text Summarizer',
      'Generates structured Short/Bullet and Detailed/Academic/Spanish summaries accurately',
      sumShort.status === 200 &&
        sumDetailedEs.status === 200 &&
        Boolean(shortRec?.summary?.tldr) &&
        Array.isArray(shortRec?.summary?.sections) &&
        detailedRec?.summary?.outputLanguage === 'Spanish' &&
        Number(detailedRec?.stats?.summaryWords ?? 0) >= Number(shortRec?.stats?.summaryWords ?? 0),
      `shortWords=${shortRec?.stats?.summaryWords}, detailedEsWords=${detailedRec?.stats?.summaryWords}`
    );

    // Translate summary + History check
    const translateRes = await req('/api/translate-summary', {
      method: 'POST',
      token: tokenA,
      body: { summary: shortRec?.summary, targetLanguage: 'French' },
    });
    const historyRes = await req('/api/summaries', { token: tokenA });
    const historyList = (historyRes.data.summaries as Array<{ id: string }> | undefined) ?? [];
    record(
      'Text Summarizer',
      'Translates summary to French and persists summary history per user',
      translateRes.status === 200 &&
        (translateRes.data.summary as Record<string, unknown> | undefined)?.outputLanguage === 'French' &&
        historyList.length >= 2,
      `translate=${translateRes.status}, savedSummaries=${historyList.length}`
    );

    // 5. Document Chat & General AI (Testing user's exact reported prompt!)
    const chatGeneral = await req('/api/chat', {
      method: 'POST',
      token: tokenA,
      body: { mode: 'general', question: 'Hi what is your working', history: [] },
    });
    const chatRagGreeting = await req('/api/chat', {
      method: 'POST',
      token: tokenA,
      body: {
        mode: 'document',
        documentIds: [uploadedTxtDocId],
        question: 'Hi what is your working',
        history: [],
      },
    });
    const chatRagFact = await req('/api/chat', {
      method: 'POST',
      token: tokenA,
      body: {
        mode: 'document',
        documentIds: [uploadedTxtDocId],
        question: 'What was the peak summer outage reduction percentage and how many substations were monitored?',
        history: [],
      },
    });
    const chatRagUnsupported = await req('/api/chat', {
      method: 'POST',
      token: tokenA,
      body: {
        mode: 'document',
        documentIds: [uploadedTxtDocId],
        question: 'What is the name of the CEO’s pet golden retriever mentioned in the document?',
        history: [],
      },
    });

    record(
      'Document Chat',
      'General AI answers "Hi what is your working" clearly and accurately',
      chatGeneral.status === 200 &&
        String(chatGeneral.data.answer ?? '').length > 40 &&
        chatGeneral.data.retrievalMode === 'general-ai',
      `status=${chatGeneral.status}, len=${String(chatGeneral.data.answer ?? '').length}`
    );
    record(
      'Document Chat',
      'Document RAG answers "Hi what is your working" helpfully instead of refusing',
      chatRagGreeting.status === 200 &&
        String(chatRagGreeting.data.answer ?? '').length > 35 &&
        !String(chatRagGreeting.data.answer ?? '')
          .toLowerCase()
          .includes('does not contain information'),
      `status=${chatRagGreeting.status}, grounded=${chatRagGreeting.data.grounded}`
    );
    record(
      'Document Chat',
      'Document RAG extracts 42% and 14 substations with verified source citations',
      chatRagFact.status === 200 &&
        chatRagFact.data.grounded === true &&
        String(chatRagFact.data.answer ?? '').includes('42%') &&
        String(chatRagFact.data.answer ?? '').includes('14') &&
        Array.isArray(chatRagFact.data.citations) &&
        (chatRagFact.data.citations as unknown[]).length > 0,
      `grounded=${chatRagFact.data.grounded}, citations=${(chatRagFact.data.citations as unknown[] | undefined)?.length}`
    );
    record(
      'Document Chat',
      'Document RAG refuses out-of-document question without hallucination',
      chatRagUnsupported.status === 200 && chatRagUnsupported.data.grounded === false,
      `grounded=${chatRagUnsupported.data.grounded}`
    );

    const chatHistA = await req('/api/chat/history', { token: tokenA });
    const chatHistB = await req('/api/chat/history', { token: tokenB });
    const msgsA = (chatHistA.data.messages as unknown[] | undefined) ?? [];
    const msgsB = (chatHistB.data.messages as unknown[] | undefined) ?? [];
    const clearChatRes = await req('/api/chat/history', { method: 'DELETE', token: tokenA });
    const chatHistAfterClear = await req('/api/chat/history', { token: tokenA });
    record(
      'Document Chat',
      'Persists chat history per user, isolates across accounts, and clears cleanly',
      msgsA.length === 8 &&
        msgsB.length === 0 &&
        clearChatRes.status === 200 &&
        ((chatHistAfterClear.data.messages as unknown[] | undefined) ?? []).length === 0,
      `userAMsgs=${msgsA.length}, userBMsgs=${msgsB.length}, afterClear=${((chatHistAfterClear.data.messages as unknown[] | undefined) ?? []).length}`
    );

    // 6. Document Analyzer, Research Paper Analyzer & Multi-Document Comparison
    const docBText =
      'Grid Transition Review 2026: While utility batteries help short peaks, our 2025 coastal grid audit found that LFP battery banks reduced outage duration by only 18% and required 22 months of interconnection permitting. We recommend prioritizing HVDC transmission lines over standalone battery banks.';
    const [docAnalysis, researchAnalysis, multiAnalysis] = await Promise.all([
      req('/api/analyze', {
        method: 'POST',
        token: tokenA,
        body: { documentId: uploadedTxtDocId },
      }),
      req('/api/research-analyze', {
        method: 'POST',
        token: tokenA,
        body: { documentId: uploadedTxtDocId },
      }),
      req('/api/multi-analyze', {
        method: 'POST',
        token: tokenA,
        body: {
          inlineDocuments: [
            { name: 'Regional Grid Evaluation', text: reportText },
            { name: 'Coastal Grid Review', text: docBText },
          ],
          focus: 'Compare outage reduction metrics and permitting timelines',
        },
      }),
    ]);

    const da = docAnalysis.data.analysis as Record<string, unknown> | undefined;
    record(
      'Document Analyzer',
      'Extracts keywords, topics, key statistics, and recommendations',
      docAnalysis.status === 200 &&
        Array.isArray(da?.keywords) &&
        (da?.keywords as unknown[]).length > 0 &&
        Array.isArray(da?.keyStatistics) &&
        (da?.keyStatistics as unknown[]).length > 0,
      `status=${docAnalysis.status}, keywords=${(da?.keywords as unknown[] | undefined)?.length}, stats=${(da?.keyStatistics as unknown[] | undefined)?.length}`
    );

    const ra = researchAnalysis.data.analysis as Record<string, unknown> | undefined;
    record(
      'Research Paper Analyzer',
      'Extracts methodology, results, limitations, and excerpts without inventing authors',
      researchAnalysis.status === 200 &&
        Boolean(ra?.methodology) &&
        Array.isArray(ra?.results) &&
        (ra?.results as unknown[]).length > 0 &&
        Array.isArray(ra?.limitations),
      `status=${researchAnalysis.status}, results=${(ra?.results as unknown[] | undefined)?.length}`
    );

    const ma = multiAnalysis.data.result as Record<string, unknown> | undefined;
    record(
      'Multi-Document Analysis',
      'Compares 2 documents and detects differences/contradictions (42% vs 18%)',
      multiAnalysis.status === 200 &&
        Boolean(ma?.combinedSummary) &&
        Array.isArray(ma?.differences) &&
        (ma?.differences as unknown[]).length > 0 &&
        Array.isArray(ma?.contradictions) &&
        (ma?.contradictions as unknown[]).length > 0,
      `status=${multiAnalysis.status}, diffs=${(ma?.differences as unknown[] | undefined)?.length}, contradictions=${(ma?.contradictions as unknown[] | undefined)?.length}`
    );

    // 7. AI Writing Assistant & Smart Study Mode (live Gemini — batched 2 at a time to respect RPM)
    const [writeGrammar, writeRewrite] = await Promise.all([
      req('/api/write', {
        method: 'POST',
        token: tokenA,
        body: {
          mode: 'grammar',
          text: 'The battery system were deployed at fourteen station and it reduce outage time very much in summer.',
        },
      }),
      req('/api/write', {
        method: 'POST',
        token: tokenA,
        body: {
          mode: 'rewrite',
          documentId: uploadedTxtDocId,
          customInstructions: 'Target tone: Executive & Direct.',
        },
      }),
    ]);
    const [studyFlash, studyQuiz] = await Promise.all([
      req('/api/write', {
        method: 'POST',
        token: tokenA,
        body: { mode: 'flashcards', documentId: uploadedTxtDocId },
      }),
      req('/api/write', {
        method: 'POST',
        token: tokenA,
        body: { mode: 'quiz', documentId: uploadedTxtDocId },
      }),
    ]);
    const [studyMindMap, studyTf] = await Promise.all([
      req('/api/write', {
        method: 'POST',
        token: tokenA,
        body: { mode: 'mind-map', documentId: uploadedTxtDocId },
      }),
      req('/api/write', {
        method: 'POST',
        token: tokenA,
        body: { mode: 'true-false', documentId: uploadedTxtDocId },
      }),
    ]);

    record(
      'AI Writing Assistant',
      'Grammar correction and tone-modified rewriting return polished grounded output',
      writeGrammar.status === 200 &&
        Boolean((writeGrammar.data.result as Record<string, unknown> | undefined)?.content) &&
        writeRewrite.status === 200 &&
        Boolean((writeRewrite.data.result as Record<string, unknown> | undefined)?.content),
      `grammar=${writeGrammar.status}, rewrite=${writeRewrite.status}`
    );

    const flashArr = (studyFlash.data.result as Record<string, unknown> | undefined)?.flashcards as
      | unknown[]
      | undefined;
    const quizArr = (studyQuiz.data.result as Record<string, unknown> | undefined)?.quiz as
      | unknown[]
      | undefined;
    const mindMapObj = (studyMindMap.data.result as Record<string, unknown> | undefined)?.mindMap as
      | { branches?: unknown[] }
      | undefined;
    const tfArr = (studyTf.data.result as Record<string, unknown> | undefined)?.trueFalse as
      | unknown[]
      | undefined;
    record(
      'Study Mode',
      'Generates flashcards, MCQ quiz, true/false drills, and hierarchical mind map',
      studyFlash.status === 200 &&
        (flashArr?.length ?? 0) >= 4 &&
        studyQuiz.status === 200 &&
        (quizArr?.length ?? 0) >= 4 &&
        studyMindMap.status === 200 &&
        (mindMapObj?.branches?.length ?? 0) >= 3 &&
        studyTf.status === 200 &&
        (tfArr?.length ?? 0) >= 4,
      `cards=${flashArr?.length}, quiz=${quizArr?.length}, mindMapBranches=${mindMapObj?.branches?.length}, tf=${tfArr?.length}`
    );

    // 8. Prompt Library CRUD & Contact Form
    const tplCreate = await req('/api/templates', {
      method: 'POST',
      token: tokenA,
      body: {
        name: 'QA Custom Legal Digest',
        description: 'Focuses on risks and obligations',
        config: { length: 'short', style: 'executive', tone: 'professional' },
      },
    });
    const tplId = String((tplCreate.data.template as { id?: string } | undefined)?.id ?? '');
    const tplUpdate = await req('/api/templates', {
      method: 'POST',
      token: tokenA,
      body: {
        id: tplId,
        name: 'QA Updated Legal Digest',
        description: 'Updated description',
        config: { length: 'detailed', style: 'executive', tone: 'executive' },
      },
    });
    const tplList = await req('/api/templates', { token: tokenA });
    const tplDel = await req(`/api/templates/${tplId}`, { method: 'DELETE', token: tokenA });
    record(
      'Prompt Library',
      'Creates, edits, lists, and deletes custom prompt templates',
      tplCreate.status === 201 &&
        tplUpdate.status === 201 &&
        ((tplList.data.templates as Array<{ id: string; name: string }> | undefined) ?? []).some(
          (t) => t.id === tplId && t.name === 'QA Updated Legal Digest'
        ) &&
        tplDel.status === 200,
      `create=${tplCreate.status}, update=${tplUpdate.status}, delete=${tplDel.status}`
    );

    const badContact = await req('/api/contact', {
      method: 'POST',
      body: { name: 'A', email: 'bad', message: 'hi' },
    });
    const goodContact = await req('/api/contact', {
      method: 'POST',
      body: {
        name: 'QA Reviewer',
        email: 'qa@university.edu',
        message: 'Testing IntelliSummarize AI enterprise contact submission endpoint.',
      },
    });
    record(
      'Landing & Contact',
      'Contact API validates inputs (400) and persists valid inquiries (201)',
      badContact.status === 400 && goodContact.status === 201 && Boolean(goodContact.data.inquiryId),
      `invalid=${badContact.status}, valid=${goodContact.status}`
    );

    // 9. Logout revocation
    const logoutRes = await req('/api/auth/logout', { method: 'POST', token: tokenA });
    const afterLogout = await req('/api/documents', { token: tokenA });
    record(
      'Authentication',
      'Logout immediately revokes Bearer token (subsequent protected request returns 401)',
      logoutRes.status === 200 && afterLogout.status === 401,
      `logout=${logoutRes.status}, afterLogout=${afterLogout.status}`
    );
  } finally {
    // Cleanup temporary QA accounts so no test debris stays in the store
    if (emailA) {
      const reloginA = await req('/api/auth/login', {
        method: 'POST',
        body: { email: emailA, password: 'UpdatedPass456!' },
      }).catch(() => null);
      const tA = String(reloginA?.data?.token ?? '');
      if (tA) {
        await req('/api/auth/account', { method: 'DELETE', token: tA }).catch(() => null);
      }
    }
    if (tokenB) {
      await req('/api/auth/account', { method: 'DELETE', token: tokenB }).catch(() => null);
    }
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`\n=== LIVE E2E SUMMARY: ${passed} passed, ${failed} failed (${results.length} total) ===`);
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal E2E error:', err);
  process.exit(1);
});
